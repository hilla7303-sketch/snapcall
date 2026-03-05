import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { stripe } from "@/app/lib/stripe";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { sendEmail } from "@/app/lib/sendgrid";
import { buildTripIcs } from "@/app/lib/ics";

export async function POST(request: Request) {
  const signature = (await headers()).get("stripe-signature") ?? "";
  const body = await request.text();

  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: "Stripe webhook secret not configured" },
      { status: 500 }
    );
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook error" },
      { status: 400 }
    );
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  if (event.type.startsWith("payment_intent")) {
    const intent = event.data.object as {
      id: string;
      amount_received?: number;
      status: string;
      metadata?: {
        kind?: string;
        tripId?: string;
        contributionId?: string;
        inviteId?: string;
      };
    };

    if (
      intent.status === "succeeded" &&
      intent.metadata?.kind === "contribution" &&
      intent.metadata?.tripId &&
      intent.metadata?.contributionId
    ) {
      const { data: contribution } = await supabaseAdmin
        .from("trip_contributions")
        .select("*")
        .eq("id", intent.metadata.contributionId)
        .eq("trip_id", intent.metadata.tripId)
        .single();

      if (contribution) {
        const nextPaid = Math.min(
          Number(contribution.amount_due_cents ?? 0),
          Number(contribution.amount_paid_cents ?? 0) + Number(intent.amount_received ?? 0)
        );
        const due = Number(contribution.amount_due_cents ?? 0);
        const nextStatus = nextPaid >= due ? "paid" : nextPaid > 0 ? "partial" : "pending";

        await supabaseAdmin
          .from("trip_contributions")
          .update({
            amount_paid_cents: nextPaid,
            status: nextStatus,
            stripe_payment_intent_id: intent.id,
            paid_at: nextStatus === "paid" ? new Date().toISOString() : null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", contribution.id);

        await supabaseAdmin.from("trip_ledger_entries").insert({
          trip_id: intent.metadata.tripId,
          entry_type: "contribution",
          direction: "in",
          amount_cents: Number(intent.amount_received ?? 0),
          currency: contribution.currency ?? "USD",
          reference_type: "trip_contributions",
          reference_id: contribution.id,
          description: `Contribution payment for ${contribution.payer_email ?? "guest"}`,
          metadata: { paymentIntentId: intent.id, inviteId: contribution.invite_id ?? null },
        });
      }
    }

    await supabaseAdmin
      .from("trip_pots")
      .update({ status: intent.status })
      .eq("stripe_payment_intent_id", intent.id);

    if (intent.status === "succeeded" && intent.metadata?.tripId) {
      const { data: trip } = await supabaseAdmin
        .from("trips")
        .select("*")
        .eq("id", intent.metadata.tripId)
        .single();

      if (trip && !trip.notified_at) {
        await supabaseAdmin
          .from("trips")
          .update({ status: "confirmed", tee_times_locked: true })
          .eq("id", intent.metadata.tripId);

        const { data: invites } = await supabaseAdmin
          .from("trip_invites")
          .select("*")
          .eq("trip_id", intent.metadata.tripId)
          .eq("status", "accepted");

        const fromEmail = process.env.SENDGRID_FROM_EMAIL ?? "";
        if (fromEmail) {
          const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
          const link = `${baseUrl}/trips/${intent.metadata.tripId}`;
          const timelineLink = `${baseUrl}/trips/${intent.metadata.tripId}/timeline`;
          const ics = buildTripIcs({
            title: trip.title ?? "ChipIn Golf Trip",
            destination: trip.destination,
            travelMonth: trip.travel_month,
            nights: trip.nights ?? 3,
            startDate: trip.start_date,
            endDate: trip.end_date,
            description: `ChipIn trip details: ${link}`,
          });

          const attachment = {
            content: Buffer.from(ics).toString("base64"),
            filename: "chipin-trip.ics",
            type: "text/calendar",
            disposition: "attachment" as const,
          };

          for (const invite of invites ?? []) {
            if (!invite.email) continue;
            await sendEmail({
              to: invite.email,
              from: fromEmail,
              subject: "ChipIn Trip Confirmed",
              text: `Your trip is confirmed. View details: ${link} Timeline: ${timelineLink}`,
              html: `<p>Your trip is confirmed.</p><p><a href="${link}">View details</a></p><p><a href="${timelineLink}">View timeline</a></p>`,
              attachments: [attachment],
            });
          }

          await supabaseAdmin
            .from("trips")
            .update({ notified_at: new Date().toISOString() })
            .eq("id", intent.metadata.tripId);
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}

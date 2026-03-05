import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { sendEmail } from "@/app/lib/sendgrid";
import { buildTripIcs } from "@/app/lib/ics";
import { requireTripRole } from "@/app/lib/trip-access";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireTripRole(request, params.id, "captain");
  if (!auth.ok) return auth.response;

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const fromEmail = process.env.SENDGRID_FROM_EMAIL ?? "";
  if (!fromEmail) {
    return NextResponse.json(
      { error: "SENDGRID_FROM_EMAIL not configured" },
      { status: 500 }
    );
  }

  const { data: trip } = await supabaseAdmin
    .from("trips")
    .select("*")
    .eq("id", params.id)
    .single();

  if (!trip) {
    return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  }

  const { data: invites } = await supabaseAdmin
    .from("trip_invites")
    .select("*")
    .eq("trip_id", params.id)
    .eq("status", "accepted");

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const ics = buildTripIcs({
    title: trip.title ?? "ChipIn Golf Trip",
    destination: trip.destination,
    travelMonth: trip.travel_month,
    nights: trip.nights ?? 3,
    startDate: trip.start_date,
    endDate: trip.end_date,
    description: `ChipIn trip details: ${baseUrl}/trips/${params.id}`,
  });

  const attachment = {
    content: Buffer.from(ics).toString("base64"),
    filename: "chipin-trip.ics",
    type: "text/calendar",
    disposition: "attachment" as const,
  };

  for (const invite of invites ?? []) {
    if (!invite.email) continue;
    const link = `${baseUrl}/trips/${params.id}?invite=${invite.token}`;
    const timelineLink = `${baseUrl}/trips/${params.id}/timeline?invite=${invite.token}`;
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
    .eq("id", params.id);

  return NextResponse.json({ notified: invites?.length ?? 0 });
}

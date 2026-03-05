import { NextResponse } from "next/server";
import { stripe } from "@/app/lib/stripe";
import { requireTripRole } from "@/app/lib/trip-access";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

const getPlatformFeeBps = () => {
  const raw = process.env.STRIPE_PLATFORM_FEE_BPS ?? "400";
  const value = Number(raw);
  return Number.isFinite(value) ? value : 400;
};

export async function POST(
  request: Request,
  { params }: { params: { id: string; contributionId: string } }
) {
  const auth = await requireTripRole(request, params.id, "guest");
  if (!auth.ok) return auth.response;

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Stripe secret key not configured" }, { status: 500 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase admin client not configured" }, { status: 500 });
  }

  const { data: contribution, error } = await supabaseAdmin
    .from("trip_contributions")
    .select("*")
    .eq("trip_id", params.id)
    .eq("id", params.contributionId)
    .single();

  if (error || !contribution) {
    return NextResponse.json({ error: error?.message ?? "Contribution not found" }, { status: 404 });
  }

  if (auth.access.role !== "captain" && auth.access.invite?.id !== contribution.invite_id) {
    return NextResponse.json({ error: "Not authorized for this contribution" }, { status: 403 });
  }

  const remaining = Math.max(
    0,
    Number(contribution.amount_due_cents ?? 0) - Number(contribution.amount_paid_cents ?? 0)
  );
  if (remaining <= 0) {
    return NextResponse.json({ error: "Contribution already paid" }, { status: 400 });
  }

  const connectAccount = process.env.STRIPE_CONNECT_PLATFORM_ACCOUNT;
  const feeBps = getPlatformFeeBps();

  const paymentIntent = await stripe.paymentIntents.create({
    amount: remaining,
    currency: String(contribution.currency ?? "USD").toLowerCase(),
    description: `ChipIn contribution ${params.contributionId}`,
    automatic_payment_methods: { enabled: true },
    metadata: {
      kind: "contribution",
      tripId: params.id,
      contributionId: params.contributionId,
      inviteId: contribution.invite_id ?? "",
    },
    ...(connectAccount
      ? {
          transfer_data: { destination: connectAccount },
          application_fee_amount: Math.round(remaining * (feeBps / 10000)),
        }
      : {}),
  });

  await supabaseAdmin
    .from("trip_contributions")
    .update({
      stripe_payment_intent_id: paymentIntent.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", params.contributionId);

  return NextResponse.json({
    clientSecret: paymentIntent.client_secret,
    paymentIntentId: paymentIntent.id,
    amountCents: remaining,
  });
}

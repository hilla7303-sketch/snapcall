import { NextResponse } from "next/server";
import { stripe } from "@/app/lib/stripe";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { requireTripRole } from "@/app/lib/trip-access";

const getPlatformFeeBps = () => {
  const raw = process.env.STRIPE_PLATFORM_FEE_BPS ?? "400";
  const value = Number(raw);
  return Number.isFinite(value) ? value : 400;
};

export async function POST(request: Request) {
  const body = await request.json();
  const { budgetPerPerson = 1200, golfers = 10, tripId, packageId } = body ?? {};

  if (tripId) {
    const auth = await requireTripRole(request, String(tripId), "captain");
    if (!auth.ok) return auth.response;
  }

  const totalDollars = Number(budgetPerPerson) * Number(golfers);
  const totalCents = Math.round(totalDollars * 100);

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { error: "Stripe secret key not configured" },
      { status: 500 }
    );
  }

  const connectAccount = process.env.STRIPE_CONNECT_PLATFORM_ACCOUNT;
  const feeBps = getPlatformFeeBps();

  const paymentIntent = await stripe.paymentIntents.create({
    amount: totalCents,
    currency: "usd",
    description: "ChipIn Trip Pot",
    capture_method: "manual",
    automatic_payment_methods: { enabled: true },
    metadata: {
      tripId: tripId ?? "",
      packageId: packageId ?? "",
    },
    ...(connectAccount
      ? {
          transfer_data: { destination: connectAccount },
          application_fee_amount: Math.round(totalCents * (feeBps / 10000)),
        }
      : {}),
  });

  let potRecord = null;
  if (tripId && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { data } = await supabaseAdmin
      .from("trip_pots")
      .insert({
        trip_id: tripId,
        stripe_payment_intent_id: paymentIntent.id,
        total_amount: totalCents,
        currency: "USD",
        status: "collecting",
      })
      .select()
      .single();
    potRecord = data ?? null;
  }

  return NextResponse.json({
    status: "created",
    potId: potRecord?.id ?? null,
    paymentIntentId: paymentIntent.id,
    clientSecret: paymentIntent.client_secret,
    currency: "USD",
    budgetPerPerson,
    golfers,
    total: totalDollars,
    totalCents,
  });
}

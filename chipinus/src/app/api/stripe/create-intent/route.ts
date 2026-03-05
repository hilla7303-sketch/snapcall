import { NextResponse } from "next/server";
import { stripe } from "@/app/lib/stripe";
import { requireTripRole } from "@/app/lib/trip-access";

const getPlatformFeeBps = () => {
  const raw = process.env.STRIPE_PLATFORM_FEE_BPS ?? "400";
  const value = Number(raw);
  return Number.isFinite(value) ? value : 400;
};

export async function POST(request: Request) {
  const body = await request.json();
  const {
    amount = 1200,
    currency = "usd",
    description = "ChipIn Trip Pot",
    metadata = {},
  } = body ?? {};

  const tripId = metadata?.tripId;
  if (tripId) {
    const auth = await requireTripRole(request, String(tripId), "captain");
    if (!auth.ok) return auth.response;
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { error: "Stripe secret key not configured" },
      { status: 500 }
    );
  }

  const connectAccount = process.env.STRIPE_CONNECT_PLATFORM_ACCOUNT;
  const amountCents = Math.round(Number(amount) * 100);
  const feeBps = getPlatformFeeBps();

  const paymentIntent = await stripe.paymentIntents.create({
    amount: amountCents,
    currency,
    description,
    metadata,
    capture_method: "manual",
    automatic_payment_methods: { enabled: true },
    ...(connectAccount
      ? {
          transfer_data: {
            destination: connectAccount,
          },
          application_fee_amount: Math.round(amountCents * (feeBps / 10000)),
        }
      : {}),
  });

  return NextResponse.json({
    clientSecret: paymentIntent.client_secret,
    paymentIntentId: paymentIntent.id,
  });
}

import { NextResponse } from "next/server";
import { stripe } from "@/app/lib/stripe";
import { requireTripRole } from "@/app/lib/trip-access";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { computePotSummary } from "@/app/lib/pot-ledger";

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireTripRole(request, params.id, "guest");
  if (!auth.ok) return auth.response;

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase admin client not configured" }, { status: 500 });
  }

  const { data, error } = await supabaseAdmin
    .from("trip_disbursements")
    .select("*")
    .eq("trip_id", params.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ disbursements: data ?? [] });
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireTripRole(request, params.id, "captain");
  if (!auth.ok) return auth.response;

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Stripe secret key not configured" }, { status: 500 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase admin client not configured" }, { status: 500 });
  }

  const body = await request.json();
  const {
    bookingId,
    destinationAccount,
    amountCents,
    amount,
    currency = "USD",
    note,
    requestedBy,
  } = body ?? {};

  const normalizedAmountCents =
    typeof amountCents === "number"
      ? Math.round(amountCents)
      : typeof amount === "number"
        ? Math.round(amount * 100)
        : null;

  if (!bookingId || !destinationAccount || !normalizedAmountCents || normalizedAmountCents <= 0) {
    return NextResponse.json(
      { error: "bookingId, destinationAccount and positive amount are required" },
      { status: 400 }
    );
  }

  const summary = await computePotSummary(params.id);
  if (summary.balanceCents < normalizedAmountCents) {
    return NextResponse.json(
      {
        error: `Insufficient Trip Pot balance. Available: ${summary.balanceCents} cents`,
      },
      { status: 400 }
    );
  }

  const { data: disbursement, error: createError } = await supabaseAdmin
    .from("trip_disbursements")
    .insert({
      trip_id: params.id,
      booking_id: bookingId,
      amount_cents: normalizedAmountCents,
      currency,
      destination_account: destinationAccount,
      status: "processing",
      requested_by: requestedBy ?? "captain",
      note: note ?? null,
    })
    .select()
    .single();

  if (createError || !disbursement) {
    return NextResponse.json({ error: createError?.message ?? "Failed to create disbursement" }, { status: 500 });
  }

  try {
    const transfer = await stripe.transfers.create({
      amount: normalizedAmountCents,
      currency: String(currency).toLowerCase(),
      destination: destinationAccount,
      metadata: {
        tripId: params.id,
        disbursementId: disbursement.id,
        bookingId,
      },
    });

    const { data: paid } = await supabaseAdmin
      .from("trip_disbursements")
      .update({
        status: "paid",
        stripe_transfer_id: transfer.id,
        processed_at: new Date().toISOString(),
      })
      .eq("id", disbursement.id)
      .select()
      .single();

    await supabaseAdmin.from("trip_ledger_entries").insert({
      trip_id: params.id,
      entry_type: "disbursement",
      direction: "out",
      amount_cents: normalizedAmountCents,
      currency,
      reference_type: "trip_disbursements",
      reference_id: disbursement.id,
      description: note ?? `Disbursement to ${destinationAccount}`,
      metadata: {
        destinationAccount,
        transferId: transfer.id,
        bookingId,
      },
    });

    await supabaseAdmin
      .from("trip_bookings")
      .update({ booking_status: "booked", updated_at: new Date().toISOString() })
      .eq("id", bookingId)
      .eq("trip_id", params.id);

    return NextResponse.json({ disbursement: paid });
  } catch (error) {
    await supabaseAdmin
      .from("trip_disbursements")
      .update({
        status: "failed",
        failure_reason: error instanceof Error ? error.message : "Transfer failed",
      })
      .eq("id", disbursement.id);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Transfer failed" },
      { status: 500 }
    );
  }
}

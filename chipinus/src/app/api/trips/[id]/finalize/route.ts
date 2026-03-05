import { NextResponse } from "next/server";
import { stripe } from "@/app/lib/stripe";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { draftBookingsFromPackage } from "@/app/lib/bookings";
import { requireTripRole } from "@/app/lib/trip-access";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireTripRole(request, params.id, "captain");
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const { packageId } = body ?? {};

  if (!packageId) {
    return NextResponse.json({ error: "Missing packageId" }, { status: 400 });
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { error: "Stripe secret key not configured" },
      { status: 500 }
    );
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const tripId = params.id;

  const { data: pot, error: potError } = await supabaseAdmin
    .from("trip_pots")
    .select("*")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (potError || !pot) {
    return NextResponse.json({ error: "No Trip Pot found" }, { status: 404 });
  }

  if (pot.stripe_payment_intent_id) {
    await stripe.paymentIntents.capture(pot.stripe_payment_intent_id);
  }

  await supabaseAdmin
    .from("trip_pots")
    .update({ status: "captured" })
    .eq("id", pot.id);

  const { data: trip, error: tripError } = await supabaseAdmin
    .from("trips")
    .update({
      selected_package_id: packageId,
      status: "pending_payment",
      tee_times_locked: true,
    })
    .eq("id", tripId)
    .select()
    .single();

  if (tripError) {
    return NextResponse.json({ error: tripError.message }, { status: 500 });
  }

  const { data: finalizedPackage } = await supabaseAdmin
    .from("trip_packages")
    .select("id, package_name, payload")
    .eq("id", packageId)
    .single();

  if (finalizedPackage) {
    const { data: existingAutoRows } = await supabaseAdmin
      .from("trip_bookings")
      .select("id")
      .eq("trip_id", tripId)
      .eq("package_id", packageId)
      .contains("metadata", { source: "package_autogen" });

    if ((existingAutoRows ?? []).length === 0) {
      const drafts = draftBookingsFromPackage(
        finalizedPackage.payload,
        finalizedPackage.package_name,
        finalizedPackage.id
      );

      const rows = drafts.map((draft) => ({
        trip_id: tripId,
        package_id: packageId,
        category: draft.category,
        vendor: draft.vendor,
        item_name: draft.item_name,
        booking_url: draft.booking_url ?? null,
        booking_status: "planned",
        amount_cents: draft.amount_cents ?? null,
        currency: draft.currency ?? "USD",
        metadata: draft.metadata ?? null,
      }));

      const { data: createdBookings } = await supabaseAdmin
        .from("trip_bookings")
        .insert(rows)
        .select("id, booking_status");

      if (createdBookings && createdBookings.length > 0) {
        await supabaseAdmin.from("trip_booking_events").insert(
          createdBookings.map((booking) => ({
            booking_id: booking.id,
            trip_id: tripId,
            event_type: "created",
            to_status: booking.booking_status,
            payload: { source: "package_autogen", packageId },
          }))
        );
      }
    }
  }

  return NextResponse.json({ trip });
}

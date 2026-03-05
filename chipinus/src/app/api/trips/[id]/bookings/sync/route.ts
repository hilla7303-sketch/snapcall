import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { requireTripRole } from "@/app/lib/trip-access";

type RouteContext = {
  params: { id: string };
};

const providerMap: Record<string, string> = {
  golfnow: "GolfNow",
  expedia: "Expedia",
  vrbo: "VRBO",
  ticketmaster: "Ticketmaster",
};

export async function POST(request: Request, { params }: RouteContext) {
  const auth = await requireTripRole(request, params.id, "captain");
  if (!auth.ok) return auth.response;

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase admin client not configured" }, { status: 500 });
  }

  const providerKey = request.headers.get("x-provider")?.toLowerCase() ?? "";
  const provider = providerMap[providerKey] ?? "Unknown";

  const body = await request.json();
  const {
    bookingId,
    status,
    confirmationNumber,
    bookingUrl,
    note,
    raw,
  } = body ?? {};

  if (!bookingId || !status) {
    return NextResponse.json({ error: "Missing bookingId or status" }, { status: 400 });
  }

  const { data: existing, error: existingError } = await supabaseAdmin
    .from("trip_bookings")
    .select("id, booking_status")
    .eq("trip_id", params.id)
    .eq("id", bookingId)
    .single();

  if (existingError || !existing) {
    return NextResponse.json({ error: existingError?.message ?? "Booking not found" }, { status: 404 });
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from("trip_bookings")
    .update({
      booking_status: status,
      external_booking_ref: confirmationNumber ?? null,
      booking_url: bookingUrl ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", bookingId)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  await supabaseAdmin.from("trip_booking_events").insert({
    booking_id: bookingId,
    trip_id: params.id,
    event_type: "status_changed",
    from_status: existing.booking_status,
    to_status: status,
    note: note ?? `Webhook sync from ${provider}`,
    payload: raw ?? body,
  });

  return NextResponse.json({ booking: updated, syncedFrom: provider });
}

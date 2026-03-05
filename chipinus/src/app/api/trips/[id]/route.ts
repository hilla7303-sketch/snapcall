import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { requireTripRole } from "@/app/lib/trip-access";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const { id: tripId } = await params;
  const finalAccess = await requireTripRole(request, tripId, "guest");
  if (!finalAccess.ok) return finalAccess.response;

  const { data: trip, error: tripError } = await supabaseAdmin
    .from("trips")
    .select("*")
    .eq("id", tripId)
    .single();

  if (tripError) {
    return NextResponse.json({ error: tripError.message }, { status: 404 });
  }

  const { data: packages } = await supabaseAdmin
    .from("trip_packages")
    .select("*")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: false });

  const { data: votes } = await supabaseAdmin
    .from("trip_votes")
    .select("*")
    .eq("trip_id", tripId);

  const { data: invites } = await supabaseAdmin
    .from("trip_invites")
    .select("*")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: false });

  const { data: bookings } = await supabaseAdmin
    .from("trip_bookings")
    .select("*")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: false });

  let selectedPackage = null;
  if (trip.selected_package_id) {
    const { data: pkg } = await supabaseAdmin
      .from("trip_packages")
      .select("*")
      .eq("id", trip.selected_package_id)
      .single();
    selectedPackage = pkg ?? null;
  }

  return NextResponse.json({
    trip,
    packages,
    votes,
    invites,
    bookings,
    selectedPackage,
    access: {
      role: finalAccess.access.role,
      captainToken: finalAccess.access.captainToken ?? undefined,
    },
  });
}

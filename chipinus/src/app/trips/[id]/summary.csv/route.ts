import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { requireTripRole } from "@/app/lib/trip-access";

type TimelineItem = {
  label?: string;
  date?: string;
  time?: string;
  location?: string;
  type?: string;
};

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireTripRole(request, params.id, "guest");
  if (!auth.ok) return auth.response;

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return new Response("Supabase admin client not configured", { status: 500 });
  }

  const tripId = params.id;

  const { data: trip } = await supabaseAdmin
    .from("trips")
    .select("*")
    .eq("id", tripId)
    .single();

  const { data: invites } = await supabaseAdmin
    .from("trip_invites")
    .select("*")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: true });

  const { data: timeline } = await supabaseAdmin
    .from("trips")
    .select("timeline")
    .eq("id", tripId)
    .single();

  const { data: bookings } = await supabaseAdmin
    .from("trip_bookings")
    .select("*")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: true });

  const csvRows = [
    ["Trip Title", trip?.title ?? ""],
    ["Destination", trip?.destination ?? ""],
    ["Travel Month", trip?.travel_month ?? ""],
    ["Start Date", String(trip?.start_date ?? "")],
    ["End Date", String(trip?.end_date ?? "")],
    ["Budget Per Person", String(trip?.budget_per_person ?? "")],
    ["Golfers", String(trip?.golfers ?? "")],
    ["Status", trip?.status ?? ""],
    [""],
    ["Guest Name", "Email", "Invite Status", "Tee Time Preference", "Tee Time Slot"],
    ...((invites ?? []).map((invite) => [
      invite.guest_name ?? "",
      invite.email ?? "",
      invite.status ?? "",
      invite.tee_time_pref ?? "",
      invite.tee_time_slot ?? "",
    ]) as string[][]),
    [""],
    ["Timeline"],
    ["Label", "Date", "Time", "Location", "Type"],
    ...((timeline?.timeline ?? []).map((item: TimelineItem) => [
      item.label ?? "",
      item.date ?? "",
      item.time ?? "",
      item.location ?? "",
      item.type ?? "",
    ]) as string[][]),
    [""],
    ["Bookings"],
    ["Category", "Vendor", "Item", "Status", "Confirmation", "Amount", "URL"],
    ...((bookings ?? []).map((booking) => [
      booking.category ?? "",
      booking.vendor ?? "",
      booking.item_name ?? "",
      booking.booking_status ?? "",
      booking.external_booking_ref ?? "",
      booking.amount_cents ? String(booking.amount_cents / 100) : "",
      booking.booking_url ?? "",
    ]) as string[][]),
  ];

  const csv = csvRows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="trip-${tripId}.csv"`,
    },
  });
}

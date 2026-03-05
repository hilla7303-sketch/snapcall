import PDFDocument from "pdfkit";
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

  const doc = new PDFDocument({ margin: 40 });
  const chunks: Buffer[] = [];

  doc.on("data", (chunk) => chunks.push(chunk as Buffer));

  doc.fontSize(20).text("ChipIn Trip Summary", { align: "left" });
  doc.moveDown(0.5);
  doc.fontSize(12).text(`Trip: ${trip?.title ?? ""}`);
  doc.text(`Destination: ${trip?.destination ?? ""}`);
  doc.text(`Travel Month: ${trip?.travel_month ?? ""}`);
  doc.text(`Dates: ${trip?.start_date ?? ""} - ${trip?.end_date ?? ""}`);
  doc.text(`Budget Per Person: ${trip?.budget_per_person ?? ""}`);
  doc.text(`Golfers: ${trip?.golfers ?? ""}`);
  doc.text(`Status: ${trip?.status ?? ""}`);

  doc.moveDown();
  doc.fontSize(14).text("Guests");
  doc.moveDown(0.3);
  doc.fontSize(10);

  const rows = invites ?? [];
  rows.forEach((invite) => {
    doc.text(
      `${invite.guest_name ?? ""} | ${invite.email ?? ""} | ${invite.status ?? ""} | Pref: ${invite.tee_time_pref ?? ""} | Slot: ${invite.tee_time_slot ?? ""}`
    );
  });

  doc.moveDown();
  doc.fontSize(14).text("Timeline");
  doc.moveDown(0.3);
  doc.fontSize(10);

  (timeline?.timeline ?? []).forEach((item: TimelineItem) => {
    doc.text(
      `${item.label ?? ""} | ${item.date ?? ""} ${item.time ?? ""} | ${item.location ?? ""} | ${item.type ?? ""}`
    );
  });

  doc.moveDown();
  doc.fontSize(14).text("Bookings");
  doc.moveDown(0.3);
  doc.fontSize(10);

  (bookings ?? []).forEach((booking) => {
    const amount = booking.amount_cents
      ? `${(booking.amount_cents / 100).toFixed(2)} ${booking.currency ?? "USD"}`
      : "-";
    doc.text(
      `${booking.category ?? ""} | ${booking.vendor ?? ""} | ${booking.item_name ?? ""} | ${booking.booking_status ?? ""} | Ref: ${booking.external_booking_ref ?? "-"} | Amount: ${amount}`
    );
  });

  doc.end();

  const buffer = await new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="trip-${tripId}.pdf"`,
    },
  });
}

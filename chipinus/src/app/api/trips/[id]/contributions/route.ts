import { NextResponse } from "next/server";
import { requireTripRole } from "@/app/lib/trip-access";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireTripRole(request, params.id, "captain");
  if (!auth.ok) return auth.response;

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase admin client not configured" }, { status: 500 });
  }

  const body = await request.json();
  const { mode = "split_even", amountPerPerson, includePending = true, replaceExisting = false } = body ?? {};

  const { data: trip, error: tripError } = await supabaseAdmin
    .from("trips")
    .select("id,budget_per_person,golfers")
    .eq("id", params.id)
    .single();

  if (tripError || !trip) {
    return NextResponse.json({ error: tripError?.message ?? "Trip not found" }, { status: 404 });
  }

  const inviteStatuses = includePending ? ["pending", "accepted", "manual"] : ["accepted", "manual"];

  const { data: invites, error: inviteError } = await supabaseAdmin
    .from("trip_invites")
    .select("id,email,guest_name,status")
    .eq("trip_id", params.id)
    .in("status", inviteStatuses);

  if (inviteError) {
    return NextResponse.json({ error: inviteError.message }, { status: 500 });
  }

  const targets = invites ?? [];
  if (targets.length === 0) {
    return NextResponse.json({ error: "No invited guests found to allocate contributions" }, { status: 400 });
  }

  if (replaceExisting) {
    const { error: deleteError } = await supabaseAdmin
      .from("trip_contributions")
      .delete()
      .eq("trip_id", params.id)
      .in("status", ["pending", "partial"]);
    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }
  }

  const perPersonCents =
    typeof amountPerPerson === "number" && Number.isFinite(amountPerPerson)
      ? Math.round(amountPerPerson * 100)
      : Math.round(Number(trip.budget_per_person) * 100);

  const rows = targets.map((invite) => ({
    trip_id: params.id,
    invite_id: invite.id,
    payer_email: invite.email,
    payer_name: invite.guest_name ?? null,
    amount_due_cents: perPersonCents,
    amount_paid_cents: 0,
    status: "pending",
    currency: "USD",
    metadata: { mode },
  }));

  const { data: created, error: createError } = await supabaseAdmin
    .from("trip_contributions")
    .insert(rows)
    .select();

  if (createError) {
    return NextResponse.json({ error: createError.message }, { status: 500 });
  }

  return NextResponse.json({ contributions: created ?? [] });
}

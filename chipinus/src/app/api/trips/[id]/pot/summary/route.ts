import { NextResponse } from "next/server";
import { requireTripRole } from "@/app/lib/trip-access";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { computePotSummary } from "@/app/lib/pot-ledger";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tripId } = await params;
  const auth = await requireTripRole(request, tripId, "guest");
  if (!auth.ok) return auth.response;

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase admin client not configured" }, { status: 500 });
  }

  const [summary, contributionsRes, disbursementsRes] = await Promise.all([
    computePotSummary(tripId),
    supabaseAdmin
      .from("trip_contributions")
      .select("id,invite_id,payer_email,payer_name,amount_due_cents,amount_paid_cents,status,currency,updated_at,created_at")
      .eq("trip_id", tripId)
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .from("trip_disbursements")
      .select("id,booking_id,amount_cents,currency,status,destination_account,stripe_transfer_id,note,requested_at,processed_at,failure_reason")
      .eq("trip_id", tripId)
      .order("created_at", { ascending: false }),
  ]);

  if (contributionsRes.error) {
    return NextResponse.json({ error: contributionsRes.error.message }, { status: 500 });
  }
  if (disbursementsRes.error) {
    return NextResponse.json({ error: disbursementsRes.error.message }, { status: 500 });
  }

  const visibleContributions =
    auth.access.role === "captain"
      ? contributionsRes.data ?? []
      : (contributionsRes.data ?? []).filter((row) => row.invite_id === auth.access.invite?.id);

  return NextResponse.json({
    summary,
    contributions: visibleContributions,
    disbursements: disbursementsRes.data ?? [],
    role: auth.access.role,
    inviteId: auth.access.invite?.id ?? null,
  });
}

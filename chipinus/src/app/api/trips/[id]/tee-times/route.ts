import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { requireTripRole } from "@/app/lib/trip-access";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireTripRole(request, params.id, "captain");
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const { assignments = [] } = body ?? {};

  if (!Array.isArray(assignments) || assignments.length === 0) {
    return NextResponse.json({ error: "No assignments provided" }, { status: 400 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const updates = [] as Array<{ id: string; tee_time_slot: string | null }>;
  for (const assignment of assignments) {
    if (!assignment.inviteId) continue;
    updates.push({
      id: assignment.inviteId,
      tee_time_slot: assignment.teeTimeSlot ?? null,
    });
  }

  const results = [];
  for (const update of updates) {
    const { data, error } = await supabaseAdmin
      .from("trip_invites")
      .update({ tee_time_slot: update.tee_time_slot })
      .eq("trip_id", params.id)
      .eq("id", update.id)
      .select()
      .single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    results.push(data);
  }

  return NextResponse.json({ updated: results });
}

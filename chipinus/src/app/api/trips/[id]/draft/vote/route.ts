import { NextResponse } from "next/server";
import { requireTripRole } from "@/app/lib/trip-access";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import {
  getDraftVoterKey,
  loadDraftState,
  requireSupabaseAdminConfig,
} from "@/app/api/trips/[id]/draft/_lib/state";

const validVotes = new Set(["yes", "no", "maybe"]);

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const configError = requireSupabaseAdminConfig();
  if (configError) return configError;

  const auth = await requireTripRole(request, params.id, "guest");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({}));
  const itemId = String(body?.itemId ?? "");
  const vote = String(body?.vote ?? "");

  if (!itemId || !validVotes.has(vote)) {
    return NextResponse.json({ error: "itemId and vote (yes/no/maybe) are required." }, { status: 400 });
  }

  const { data: session } = await supabaseAdmin
    .from("draft_sessions")
    .select("id,status")
    .eq("trip_id", params.id)
    .eq("status", "active")
    .maybeSingle();

  if (!session) {
    return NextResponse.json({ error: "No active draft session." }, { status: 404 });
  }

  const { data: item } = await supabaseAdmin
    .from("draft_items")
    .select("id")
    .eq("id", itemId)
    .eq("session_id", session.id)
    .maybeSingle();

  if (!item) {
    return NextResponse.json({ error: "Draft item not found." }, { status: 404 });
  }

  const voterKey = getDraftVoterKey(auth.access);

  const { error: voteError } = await supabaseAdmin.from("draft_votes").upsert(
    {
      session_id: session.id,
      trip_id: params.id,
      item_id: itemId,
      voter_key: voterKey,
      vote,
    },
    { onConflict: "session_id,item_id,voter_key" }
  );

  if (voteError) {
    return NextResponse.json({ error: voteError.message }, { status: 500 });
  }

  await supabaseAdmin.from("draft_events").insert({
    session_id: session.id,
    trip_id: params.id,
    event_type: "vote",
    actor_role: auth.access.role,
    actor_key: voterKey,
    payload: { itemId, vote },
  });

  const state = await loadDraftState(request, params.id, "guest");
  if (!state.ok) return state.response;

  return NextResponse.json(state.data);
}

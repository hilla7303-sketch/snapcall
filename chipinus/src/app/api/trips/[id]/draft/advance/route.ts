import { NextResponse } from "next/server";
import { requireTripRole } from "@/app/lib/trip-access";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import {
  appendTripTimelineEvent,
  loadDraftState,
  requireSupabaseAdminConfig,
} from "@/app/api/trips/[id]/draft/_lib/state";

type DraftItemRow = {
  id: string;
  item_label: string;
  sort_order: number;
};

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const configError = requireSupabaseAdminConfig();
  if (configError) return configError;

  const auth = await requireTripRole(request, params.id, "captain");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({}));
  const direction = String(body?.direction ?? "next");

  const { data: session } = await supabaseAdmin
    .from("draft_sessions")
    .select("id,current_item_index,status")
    .eq("trip_id", params.id)
    .eq("status", "active")
    .maybeSingle();

  if (!session) {
    return NextResponse.json({ error: "No active draft session." }, { status: 404 });
  }

  const { data: items } = await supabaseAdmin
    .from("draft_items")
    .select("id,item_label,sort_order")
    .eq("session_id", session.id)
    .order("sort_order", { ascending: true });

  const orderedItems = (items ?? []) as DraftItemRow[];
  if (orderedItems.length === 0) {
    return NextResponse.json({ error: "No draft items found." }, { status: 400 });
  }

  const currentIndex = Math.max(
    0,
    Math.min(Number(session.current_item_index ?? 0), orderedItems.length - 1)
  );

  let nextIndex = currentIndex;
  if (direction === "previous") {
    nextIndex = Math.max(0, currentIndex - 1);
  } else if (direction === "next") {
    nextIndex = Math.min(orderedItems.length - 1, currentIndex + 1);
  } else if (direction === "end") {
    nextIndex = orderedItems.length - 1;
  }

  const currentItem = orderedItems[currentIndex];
  const moved = nextIndex !== currentIndex;

  if (moved && direction === "next") {
    const { data: votes } = await supabaseAdmin
      .from("draft_votes")
      .select("vote")
      .eq("session_id", session.id)
      .eq("item_id", currentItem.id);

    const tally = { yes: 0, no: 0, maybe: 0 };
    for (const row of votes ?? []) {
      const vote = row.vote as "yes" | "no" | "maybe";
      tally[vote] += 1;
    }

    const result = tally.yes >= tally.no ? "approved" : "needs review";
    await appendTripTimelineEvent(
      params.id,
      `Draft Vote: ${currentItem.item_label}`,
      `Result: ${result}. Yes ${tally.yes}, No ${tally.no}, Maybe ${tally.maybe}.`,
      "Captain"
    );
  }

  const statusRows = orderedItems.map((item, idx) => ({
    id: item.id,
    status: idx < nextIndex ? "completed" : idx === nextIndex ? "active" : "pending",
  }));

  const updates = await Promise.all(
    statusRows.map((row) =>
      supabaseAdmin.from("draft_items").update({ status: row.status }).eq("id", row.id)
    )
  );

  const updateError = updates.find((r) => r.error)?.error;
  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  const { error: sessionUpdateError } = await supabaseAdmin
    .from("draft_sessions")
    .update({ current_item_index: nextIndex, updated_at: new Date().toISOString() })
    .eq("id", session.id);

  if (sessionUpdateError) {
    return NextResponse.json({ error: sessionUpdateError.message }, { status: 500 });
  }

  await supabaseAdmin.from("draft_events").insert({
    session_id: session.id,
    trip_id: params.id,
    event_type: "advance",
    actor_role: "captain",
    actor_key: auth.access.captainToken ?? "captain",
    payload: {
      direction,
      fromIndex: currentIndex,
      toIndex: nextIndex,
      itemId: orderedItems[nextIndex]?.id ?? null,
    },
  });

  const state = await loadDraftState(request, params.id, "guest");
  if (!state.ok) return state.response;

  return NextResponse.json(state.data);
}

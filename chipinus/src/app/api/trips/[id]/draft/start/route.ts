import { NextResponse } from "next/server";
import { requireTripRole } from "@/app/lib/trip-access";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import {
  appendTripTimelineEvent,
  loadDraftState,
  requireSupabaseAdminConfig,
} from "@/app/api/trips/[id]/draft/_lib/state";

type DraftStartItem = {
  key?: string;
  label?: string;
  payload?: Record<string, unknown>;
};

const defaultRoomUrl = (tripId: string) =>
  `https://meet.jit.si/chipinus-${tripId.replace(/[^a-zA-Z0-9]/g, "")}-draft`;

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const configError = requireSupabaseAdminConfig();
  if (configError) return configError;

  const auth = await requireTripRole(request, params.id, "captain");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({}));
  const title = String(body?.title ?? "Live Draft Party");
  const videoRoomUrl = String(body?.videoRoomUrl ?? defaultRoomUrl(params.id));
  const bodyItems = Array.isArray(body?.items) ? (body.items as DraftStartItem[]) : [];

  let items = bodyItems
    .filter((item) => item?.label)
    .map((item, idx) => ({
      item_key: item.key ?? `custom-${idx + 1}`,
      item_label: String(item.label),
      item_payload: item.payload ?? null,
      sort_order: idx,
      status: idx === 0 ? "active" : "pending",
    }));

  if (items.length === 0) {
    const { data: packages } = await supabaseAdmin
      .from("trip_packages")
      .select("id,package_name,price_per_person,payload")
      .eq("trip_id", params.id)
      .order("created_at", { ascending: true });

    items = (packages ?? []).map((pkg, idx) => ({
      item_key: pkg.id,
      item_label: `${pkg.package_name} · $${pkg.price_per_person}/person`,
      item_payload: (pkg.payload as Record<string, unknown> | null) ?? null,
      sort_order: idx,
      status: idx === 0 ? "active" : "pending",
    }));
  }

  if (items.length === 0) {
    return NextResponse.json(
      { error: "No draft options available. Add trip packages first." },
      { status: 400 }
    );
  }

  const { data: session, error: sessionError } = await supabaseAdmin
    .from("draft_sessions")
    .upsert(
      {
        trip_id: params.id,
        status: "active",
        title,
        video_room_url: videoRoomUrl,
        current_item_index: 0,
        created_by: auth.access.captainToken ?? "captain",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "trip_id" }
    )
    .select("id")
    .single();

  if (sessionError || !session) {
    return NextResponse.json({ error: sessionError?.message ?? "Failed to start draft." }, { status: 500 });
  }

  await Promise.all([
    supabaseAdmin.from("draft_items").delete().eq("session_id", session.id),
    supabaseAdmin.from("draft_votes").delete().eq("session_id", session.id),
    supabaseAdmin.from("draft_events").delete().eq("session_id", session.id),
  ]);

  const { error: itemError } = await supabaseAdmin
    .from("draft_items")
    .insert(items.map((item) => ({ ...item, trip_id: params.id, session_id: session.id })));

  if (itemError) {
    return NextResponse.json({ error: itemError.message }, { status: 500 });
  }

  await supabaseAdmin.from("draft_events").insert({
    session_id: session.id,
    trip_id: params.id,
    event_type: "started",
    actor_role: "captain",
    actor_key: auth.access.captainToken ?? "captain",
    payload: { title, itemCount: items.length },
  });

  await appendTripTimelineEvent(
    params.id,
    "Draft Party Started",
    `Captain started live draft with ${items.length} options.`,
    "Captain"
  );

  const state = await loadDraftState(request, params.id, "guest");
  if (!state.ok) return state.response;

  return NextResponse.json({ session: state.data.session, items: state.data.items, state: state.data });
}

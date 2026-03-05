import { NextResponse } from "next/server";
import { requireTripRole, type TripAccessResult } from "@/app/lib/trip-access";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

type VoteValue = "yes" | "no" | "maybe";

type DraftItemRow = {
  id: string;
  item_key: string | null;
  item_label: string;
  item_payload: Record<string, unknown> | null;
  sort_order: number;
  status: "pending" | "active" | "completed";
};

type DraftVoteRow = {
  item_id: string;
  voter_key: string;
  vote: VoteValue;
};

export const requireSupabaseAdminConfig = () => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase admin client not configured" }, { status: 500 });
  }
  return null;
};

export const getDraftVoterKey = (access: TripAccessResult) => {
  if (access.role === "captain") {
    return `captain:${access.captainToken ?? access.trip?.captain_token ?? "owner"}`;
  }
  if (access.role === "guest" && access.invite?.id) {
    return `invite:${access.invite.id}`;
  }
  return "anonymous";
};

export const appendTripTimelineEvent = async (
  tripId: string,
  label: string,
  details: string,
  by: string
) => {
  const { data: trip } = await supabaseAdmin
    .from("trips")
    .select("timeline")
    .eq("id", tripId)
    .single();

  const currentTimeline = Array.isArray(trip?.timeline) ? trip.timeline : [];
  const nextTimeline = [
    ...currentTimeline,
    {
      label,
      date: new Date().toISOString().slice(0, 10),
      time: "TBD",
      notes: details,
      by,
      source: "draft-party",
    },
  ];

  await supabaseAdmin.from("trips").update({ timeline: nextTimeline }).eq("id", tripId);
};

export async function loadDraftState(request: Request, tripId: string, required: "guest" | "captain" = "guest") {
  const auth = await requireTripRole(request, tripId, required);
  if (!auth.ok) return { ok: false as const, response: auth.response };

  const access = auth.access;
  const voterKey = getDraftVoterKey(access);

  const { data: trip } = await supabaseAdmin
    .from("trips")
    .select("id,title,destination,travel_month")
    .eq("id", tripId)
    .single();

  const { data: session } = await supabaseAdmin
    .from("draft_sessions")
    .select("id,trip_id,status,title,video_room_url,current_item_index,created_at,updated_at")
    .eq("trip_id", tripId)
    .eq("status", "active")
    .maybeSingle();

  const { data: packages } = await supabaseAdmin
    .from("trip_packages")
    .select("id,package_name,price_per_person,payload")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: true });

  if (!session) {
    return {
      ok: true as const,
      data: {
        trip,
        access: {
          role: access.role,
          captainToken: access.captainToken ?? undefined,
          inviteToken: access.invite?.token ?? undefined,
        },
        voterKey,
        session: null,
        items: [],
        packages: packages ?? [],
      },
    };
  }

  const { data: items } = await supabaseAdmin
    .from("draft_items")
    .select("id,item_key,item_label,item_payload,sort_order,status")
    .eq("session_id", session.id)
    .order("sort_order", { ascending: true });

  const { data: votes } = await supabaseAdmin
    .from("draft_votes")
    .select("item_id,voter_key,vote")
    .eq("session_id", session.id);

  const tallyByItem: Record<string, { yes: number; no: number; maybe: number }> = {};
  const myVotes: Record<string, VoteValue> = {};

  for (const vote of (votes ?? []) as DraftVoteRow[]) {
    if (!tallyByItem[vote.item_id]) {
      tallyByItem[vote.item_id] = { yes: 0, no: 0, maybe: 0 };
    }
    tallyByItem[vote.item_id][vote.vote] += 1;
    if (vote.voter_key === voterKey) {
      myVotes[vote.item_id] = vote.vote;
    }
  }

  const hydratedItems = ((items ?? []) as DraftItemRow[]).map((item) => ({
    ...item,
    tally: tallyByItem[item.id] ?? { yes: 0, no: 0, maybe: 0 },
    myVote: myVotes[item.id] ?? null,
  }));

  return {
    ok: true as const,
    data: {
      trip,
      access: {
        role: access.role,
        captainToken: access.captainToken ?? undefined,
        inviteToken: access.invite?.token ?? undefined,
      },
      voterKey,
      session,
      items: hydratedItems,
      packages: packages ?? [],
    },
  };
}

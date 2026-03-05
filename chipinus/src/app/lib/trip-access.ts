import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

export type TripRole = "captain" | "guest" | "none";

export type TripAccessResult = {
  role: TripRole;
  trip: {
    id: string;
    captain_token: string | null;
  } | null;
  invite: {
    id: string;
    token: string;
    email: string | null;
  } | null;
  captainToken?: string;
};

const readToken = (request: Request, queryKey: string, headerKey: string) => {
  const url = new URL(request.url);
  return url.searchParams.get(queryKey) ?? request.headers.get(headerKey) ?? "";
};

export async function ensureCaptainToken(tripId: string) {
  const { data: trip } = await supabaseAdmin
    .from("trips")
    .select("id,captain_token")
    .eq("id", tripId)
    .single();

  if (!trip) return null;
  if (trip.captain_token) return trip.captain_token;

  const token = randomUUID();
  const { data: updated } = await supabaseAdmin
    .from("trips")
    .update({ captain_token: token })
    .eq("id", tripId)
    .select("captain_token")
    .single();

  return updated?.captain_token ?? token;
}

export async function getTripAccess(request: Request, tripId: string): Promise<TripAccessResult> {
  const { data: trip } = await supabaseAdmin
    .from("trips")
    .select("id,captain_token")
    .eq("id", tripId)
    .single();

  if (!trip) {
    return { role: "none", trip: null, invite: null };
  }

  const captainToken = readToken(request, "captain", "x-captain-token");
  if (trip.captain_token && captainToken && captainToken === trip.captain_token) {
    return { role: "captain", trip, invite: null, captainToken: trip.captain_token };
  }

  const inviteToken = readToken(request, "invite", "x-invite-token");
  if (inviteToken) {
    const { data: invite } = await supabaseAdmin
      .from("trip_invites")
      .select("id,token,email")
      .eq("trip_id", tripId)
      .eq("token", inviteToken)
      .single();

    if (invite) {
      return { role: "guest", trip, invite };
    }
  }

  if (!trip.captain_token && !inviteToken) {
    const createdCaptainToken = await ensureCaptainToken(tripId);
    if (createdCaptainToken) {
      return {
        role: "captain",
        trip: { ...trip, captain_token: createdCaptainToken },
        invite: null,
        captainToken: createdCaptainToken,
      };
    }
  }

  return { role: "none", trip, invite: null };
}

export async function requireTripRole(
  request: Request,
  tripId: string,
  required: "guest" | "captain"
) {
  const access = await getTripAccess(request, tripId);

  if (required === "guest") {
    if (access.role === "captain" || access.role === "guest") {
      return { ok: true as const, access };
    }
  }

  if (required === "captain") {
    if (access.role === "captain") {
      return { ok: true as const, access };
    }
  }

  return {
    ok: false as const,
    response: NextResponse.json(
      {
        error:
          required === "captain"
            ? "Captain authorization required"
            : "Trip access token required",
      },
      { status: 403 }
    ),
  };
}

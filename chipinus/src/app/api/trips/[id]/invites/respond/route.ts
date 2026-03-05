import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const body = await request.json();
  const { token, status, guestName, teeTimePref } = body ?? {};

  if (!token || !status) {
    return NextResponse.json({ error: "Missing token or status" }, { status: 400 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("trip_invites")
    .update({
      status,
      responded_at: new Date().toISOString(),
      guest_name: guestName ?? null,
      tee_time_pref: teeTimePref ?? null,
    })
    .eq("trip_id", params.id)
    .eq("token", token)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ invite: data });
}

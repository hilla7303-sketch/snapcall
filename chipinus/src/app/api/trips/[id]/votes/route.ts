import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";
import { requireTripRole } from "@/app/lib/trip-access";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireTripRole(request, params.id, "guest");
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const { voterId, packageId, vote } = body ?? {};

  if (!packageId || !vote) {
    return NextResponse.json({ error: "Missing vote data" }, { status: 400 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("trip_votes")
    .insert({
      trip_id: params.id,
      voter_id: voterId ?? null,
      package_id: packageId,
      vote,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ vote: data });
}

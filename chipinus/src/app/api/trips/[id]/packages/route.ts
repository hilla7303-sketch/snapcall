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
  const {
    packageName,
    pricePerPerson,
    payload,
  } = body ?? {};

  if (!packageName || !pricePerPerson) {
    return NextResponse.json({ error: "Missing package data" }, { status: 400 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("trip_packages")
    .insert({
      trip_id: params.id,
      package_name: packageName,
      price_per_person: pricePerPerson,
      payload,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ package: data });
}

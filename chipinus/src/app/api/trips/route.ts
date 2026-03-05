import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

export async function POST(request: Request) {
  const body = await request.json();
  const {
    title = "ChipIn Trip",
    budgetPerPerson = 1200,
    golfers = 10,
    nights = 4,
    destination,
    travelMonth,
    packages = [],
  } = body ?? {};

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("trips")
    .insert({
      captain_token: randomUUID(),
      title,
      budget_per_person: budgetPerPerson,
      golfers,
      nights,
      destination,
      travel_month: travelMonth,
      status: "draft",
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (Array.isArray(packages) && packages.length > 0) {
    const rows = packages
      .map((pkg) => ({
        trip_id: data.id,
        package_name: String(pkg?.packageName ?? ""),
        price_per_person: Number(pkg?.pricePerPerson ?? 0),
        payload: pkg?.payload ?? null,
      }))
      .filter((row) => row.package_name && row.price_per_person > 0);

    if (rows.length > 0) {
      const { error: packageError } = await supabaseAdmin.from("trip_packages").insert(rows);
      if (packageError) {
        return NextResponse.json({ error: packageError.message }, { status: 500 });
      }
    }
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return NextResponse.json({
    trip: data,
    captainToken: data.captain_token,
    captainLink: `${baseUrl}/trips/${data.id}?captain=${data.captain_token}`,
  });
}

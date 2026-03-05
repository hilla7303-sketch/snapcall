import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

const getBearerToken = (request: Request) => {
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return null;
  return authHeader.slice(7).trim();
};

const getAuthedUser = async (request: Request) => {
  const token = getBearerToken(request);
  if (!token) return { error: "Missing authorization token." };

  if (!supabaseUrl || !supabaseAnonKey) {
    return { error: "Supabase auth is not configured." };
  }

  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data, error } = await authClient.auth.getUser();
  if (error || !data.user) return { error: "Invalid or expired session." };

  return { user: data.user };
};

export async function GET(request: Request) {
  const auth = await getAuthedUser(request);
  if (!("user" in auth)) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin
    .from("saved_trip_options")
    .select("option_payload")
    .eq("auth_user_id", auth.user.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      {
        error:
          error.message.includes("saved_trip_options")
            ? "Missing table: saved_trip_options. Run the latest schema SQL in Supabase."
            : error.message,
      },
      { status: 500 }
    );
  }

  const options = (data ?? []).map((row) => row.option_payload).filter(Boolean);
  return NextResponse.json({ options });
}

export async function POST(request: Request) {
  const auth = await getAuthedUser(request);
  if (!("user" in auth)) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const body = await request.json();
  const packageId = String(body?.packageId ?? "");
  const option = body?.option;

  if (!packageId || !option) {
    return NextResponse.json({ error: "packageId and option are required." }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("saved_trip_options").upsert(
    {
      auth_user_id: auth.user.id,
      package_id: packageId,
      option_payload: option,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "auth_user_id,package_id" }
  );

  if (error) {
    return NextResponse.json(
      {
        error:
          error.message.includes("saved_trip_options")
            ? "Missing table: saved_trip_options. Run the latest schema SQL in Supabase."
            : error.message,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await getAuthedUser(request);
  if (!("user" in auth)) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const packageId = searchParams.get("packageId") ?? "";

  if (!packageId) {
    return NextResponse.json({ error: "packageId is required." }, { status: 400 });
  }

  const { error } = await supabaseAdmin
    .from("saved_trip_options")
    .delete()
    .eq("auth_user_id", auth.user.id)
    .eq("package_id", packageId);

  if (error) {
    return NextResponse.json(
      {
        error:
          error.message.includes("saved_trip_options")
            ? "Missing table: saved_trip_options. Run the latest schema SQL in Supabase."
            : error.message,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}

import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

export async function POST(request: Request) {
  const body = await request.json();
  const { creativeId, campaignId, eventType, sessionId, pagePath } = body ?? {};

  if (!creativeId || !campaignId || !eventType) {
    return NextResponse.json({ error: "Missing tracking fields" }, { status: 400 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const userAgent = request.headers.get("user-agent") ?? "";
  const forwardedFor = request.headers.get("x-forwarded-for") ?? "";
  const ipHash = forwardedFor
    ? createHash("sha256").update(forwardedFor).digest("hex")
    : null;

  await supabaseAdmin.from("ad_events").insert({
    creative_id: creativeId,
    campaign_id: campaignId,
    event_type: eventType,
    session_id: sessionId ?? null,
    page_path: pagePath ?? null,
    user_agent: userAgent,
    ip_hash: ipHash,
  });

  return NextResponse.json({ ok: true });
}

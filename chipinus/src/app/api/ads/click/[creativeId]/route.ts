import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ creativeId: string }> }
) {
  const { creativeId } = await params;
  const { searchParams } = new URL(request.url);
  const campaignId = searchParams.get("campaignId");
  const to = searchParams.get("to");
  const sessionId = searchParams.get("sessionId");
  const pagePath = searchParams.get("pagePath");

  if (!campaignId || !to) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  let redirectTarget: URL;
  try {
    redirectTarget = new URL(to, request.url);
    const isHttp = redirectTarget.protocol === "http:" || redirectTarget.protocol === "https:";
    if (!isHttp) {
      throw new Error("Invalid protocol");
    }
  } catch {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const userAgent = request.headers.get("user-agent") ?? "";
    const forwardedFor = request.headers.get("x-forwarded-for") ?? "";
    const ipHash = forwardedFor
      ? createHash("sha256").update(forwardedFor).digest("hex")
      : null;

    await supabaseAdmin.from("ad_events").insert({
      creative_id: creativeId,
      campaign_id: campaignId,
      event_type: "click",
      session_id: sessionId ?? null,
      page_path: pagePath ?? null,
      user_agent: userAgent,
      ip_hash: ipHash,
    });
  }

  return NextResponse.redirect(redirectTarget);
}

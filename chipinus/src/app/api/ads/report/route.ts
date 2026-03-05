import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

type EventRow = {
  campaign_id: string;
  event_type: "impression" | "click";
  ad_campaigns: {
    name: string;
    placement: string;
    advertisers: {
      name: string;
    };
  };
};

export async function GET() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ campaigns: [] });
  }

  const { data, error } = await supabaseAdmin
    .from("ad_events")
    .select(
      "campaign_id,event_type,ad_campaigns!inner(name,placement,advertisers!inner(name))"
    )
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const summary = new Map<
    string,
    {
      campaignId: string;
      campaignName: string;
      advertiser: string;
      placement: string;
      impressions: number;
      clicks: number;
      ctr: number;
    }
  >();

  (data as EventRow[]).forEach((event) => {
    if (!summary.has(event.campaign_id)) {
      summary.set(event.campaign_id, {
        campaignId: event.campaign_id,
        campaignName: event.ad_campaigns.name,
        advertiser: event.ad_campaigns.advertisers.name,
        placement: event.ad_campaigns.placement,
        impressions: 0,
        clicks: 0,
        ctr: 0,
      });
    }

    const bucket = summary.get(event.campaign_id);
    if (!bucket) {
      return;
    }

    if (event.event_type === "impression") {
      bucket.impressions += 1;
    }
    if (event.event_type === "click") {
      bucket.clicks += 1;
    }

    bucket.ctr = bucket.impressions
      ? Number(((bucket.clicks / bucket.impressions) * 100).toFixed(2))
      : 0;
  });

  return NextResponse.json({ campaigns: Array.from(summary.values()) });
}

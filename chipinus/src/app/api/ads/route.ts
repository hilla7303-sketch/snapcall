import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase-admin";

type AdCreativeRow = {
  id: string;
  headline: string | null;
  body: string | null;
  image_url: string | null;
  alt_text: string | null;
  cta_label: string | null;
  background_hex: string | null;
  weight: number | null;
  ad_campaigns: {
    id: string;
    placement: string;
    status: string;
    start_at: string | null;
    end_at: string | null;
    target_url: string;
    advertisers: {
      name: string;
      website_url: string | null;
    };
  };
};

const pickWeightedCreative = (rows: AdCreativeRow[]) => {
  const weighted = rows.flatMap((row) => {
    const count = Math.max(1, row.weight ?? 1);
    return Array.from({ length: count }, () => row);
  });
  const index = Math.floor(Math.random() * weighted.length);
  return weighted[index] ?? null;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const placement = searchParams.get("placement") ?? "homepage_hero";

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ ad: null });
  }

  const { data, error } = await supabaseAdmin
    .from("ad_creatives")
    .select(
      "id,headline,body,image_url,alt_text,cta_label,background_hex,weight,ad_campaigns!inner(id,placement,status,start_at,end_at,target_url,advertisers!inner(name,website_url))"
    )
    .eq("status", "active")
    .eq("ad_campaigns.status", "active")
    .eq("ad_campaigns.placement", placement);

  if (error || !data || data.length === 0) {
    return NextResponse.json({ ad: null });
  }

  const now = new Date();
  const valid = (data as unknown as AdCreativeRow[]).filter((item) => {
    const startOk = !item.ad_campaigns.start_at || new Date(item.ad_campaigns.start_at) <= now;
    const endOk = !item.ad_campaigns.end_at || new Date(item.ad_campaigns.end_at) >= now;
    return startOk && endOk;
  });

  if (valid.length === 0) {
    return NextResponse.json({ ad: null });
  }

  const creative = pickWeightedCreative(valid);
  if (!creative) {
    return NextResponse.json({ ad: null });
  }

  return NextResponse.json({
    ad: {
      creativeId: creative.id,
      campaignId: creative.ad_campaigns.id,
      advertiserName: creative.ad_campaigns.advertisers.name,
      advertiserUrl: creative.ad_campaigns.advertisers.website_url,
      headline: creative.headline,
      body: creative.body,
      imageUrl: creative.image_url,
      altText: creative.alt_text,
      ctaLabel: creative.cta_label,
      backgroundHex: creative.background_hex,
      targetUrl: creative.ad_campaigns.target_url,
      placement,
    },
  });
}

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false },
});

const seedTrips = [
  {
    title: "Pinehurst Captain Run",
    budget_per_person: 1200,
    golfers: 10,
    nights: 4,
    destination: "Pinehurst, NC",
    travel_month: "October",
    status: "draft",
  },
  {
    title: "Austin Longhorn Weekend",
    budget_per_person: 1250,
    golfers: 12,
    nights: 3,
    destination: "Austin, TX",
    travel_month: "March",
    status: "draft",
  },
];

const { data, error } = await supabase.from("trips").insert(seedTrips).select();

if (error) {
  console.error("Seed failed:", error.message);
  process.exit(1);
}

console.log("Seeded trips:", data?.map((trip) => trip.id));

const { data: advertiser, error: advertiserError } = await supabase
  .from("advertisers")
  .upsert(
    {
      name: "Sample Golf Partner",
      slug: "sample-golf-partner",
      website_url: "https://example.com",
      contact_email: "ads@example.com",
      status: "active",
    },
    { onConflict: "slug" }
  )
  .select()
  .single();

if (advertiserError) {
  console.error("Advertiser seed failed:", advertiserError.message);
  process.exit(1);
}

const { data: campaign, error: campaignError } = await supabase
  .from("ad_campaigns")
  .insert({
    advertiser_id: advertiser.id,
    name: "Homepage Hero Demo",
    placement: "homepage_hero",
    pricing_model: "flat",
    status: "active",
    target_url: "https://example.com/sponsor",
    budget_cents: 80000,
  })
  .select()
  .single();

if (campaignError) {
  console.error("Campaign seed failed:", campaignError.message);
  process.exit(1);
}

const { error: creativeError } = await supabase.from("ad_creatives").insert({
  campaign_id: campaign.id,
  name: "Hero Creative",
  headline: "Featured Partner Placement",
  body: "This is how sponsor banners will appear across ChipIn.us.",
  cta_label: "Learn More",
  background_hex: "#11315E",
  status: "active",
  weight: 1,
});

if (creativeError) {
  console.error("Creative seed failed:", creativeError.message);
  process.exit(1);
}

console.log("Seeded demo ads for advertiser:", advertiser.slug);

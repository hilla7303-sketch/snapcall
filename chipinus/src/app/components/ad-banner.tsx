"use client";

import { useEffect, useMemo, useState } from "react";

type Placement = "homepage_hero" | "homepage_mid" | "homepage_footer";

type ApiAd = {
  creativeId: string;
  campaignId: string;
  advertiserName: string;
  advertiserUrl: string | null;
  headline: string | null;
  body: string | null;
  imageUrl: string | null;
  altText: string | null;
  ctaLabel: string | null;
  backgroundHex: string | null;
  targetUrl: string;
  placement: string;
};

type BannerProps = {
  placement: Placement;
  className?: string;
};

type FallbackAd = {
  advertiserName: string;
  headline: string;
  body: string;
  ctaLabel: string;
  targetUrl: string;
};

const FALLBACK_ADS: Record<Placement, FallbackAd> = {
  homepage_hero: {
    advertiserName: "Featured Partner",
    headline: "Want Your Course Here?",
    body: "Get in front of golf trip captains planning high-value group travel.",
    ctaLabel: "Advertise on ChipIn",
    targetUrl: "/advertise",
  },
  homepage_mid: {
    advertiserName: "Destination Spotlight",
    headline: "Promote Your City, Course, or Venue",
    body: "Run campaign slots by destination, month, and group budget.",
    ctaLabel: "View Media Kit",
    targetUrl: "/advertise",
  },
  homepage_footer: {
    advertiserName: "Vendor Program",
    headline: "Own the Captain Funnel",
    body: "Sponsor booking-ready traffic for lodging, nightlife, shipping, and more.",
    ctaLabel: "Become a Sponsor",
    targetUrl: "/advertise",
  },
};

const getSessionId = () => {
  if (typeof window === "undefined") {
    return "";
  }
  const existing = window.localStorage.getItem("chipin_ad_session");
  if (existing) {
    return existing;
  }
  const created = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem("chipin_ad_session", created);
  return created;
};

export function AdBanner({ placement, className = "" }: BannerProps) {
  const [ad, setAd] = useState<ApiAd | null>(null);
  const [sessionId] = useState(() => (typeof window === "undefined" ? "" : getSessionId()));
  const [pagePath] = useState(() =>
    typeof window === "undefined" ? "/" : window.location.pathname
  );

  const fallback = useMemo(() => FALLBACK_ADS[placement], [placement]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await fetch(`/api/ads?placement=${placement}`, {
          cache: "no-store",
        });
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        const nextAd = (data?.ad ?? null) as ApiAd | null;
        if (active) {
          setAd(nextAd);
        }
      } catch {
        // Fallback ad still renders.
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [placement]);

  useEffect(() => {
    if (!ad?.creativeId || !ad?.campaignId) {
      return;
    }

    const safeSessionId = sessionId || getSessionId();
    const key = `chipin_ad_seen_${ad.creativeId}_${safeSessionId}`;
    if (window.sessionStorage.getItem(key)) {
      return;
    }

    window.sessionStorage.setItem(key, "1");
    void fetch("/api/ads/track", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        creativeId: ad.creativeId,
        campaignId: ad.campaignId,
        eventType: "impression",
        sessionId: safeSessionId,
        pagePath,
      }),
    });
  }, [ad, pagePath, sessionId]);

  if (!ad) {
    return (
      <section
        className={`rounded-2xl border border-navy-700/20 bg-white/90 px-5 py-4 shadow-[0_12px_30px_rgba(8,23,58,0.12)] ${className}`}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-navy-700/80">
          Sponsored
        </p>
        <p className="mt-2 text-sm font-semibold text-navy-900">{fallback.headline}</p>
        <p className="mt-1 text-sm text-navy-700">{fallback.body}</p>
        <a
          className="mt-3 inline-flex rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white"
          href={fallback.targetUrl}
        >
          {fallback.ctaLabel}
        </a>
      </section>
    );
  }

  const clickUrl = `/api/ads/click/${encodeURIComponent(ad.creativeId)}?campaignId=${encodeURIComponent(ad.campaignId)}&to=${encodeURIComponent(ad.targetUrl)}&sessionId=${encodeURIComponent(sessionId)}&pagePath=${encodeURIComponent(pagePath)}`;

  return (
    <section
      className={`overflow-hidden rounded-2xl border border-navy-700/20 px-5 py-4 shadow-[0_12px_30px_rgba(8,23,58,0.12)] ${className}`}
      style={{
        background: ad.backgroundHex ?? "#102b57",
        color: "#f4f5f6",
      }}
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-white/80">
        Sponsored · {ad.advertiserName}
      </p>
      <div className="mt-2 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-white">{ad.headline ?? "Featured Partner"}</p>
          {ad.body ? <p className="mt-1 text-sm text-white/90">{ad.body}</p> : null}
          <a
            className="mt-3 inline-flex rounded-full bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-navy-900"
            href={clickUrl}
          >
            {ad.ctaLabel ?? "Learn More"}
          </a>
        </div>
        {ad.imageUrl ? (
          <img
            src={ad.imageUrl}
            alt={ad.altText ?? ad.advertiserName}
            className="hidden h-16 w-24 rounded-lg object-cover sm:block"
          />
        ) : null}
      </div>
    </section>
  );
}

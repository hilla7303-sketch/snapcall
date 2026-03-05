"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";

type TimelineItem = {
  id: string;
  label: string;
  date: string;
  time: string;
  location: string;
  type: "golf" | "lodging" | "event";
};

type Trip = {
  title: string;
  destination?: string;
};

export default function TripTimelinePage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tripId = params?.id as string;
  const inviteToken = searchParams.get("invite");
  const captainToken = searchParams.get("captain");
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [trip, setTrip] = useState<Trip | null>(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const headers = new Headers();
      if (inviteToken) headers.set("x-invite-token", inviteToken);
      if (captainToken) headers.set("x-captain-token", captainToken);
      const response = await fetch(`/api/trips/${tripId}`, { headers });
      const data = await response.json();
      if (response.ok && mounted) {
        setTimeline(data.trip?.timeline ?? []);
        setTrip(data.trip ?? null);
      }
    };
    if (tripId) load();
    return () => {
      mounted = false;
    };
  }, [tripId, inviteToken, captainToken]);

  return (
    <div className="min-h-screen px-6 py-12">
      <div className="mx-auto max-w-4xl">
        <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
            Trip Timeline
          </p>
          <h1 className="display-text mt-2 text-4xl text-navy-900">
            {trip?.title ?? "ChipIn Trip"}
          </h1>
          <p className="mt-2 text-sm text-navy-600">{trip?.destination ?? ""}</p>
        </div>

        <div className="mt-6 grid gap-4">
          {timeline.length === 0 && (
            <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 text-sm text-navy-600">
              Timeline not set yet.
            </div>
          )}
          {timeline.map((item) => (
            <div
              key={item.id}
              className="rounded-3xl border border-navy-800/15 bg-white/90 p-5 shadow-[0_18px_30px_rgba(10,16,32,0.1)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold text-navy-900">{item.label}</p>
                  <p className="text-xs uppercase tracking-[0.3em] text-navy-600">
                    {item.type}
                  </p>
                </div>
                <div className="text-xs uppercase tracking-[0.3em] text-navy-600">
                  {item.date} · {item.time}
                </div>
              </div>
              <p className="mt-2 text-sm text-navy-700">{item.location}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

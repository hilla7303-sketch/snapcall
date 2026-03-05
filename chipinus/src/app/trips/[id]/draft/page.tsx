"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";

type DraftVote = "yes" | "no" | "maybe";

type DraftState = {
  trip: {
    id: string;
    title: string;
    destination: string | null;
    travel_month: string | null;
  } | null;
  access: {
    role: "captain" | "guest" | "none";
    captainToken?: string;
    inviteToken?: string;
  };
  session: {
    id: string;
    status: "active" | "closed";
    title: string;
    video_room_url: string | null;
    current_item_index: number;
  } | null;
  items: {
    id: string;
    item_key: string | null;
    item_label: string;
    sort_order: number;
    status: "pending" | "active" | "completed";
    tally: { yes: number; no: number; maybe: number };
    myVote: DraftVote | null;
  }[];
  packages: {
    id: string;
    package_name: string;
    price_per_person: number;
    payload: Record<string, unknown> | null;
  }[];
};

export default function DraftPartyPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const tripId = params.id;

  const captainToken = searchParams.get("captain") ?? "";
  const inviteToken = searchParams.get("invite") ?? "";

  const [state, setState] = useState<DraftState | null>(null);
  const [status, setStatus] = useState<string>("Loading draft state...");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  const [draftTitle, setDraftTitle] = useState("Live Draft Party");
  const [videoRoomUrl, setVideoRoomUrl] = useState("");
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([]);

  const accessQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (captainToken) params.set("captain", captainToken);
    if (inviteToken) params.set("invite", inviteToken);
    return params.toString();
  }, [captainToken, inviteToken]);

  const authedFetch = useCallback(
    (path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (captainToken) headers.set("x-captain-token", captainToken);
      if (inviteToken) headers.set("x-invite-token", inviteToken);
      return fetch(path, { ...init, headers });
    },
    [captainToken, inviteToken]
  );

  const loadState = useCallback(async () => {
    try {
      const url = `/api/trips/${tripId}/draft/state${accessQuery ? `?${accessQuery}` : ""}`;
      const response = await authedFetch(url);
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? "Failed to load draft state.");
      setState(data);
      if (!data.session) {
        setSelectedPackageIds((prev) =>
          prev.length > 0 ? prev : (data.packages ?? []).map((pkg: { id: string }) => pkg.id)
        );
      }
      setStatus(data.session ? "Draft party live." : "No active draft party yet.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to load draft state.");
    } finally {
      setLoading(false);
    }
  }, [accessQuery, authedFetch, tripId]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void loadState();
    }, 3000);
    return () => window.clearInterval(interval);
  }, [loadState]);

  const togglePackage = (packageId: string) => {
    setSelectedPackageIds((prev) =>
      prev.includes(packageId) ? prev.filter((id) => id !== packageId) : [...prev, packageId]
    );
  };

  const startDraft = async () => {
    if (selectedPackageIds.length === 0) {
      setStatus("Select at least one package to start the draft.");
      return;
    }

    setWorking(true);
    setStatus("Starting draft party...");

    try {
      const packages = (state?.packages ?? []).filter((pkg) => selectedPackageIds.includes(pkg.id));
      const items = packages.map((pkg) => ({
        key: pkg.id,
        label: `${pkg.package_name} · $${pkg.price_per_person}/person`,
        payload: pkg.payload,
      }));

      const response = await authedFetch(`/api/trips/${tripId}/draft/start${accessQuery ? `?${accessQuery}` : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draftTitle,
          videoRoomUrl,
          items,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? "Failed to start draft party.");

      setStatus("Draft party started.");
      await loadState();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to start draft party.");
    } finally {
      setWorking(false);
    }
  };

  const castVote = async (itemId: string, vote: DraftVote) => {
    setWorking(true);
    try {
      const response = await authedFetch(`/api/trips/${tripId}/draft/vote${accessQuery ? `?${accessQuery}` : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, vote }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? "Failed to submit vote.");
      setState(data);
      setStatus("Vote recorded.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Vote failed.");
    } finally {
      setWorking(false);
    }
  };

  const advanceDraft = async (direction: "previous" | "next") => {
    setWorking(true);
    try {
      const response = await authedFetch(`/api/trips/${tripId}/draft/advance${accessQuery ? `?${accessQuery}` : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? "Failed to move draft.");
      setState(data);
      setStatus("Draft moved.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to move draft.");
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return <main className="mx-auto max-w-6xl px-4 py-10 text-sm text-navy-700">Loading Draft Party...</main>;
  }

  const isCaptain = state?.access.role === "captain";
  const activeItem = state?.items.find((item) => item.status === "active") ?? null;
  const videoUrl = state?.session?.video_room_url;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <section className="rounded-2xl border border-navy-900/15 bg-white p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-navy-700">Draft Party</p>
        <h1 className="mt-2 text-3xl font-semibold text-navy-900">
          {state?.trip?.title ?? "Trip"} · Live Group Draft
        </h1>
        <p className="mt-2 text-sm text-navy-700">
          Role: {state?.access.role ?? "none"} · {status}
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href={`/trips/${tripId}${accessQuery ? `?${accessQuery}` : ""}`}
            className="rounded-full border border-navy-900/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-navy-900"
          >
            Back to Trip HQ
          </a>
          {isCaptain && state?.session && (
            <>
              <button
                type="button"
                onClick={() => advanceDraft("previous")}
                disabled={working}
                className="rounded-full border border-navy-900/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-navy-900 disabled:opacity-50"
              >
                Previous Pick
              </button>
              <button
                type="button"
                onClick={() => advanceDraft("next")}
                disabled={working}
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white disabled:opacity-50"
              >
                Lock & Next Pick
              </button>
            </>
          )}
        </div>
      </section>

      {!state?.session && isCaptain && (
        <section className="mt-6 rounded-2xl border border-navy-900/15 bg-cream-100 p-6">
          <h2 className="text-xl font-semibold text-navy-900">Start Draft Party</h2>
          <p className="mt-1 text-sm text-navy-700">
            Start a live room, then your group can vote each pick in real time.
          </p>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <input
              className="rounded-lg border border-navy-900/15 px-3 py-2"
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              placeholder="Draft title"
            />
            <input
              className="rounded-lg border border-navy-900/15 px-3 py-2"
              value={videoRoomUrl}
              onChange={(event) => setVideoRoomUrl(event.target.value)}
              placeholder="Video room URL (optional, defaults to Jitsi)"
            />
          </div>

          <div className="mt-4 rounded-xl border border-navy-900/15 bg-white p-4">
            <p className="text-sm font-semibold text-navy-900">Select draft options</p>
            <div className="mt-2 grid gap-2">
              {(state.packages ?? []).map((pkg) => (
                <label key={pkg.id} className="flex items-center gap-2 text-sm text-navy-700">
                  <input
                    type="checkbox"
                    checked={selectedPackageIds.includes(pkg.id)}
                    onChange={() => togglePackage(pkg.id)}
                  />
                  {pkg.package_name} · ${pkg.price_per_person}/person
                </label>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={startDraft}
            disabled={working}
            className="mt-4 rounded-full bg-red-600 px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white disabled:opacity-50"
          >
            {working ? "Starting..." : "Start Draft Party"}
          </button>
        </section>
      )}

      {!state?.session && !isCaptain && (
        <section className="mt-6 rounded-2xl border border-navy-900/15 bg-cream-100 p-6 text-sm text-navy-700">
          Waiting for the Captain to start the draft party.
        </section>
      )}

      {state?.session && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <section className="rounded-2xl border border-navy-900/15 bg-white p-4">
            <h2 className="text-lg font-semibold text-navy-900">Live Video Room</h2>
            {videoUrl ? (
              <iframe
                src={videoUrl}
                title="Draft Party Live Room"
                className="mt-3 h-[520px] w-full rounded-xl border border-navy-900/20"
                allow="camera; microphone; fullscreen; display-capture"
              />
            ) : (
              <p className="mt-3 text-sm text-navy-700">No video room URL set.</p>
            )}
          </section>

          <section className="rounded-2xl border border-navy-900/15 bg-white p-4">
            <h2 className="text-lg font-semibold text-navy-900">Live Voting Board</h2>
            {activeItem && (
              <div className="mt-3 rounded-xl border border-red-600/30 bg-red-600/10 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-700">On the clock</p>
                <p className="mt-1 text-sm font-semibold text-navy-900">{activeItem.item_label}</p>
              </div>
            )}

            <div className="mt-4 space-y-3">
              {state.items.map((item) => (
                <article key={item.id} className="rounded-xl border border-navy-900/15 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-navy-900">{item.item_label}</p>
                      <p className="text-xs uppercase tracking-[0.2em] text-navy-600">{item.status}</p>
                    </div>
                    <div className="text-right text-xs text-navy-700">
                      <p>Yes: {item.tally.yes}</p>
                      <p>No: {item.tally.no}</p>
                      <p>Maybe: {item.tally.maybe}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => castVote(item.id, "yes")}
                      disabled={working || state.access.role === "none"}
                      className="rounded-full border border-navy-900/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-navy-900 disabled:opacity-50"
                    >
                      Vote Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => castVote(item.id, "maybe")}
                      disabled={working || state.access.role === "none"}
                      className="rounded-full border border-navy-900/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-navy-900 disabled:opacity-50"
                    >
                      Vote Maybe
                    </button>
                    <button
                      type="button"
                      onClick={() => castVote(item.id, "no")}
                      disabled={working || state.access.role === "none"}
                      className="rounded-full border border-navy-900/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-navy-900 disabled:opacity-50"
                    >
                      Vote No
                    </button>
                    <span className="self-center text-xs text-navy-600">
                      {item.myVote ? `Your vote: ${item.myVote}` : "No vote yet"}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

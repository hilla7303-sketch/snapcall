"use client";

import { useParams, useSearchParams } from "next/navigation";

export default function TripSummaryPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tripId = params?.id as string;
  const inviteToken = searchParams.get("invite");
  const captainToken = searchParams.get("captain");
  const accessQuery = captainToken
    ? `captain=${encodeURIComponent(captainToken)}`
    : inviteToken
      ? `invite=${encodeURIComponent(inviteToken)}`
      : "";

  return (
    <div className="min-h-screen px-6 py-12">
      <div className="mx-auto max-w-3xl rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
          Captain Summary Export
        </p>
        <h1 className="display-text mt-3 text-4xl text-navy-900">Trip Summary</h1>
        <p className="mt-3 text-sm text-navy-700">
          Download CSV or PDF with guest responses and tee time preferences.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            className="inline-flex rounded-full bg-navy-900 px-6 py-3 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
            href={`/trips/${tripId}/summary.csv${accessQuery ? `?${accessQuery}` : ""}`}
          >
            Download CSV
          </a>
          <a
            className="inline-flex rounded-full border border-navy-800/20 px-6 py-3 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
            href={`/trips/${tripId}/summary.pdf${accessQuery ? `?${accessQuery}` : ""}`}
          >
            Download PDF
          </a>
        </div>
      </div>
    </div>
  );
}

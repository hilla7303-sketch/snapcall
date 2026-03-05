"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/app/components/brand-logo";

export default function AdvertisePage() {
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [monthlyBudget, setMonthlyBudget] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus("Submitting...");

    try {
      const response = await fetch("/api/ads/leads", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          companyName,
          contactName,
          email,
          websiteUrl,
          monthlyBudget,
          notes,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Could not submit lead");
      }

      setStatus("Thanks. We will contact you with placement options.");
      setCompanyName("");
      setContactName("");
      setEmail("");
      setWebsiteUrl("");
      setMonthlyBudget("");
      setNotes("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not submit lead");
    }
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-navy-700/20 bg-white/85 px-6 py-4 shadow-[0_12px_30px_rgba(8,23,58,0.14)]">
        <BrandLogo />
        <Link
          href="/"
          className="rounded-full border border-navy-700/25 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-navy-900"
        >
          Back to Home
        </Link>
      </header>

      <section className="mt-8 rounded-3xl border border-navy-700/20 bg-white/90 p-7 shadow-[0_20px_45px_rgba(8,23,58,0.14)]">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-navy-700">Media Kit</p>
        <h1 className="display-text mt-3 text-5xl leading-none text-navy-900">Advertise on ChipIn.us</h1>
        <p className="mt-4 max-w-3xl text-base text-navy-700">
          Reach captains organizing 8+ golfer trips with active budgets and near-term booking intent.
        </p>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["Hero Banner", "Top of homepage", "$800/month flat"],
            ["Package Feed Banner", "In calculator + package list", "$550/month flat"],
            ["Category Sponsor", "City/course/vendor spotlight", "$1,250/month"],
          ].map(([title, location, rate]) => (
            <article key={title} className="rounded-2xl border border-navy-700/15 bg-cream-100 p-4">
              <p className="display-text text-2xl text-navy-900">{title}</p>
              <p className="mt-1 text-sm text-navy-700">{location}</p>
              <p className="mt-3 text-sm font-semibold text-red-600">{rate}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-8 rounded-3xl border border-navy-700/20 bg-white/90 p-7 shadow-[0_20px_45px_rgba(8,23,58,0.14)]">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-navy-700">Sponsor Intake</p>
        <h2 className="display-text mt-3 text-4xl text-navy-900">Request Ad Placement</h2>

        <form className="mt-6 grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <label className="text-sm text-navy-700">
            Company Name*
            <input
              className="mt-1 w-full rounded-xl border border-navy-700/20 bg-cream-100 px-3 py-2 text-sm text-navy-900"
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
              required
            />
          </label>
          <label className="text-sm text-navy-700">
            Contact Name*
            <input
              className="mt-1 w-full rounded-xl border border-navy-700/20 bg-cream-100 px-3 py-2 text-sm text-navy-900"
              value={contactName}
              onChange={(event) => setContactName(event.target.value)}
              required
            />
          </label>
          <label className="text-sm text-navy-700">
            Work Email*
            <input
              className="mt-1 w-full rounded-xl border border-navy-700/20 bg-cream-100 px-3 py-2 text-sm text-navy-900"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="text-sm text-navy-700">
            Website URL
            <input
              className="mt-1 w-full rounded-xl border border-navy-700/20 bg-cream-100 px-3 py-2 text-sm text-navy-900"
              type="url"
              placeholder="https://"
              value={websiteUrl}
              onChange={(event) => setWebsiteUrl(event.target.value)}
            />
          </label>
          <label className="text-sm text-navy-700">
            Monthly Budget (USD)
            <input
              className="mt-1 w-full rounded-xl border border-navy-700/20 bg-cream-100 px-3 py-2 text-sm text-navy-900"
              type="number"
              min={0}
              value={monthlyBudget}
              onChange={(event) => setMonthlyBudget(event.target.value)}
            />
          </label>
          <label className="text-sm text-navy-700 md:col-span-2">
            Notes
            <textarea
              className="mt-1 h-28 w-full rounded-xl border border-navy-700/20 bg-cream-100 px-3 py-2 text-sm text-navy-900"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
          <div className="md:col-span-2">
            <button
              className="rounded-full bg-navy-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-white"
              type="submit"
            >
              Submit Sponsor Request
            </button>
          </div>
        </form>

        {status ? <p className="mt-4 text-sm text-navy-700">{status}</p> : null}
      </section>
    </main>
  );
}

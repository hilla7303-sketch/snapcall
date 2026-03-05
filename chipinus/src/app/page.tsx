"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { GeneratedPackage } from "@/app/lib/pricing";
import { BrandLogo } from "@/app/components/brand-logo";
import { isSupabaseConfigured, supabase } from "@/app/lib/supabase";

const areas = [
  "Southeast US",
  "Southwest US",
  "Texas Hill Country",
  "Carolina Coast",
  "Mountain West",
];

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type AddOnSelection = {
  includeFlights: boolean;
  includeRentalCar: boolean;
  includeFood: boolean;
  includeNightlife: boolean;
};

const defaultAddOnSelection: AddOnSelection = {
  includeFlights: false,
  includeRentalCar: false,
  includeFood: false,
  includeNightlife: false,
};

const formatCurrency = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

export default function Home() {
  const router = useRouter();
  const supabaseConfigured = isSupabaseConfigured && Boolean(supabase);

  const [budget, setBudget] = useState(1200);
  const [golfers, setGolfers] = useState(8);
  const [nights, setNights] = useState(3);
  const [area, setArea] = useState(areas[0]);
  const [travelMonth, setTravelMonth] = useState("October");

  const [packages, setPackages] = useState<GeneratedPackage[]>([]);
  const [packageAddOns, setPackageAddOns] = useState<Record<string, AddOnSelection>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountLoggedIn, setAccountLoggedIn] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authStatus, setAuthStatus] = useState<string | null>(null);

  const [curatedOptions, setCuratedOptions] = useState<GeneratedPackage[]>([]);
  const [actionStatus, setActionStatus] = useState<string | null>(null);

  const potTotal = useMemo(() => budget * golfers, [budget, golfers]);

  const getSelection = (packageId: string): AddOnSelection =>
    packageAddOns[packageId] ?? defaultAddOnSelection;

  const setSelection = (packageId: string, selection: AddOnSelection) => {
    setPackageAddOns((prev) => ({ ...prev, [packageId]: selection }));
  };

  const getSelectedAddOnLabels = (selection: AddOnSelection) =>
    [
      selection.includeFlights ? "Flights" : null,
      selection.includeRentalCar ? "Rental Car" : null,
      selection.includeFood ? "Food" : null,
      selection.includeNightlife ? "Nightlife/Events" : null,
    ].filter(Boolean) as string[];

  const getPriceWithAddOns = (pkg: GeneratedPackage, selection: AddOnSelection) =>
    pkg.baseComponents.lodgingPerPerson +
    pkg.baseComponents.golfPerPerson +
    pkg.baseComponents.opsPerPerson +
    (selection.includeFlights ? pkg.addOns.flightsPerPerson : 0) +
    (selection.includeRentalCar ? pkg.addOns.rentalCarPerPerson : 0) +
    (selection.includeFood ? pkg.addOns.foodPerPerson : 0) +
    (selection.includeNightlife ? pkg.addOns.nightlifePerPerson : 0);

  const authedSavedOptionsFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      if (!supabaseConfigured) throw new Error("Supabase auth is not configured.");
      if (!supabase) throw new Error("Supabase auth is not configured.");
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("Please sign in to save options.");

      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${accessToken}`);
      if (!headers.has("Content-Type") && init?.body) {
        headers.set("Content-Type", "application/json");
      }

      return fetch(path, { ...init, headers });
    },
    [supabaseConfigured]
  );

  useEffect(() => {
    if (!supabaseConfigured) return;

    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      setAccountLoggedIn(Boolean(session?.user));
      if (session?.user?.email) setAccountEmail(session.user.email);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccountLoggedIn(Boolean(session?.user));
      if (session?.user?.email) setAccountEmail(session.user.email);
      if (!session) setAccountPassword("");
    });

    return () => listener.subscription.unsubscribe();
  }, [supabaseConfigured]);

  useEffect(() => {
    if (!accountLoggedIn) {
      setCuratedOptions((prev) => prev.slice(0, 1));
    }
  }, [accountLoggedIn]);

  useEffect(() => {
    if (!accountLoggedIn || !supabaseConfigured) return;

    let mounted = true;
    const run = async () => {
      try {
        const response = await authedSavedOptionsFetch("/api/saved-options");
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "Failed to load saved options.");

        const savedOptions = Array.isArray(data.options) ? (data.options as GeneratedPackage[]) : [];
        if (!mounted) return;

        setCuratedOptions(savedOptions);
        const restoredSelections: Record<string, AddOnSelection> = {};
        for (const option of savedOptions) {
          restoredSelections[option.id] = {
            includeFlights: option.selectedAddOns.includes("Flights"),
            includeRentalCar: option.selectedAddOns.includes("Rental Car"),
            includeFood: option.selectedAddOns.includes("Food"),
            includeNightlife: option.selectedAddOns.includes("Nightlife/Events"),
          };
        }
        setPackageAddOns((prev) => ({ ...prev, ...restoredSelections }));
      } catch (err) {
        if (mounted) {
          setActionStatus(err instanceof Error ? err.message : "Failed to load saved options.");
        }
      }
    };

    void run();
    return () => {
      mounted = false;
    };
  }, [accountLoggedIn, authedSavedOptionsFetch, supabaseConfigured]);

  useEffect(() => {
    let mounted = true;

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/packages?budget=${budget}&golfers=${golfers}&nights=${nights}&area=${encodeURIComponent(area)}&travelMonth=${encodeURIComponent(travelMonth)}`
        );
        if (!response.ok) throw new Error("Failed to load packages");
        const data = await response.json();
        if (mounted) {
          setPackages(data.packages ?? []);
          setPackageAddOns({});
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Unexpected error");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void run();
    return () => {
      mounted = false;
    };
  }, [budget, golfers, nights, area, travelMonth]);

  const signUpAccount = async () => {
    if (!supabaseConfigured) {
      setAuthStatus("Supabase is not configured.");
      setActionStatus("Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
      return;
    }
    if (!accountEmail || !accountPassword) {
      setAuthStatus("Enter email and password.");
      setActionStatus("Enter email and password to create your login.");
      return;
    }

    setAuthLoading(true);
    setAuthStatus("Creating account...");
    setActionStatus("Creating account...");
    if (!supabase) {
      setActionStatus("Supabase auth is not configured.");
      return;
    }
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: accountEmail,
      password: accountPassword,
    });

    if (signUpError) {
      setAuthLoading(false);
      setAuthStatus(signUpError.message);
      setActionStatus(signUpError.message);
      return;
    }

    if (data.session) {
      setAuthLoading(false);
      setAuthStatus("Account created and signed in.");
      setActionStatus("Account created and signed in.");
      return;
    }

    setAuthLoading(false);
    setAuthStatus("Account created. Check your email to confirm.");
    setActionStatus("Account created. Check your email to confirm, then sign in.");
  };

  const signInAccount = async () => {
    if (!supabaseConfigured) {
      setAuthStatus("Supabase is not configured.");
      setActionStatus("Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
      return;
    }
    if (!accountEmail || !accountPassword) {
      setAuthStatus("Enter email and password.");
      setActionStatus("Enter email and password to sign in.");
      return;
    }

    setAuthLoading(true);
    setAuthStatus("Signing in...");
    setActionStatus("Signing in...");
    if (!supabase) {
      setActionStatus("Supabase auth is not configured.");
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: accountEmail,
      password: accountPassword,
    });

    if (signInError) {
      setAuthLoading(false);
      setAuthStatus(signInError.message);
      setActionStatus(signInError.message);
      return;
    }

    setAuthLoading(false);
    setAuthStatus("Signed in.");
    setActionStatus("Signed in.");
  };

  const signOutAccount = async () => {
    if (!supabaseConfigured) return;
    if (!supabase) return;
    setAuthLoading(true);
    setAuthStatus("Signing out...");
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      setAuthLoading(false);
      setAuthStatus(signOutError.message);
      setActionStatus(signOutError.message);
      return;
    }
    setAuthLoading(false);
    setAuthStatus("Signed out.");
    setActionStatus("Signed out.");
  };

  const addOption = async (pkg: GeneratedPackage) => {
    const exists = curatedOptions.some((option) => option.id === pkg.id);
    if (exists) {
      setActionStatus("That option is already in your shortlist.");
      return;
    }

    if (curatedOptions.length >= 1 && !accountLoggedIn) {
      setActionStatus("Login required to save multiple curated options.");
      return;
    }

    const selection = getSelection(pkg.id);
    const selectedAddOns = getSelectedAddOnLabels(selection);
    const customizedPackage: GeneratedPackage = {
      ...pkg,
      pricePerPerson: getPriceWithAddOns(pkg, selection),
      selectedAddOns,
      nightGame: selectedAddOns.includes("Nightlife/Events")
        ? pkg.nightGame
        : "Nightlife/Event add-on not included",
    };

    setCuratedOptions((prev) => [...prev, customizedPackage]);

    if (accountLoggedIn) {
      try {
        const response = await authedSavedOptionsFetch("/api/saved-options", {
          method: "POST",
          body: JSON.stringify({
            packageId: customizedPackage.id,
            option: customizedPackage,
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "Failed to save option.");
      } catch (err) {
        setActionStatus(err instanceof Error ? err.message : "Failed to save option.");
        return;
      }
    }

    setActionStatus(`${pkg.name} added to shortlist.`);
  };

  const removeOption = async (id: string) => {
    setCuratedOptions((prev) => prev.filter((option) => option.id !== id));

    if (accountLoggedIn) {
      try {
        const response = await authedSavedOptionsFetch(
          `/api/saved-options?packageId=${encodeURIComponent(id)}`,
          { method: "DELETE" }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "Failed to remove option.");
      } catch (err) {
        setActionStatus(err instanceof Error ? err.message : "Failed to remove saved option.");
      }
    }
  };

  const clearShortlist = () => {
    setCuratedOptions([]);
    setActionStatus("Shortlist cleared. Start building a new trip.");
  };

  const sendToVote = async () => {
    if (curatedOptions.length === 0) {
      setActionStatus("Add at least one option before sending to vote.");
      return;
    }

    setActionStatus("Creating trip and sending options for voting...");

    try {
      const createTripRes = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `ChipIn ${area} ${travelMonth}`,
          budgetPerPerson: budget,
          golfers,
          nights,
          destination: area,
          travelMonth,
          packages: curatedOptions.map((pkg) => ({
            packageName: pkg.name,
            pricePerPerson: pkg.pricePerPerson,
            payload: pkg,
          })),
        }),
      });
      const createTripData = await createTripRes.json();
      if (!createTripRes.ok) {
        throw new Error(createTripData?.error ?? "Failed to create trip");
      }

      const tripId = createTripData.trip?.id as string;
      const captainToken = createTripData.captainToken as string | undefined;
      if (!tripId || !captainToken) {
        throw new Error("Trip created but captain authorization token is missing.");
      }

      setActionStatus("Options sent. Redirecting to Trip HQ voting page...");
      const captainQuery = `?captain=${encodeURIComponent(captainToken)}`;
      router.push(`/trips/${tripId}${captainQuery}`);
    } catch (err) {
      setActionStatus(err instanceof Error ? err.message : "Failed to send options to vote");
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-navy-900/10 bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <BrandLogo showTagline={false} mode="header" />
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-navy-700">
            Basic Calculator MVP
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <section className="rounded-2xl border border-navy-900/12 bg-cream-100 p-5 sm:p-6">
          <h1 className="display-text text-4xl text-navy-900">Trip Calculator</h1>
          <p className="mt-2 text-sm text-navy-700">
            Enter budget, people, nights, month, and area. No 8-person minimum. Budget stays flexible until the group agrees.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-sm text-navy-700">
              Budget Per Person
              <input
                className="mt-1 w-full rounded-lg border border-navy-900/15 px-3 py-2"
                type="number"
                value={budget}
                onChange={(event) => setBudget(Math.max(1, Number(event.target.value) || 0))}
              />
            </label>
            <label className="text-sm text-navy-700">
              Number of People
              <input
                className="mt-1 w-full rounded-lg border border-navy-900/15 px-3 py-2"
                type="number"
                value={golfers}
                onChange={(event) => setGolfers(Math.max(1, Number(event.target.value) || 0))}
              />
            </label>
            <label className="text-sm text-navy-700">
              Number of Nights
              <input
                className="mt-1 w-full rounded-lg border border-navy-900/15 px-3 py-2"
                type="number"
                value={nights}
                onChange={(event) => setNights(Math.max(1, Number(event.target.value) || 0))}
              />
            </label>
            <label className="text-sm text-navy-700">
              Month
              <select
                className="mt-1 w-full rounded-lg border border-navy-900/15 px-3 py-2"
                value={travelMonth}
                onChange={(event) => setTravelMonth(event.target.value)}
              >
                {months.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-navy-700">
              Area of Country
              <select
                className="mt-1 w-full rounded-lg border border-navy-900/15 px-3 py-2"
                value={area}
                onChange={(event) => setArea(event.target.value)}
              >
                {areas.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="mt-4 text-sm text-navy-700">
            Estimated Pot (for later lock): <span className="font-semibold text-navy-900">{formatCurrency(potTotal)}</span>
          </p>

          <div className="mt-5 rounded-xl border border-navy-900/12 bg-white p-4">
            <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-navy-900">Pricing Model</h3>
            <p className="mt-1 text-sm text-navy-700">
              Base package includes lodging + golf + platform/ops. Choose add-ons separately on each package card.
            </p>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-navy-900/12 bg-white p-5">
          <h2 className="text-lg font-semibold text-navy-900">Save Multiple Options</h2>
          <p className="mt-1 text-sm text-navy-700">
            First option can be saved immediately. Create a login before saving additional options to your account.
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <input
              className="rounded-lg border border-navy-900/15 px-3 py-2 text-sm"
              placeholder="Email"
              value={accountEmail}
              onChange={(event) => setAccountEmail(event.target.value)}
            />
            <input
              className="rounded-lg border border-navy-900/15 px-3 py-2 text-sm"
              type="password"
              placeholder="Password"
              value={accountPassword}
              onChange={(event) => setAccountPassword(event.target.value)}
            />
            <button
              type="button"
              className="cursor-pointer rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white disabled:cursor-not-allowed disabled:opacity-50"
              onClick={signUpAccount}
              disabled={authLoading}
            >
              {authLoading ? "Working..." : "Create Login"}
            </button>
            <button
              type="button"
              className="cursor-pointer rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white disabled:cursor-not-allowed disabled:opacity-50"
              onClick={accountLoggedIn ? signOutAccount : signInAccount}
              disabled={authLoading}
            >
              {authLoading ? "Working..." : accountLoggedIn ? "Sign Out" : "Sign In"}
            </button>
          </div>
          <p className="mt-2 text-sm text-navy-700">{authStatus ?? "Enter credentials, then click a button."}</p>
          {!supabaseConfigured && (
            <p className="mt-2 text-sm text-red-700">
              Supabase auth not configured. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`.
            </p>
          )}
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-semibold text-navy-900">Curated Packages</h2>
          {loading && <p className="mt-3 text-sm text-navy-700">Loading packages...</p>}
          {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {!loading && !error &&
              packages.map((card) => {
                const selection = getSelection(card.id);
                const selectedAddOns = getSelectedAddOnLabels(selection);
                const totalPrice = getPriceWithAddOns(card, selection);

                return (
                  <article key={card.id} className="rounded-2xl border border-navy-900/12 bg-white p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold text-navy-900">{card.name}</h3>
                        <p className="text-sm text-navy-700">
                          {card.destination} · {card.nights} nights · {card.rounds} rounds
                        </p>
                      </div>
                      <span className="rounded-full bg-navy-900 px-3 py-1 text-sm font-semibold text-white">
                        {formatCurrency(totalPrice)}
                      </span>
                    </div>

                    <ul className="mt-3 space-y-1 text-sm text-navy-700">
                      <li>{card.house}</li>
                      <li>{card.golf}</li>
                      <li>
                        {selection.includeNightlife
                          ? card.nightGame
                          : "Nightlife/Event add-on not included"}
                      </li>
                    </ul>

                    <div className="mt-3 rounded-lg bg-cream-100 p-3 text-sm text-navy-800">
                      <p className="font-semibold text-navy-900">Per-Person Breakdown</p>
                      <p>Base Lodging: {formatCurrency(card.baseComponents.lodgingPerPerson)}</p>
                      <p>Base Golf: {formatCurrency(card.baseComponents.golfPerPerson)}</p>
                      <p>Platform/Ops: {formatCurrency(card.baseComponents.opsPerPerson)}</p>
                      {selectedAddOns.length > 0 ? (
                        <>
                          <p className="mt-1 font-semibold text-navy-900">Selected Add-ons</p>
                          {selectedAddOns.includes("Flights") && (
                            <p>Flights: {formatCurrency(card.addOns.flightsPerPerson)}</p>
                          )}
                          {selectedAddOns.includes("Rental Car") && (
                            <p>Rental Car: {formatCurrency(card.addOns.rentalCarPerPerson)}</p>
                          )}
                          {selectedAddOns.includes("Food") && (
                            <p>Food: {formatCurrency(card.addOns.foodPerPerson)}</p>
                          )}
                          {selectedAddOns.includes("Nightlife/Events") && (
                            <p>Nightlife/Events: {formatCurrency(card.addOns.nightlifePerPerson)}</p>
                          )}
                        </>
                      ) : (
                        <p className="mt-1">No add-ons selected.</p>
                      )}
                    </div>

                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <label className="flex items-center gap-2 text-sm text-navy-700">
                        <input
                          type="checkbox"
                          checked={selection.includeFlights}
                          onChange={(event) =>
                            setSelection(card.id, {
                              ...selection,
                              includeFlights: event.target.checked,
                            })
                          }
                        />
                        Flights
                      </label>
                      <label className="flex items-center gap-2 text-sm text-navy-700">
                        <input
                          type="checkbox"
                          checked={selection.includeRentalCar}
                          onChange={(event) =>
                            setSelection(card.id, {
                              ...selection,
                              includeRentalCar: event.target.checked,
                            })
                          }
                        />
                        Rental Car
                      </label>
                      <label className="flex items-center gap-2 text-sm text-navy-700">
                        <input
                          type="checkbox"
                          checked={selection.includeFood}
                          onChange={(event) =>
                            setSelection(card.id, {
                              ...selection,
                              includeFood: event.target.checked,
                            })
                          }
                        />
                        Food
                      </label>
                      <label className="flex items-center gap-2 text-sm text-navy-700">
                        <input
                          type="checkbox"
                          checked={selection.includeNightlife}
                          onChange={(event) =>
                            setSelection(card.id, {
                              ...selection,
                              includeNightlife: event.target.checked,
                            })
                          }
                        />
                        Nightlife/Events
                      </label>
                    </div>

                    <button
                      onClick={() => void addOption(card)}
                      className="mt-4 w-full rounded-full bg-red-600 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white"
                    >
                      Add to Shortlist
                    </button>
                  </article>
                );
              })}
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-navy-900/12 bg-cream-100 p-5">
          <h2 className="text-lg font-semibold text-navy-900">Shortlist & Voting</h2>
          {curatedOptions.length === 0 ? (
            <p className="mt-2 text-sm text-navy-700">No options selected yet.</p>
          ) : (
            <div className="mt-3 grid gap-2">
              {curatedOptions.map((option) => (
                <div
                  key={option.id}
                  className="flex items-center justify-between rounded-lg border border-navy-900/12 bg-white px-3 py-2 text-sm"
                >
                  <span>
                    {option.name} · {formatCurrency(option.pricePerPerson)}
                    {option.selectedAddOns.length > 0 ? ` · ${option.selectedAddOns.join(", ")}` : ""}
                  </span>
                  <button
                    onClick={() => void removeOption(option.id)}
                    className="text-xs font-semibold uppercase tracking-[0.2em] text-red-600"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={sendToVote}
              className="rounded-full bg-navy-900 px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white"
            >
              Send All To Vote
            </button>
            <button
              type="button"
              onClick={clearShortlist}
              className="rounded-full border border-navy-900/20 px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-navy-900"
            >
              New Trip
            </button>
            <p className="text-sm text-navy-700">Budget lock happens later, after group agreement.</p>
          </div>
        </section>

        <p className="mt-4 text-sm text-navy-600">{actionStatus ?? "Ready."}</p>
      </main>
    </div>
  );
}

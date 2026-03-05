"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";

type Trip = {
  id: string;
  title: string;
  budget_per_person: number;
  golfers: number;
  nights: number;
  destination?: string;
  travel_month?: string;
  start_date?: string | null;
  end_date?: string | null;
  status: string;
  selected_package_id?: string | null;
  notified_at?: string | null;
  timeline?: TimelineItem[] | null;
  tee_times_locked?: boolean | null;
};

type TripPackage = {
  id: string;
  package_name: string;
  price_per_person: number;
  payload: Record<string, unknown> | null;
};

type TripVote = {
  id: string;
  package_id: string;
  vote: "yes" | "no" | "maybe";
};

type Invite = {
  id: string;
  email: string;
  status: string;
  token: string;
  guest_name?: string | null;
  tee_time_pref?: string | null;
  tee_time_slot?: string | null;
};

type InviteLink = {
  email: string;
  link: string;
};

type TimelineItem = {
  id: string;
  label: string;
  date: string;
  time: string;
  location: string;
  type: "golf" | "lodging" | "event";
};

type BookingStatus =
  | "planned"
  | "hold"
  | "pending_payment"
  | "booked"
  | "failed"
  | "cancelled";

type TripBooking = {
  id: string;
  trip_id: string;
  package_id?: string | null;
  category: "golf" | "lodging" | "event" | "transport" | "other";
  vendor: string;
  item_name: string;
  booking_url?: string | null;
  external_booking_ref?: string | null;
  booking_status: BookingStatus;
  amount_cents?: number | null;
  currency?: string | null;
  start_at?: string | null;
  end_at?: string | null;
  booked_by?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at?: string | null;
};

type PotSummary = {
  totalInCents: number;
  totalOutCents: number;
  balanceCents: number;
  contributionDueCents: number;
  contributionPaidCents: number;
  outstandingCents: number;
};

type Contribution = {
  id: string;
  invite_id?: string | null;
  payer_email?: string | null;
  payer_name?: string | null;
  amount_due_cents: number;
  amount_paid_cents: number;
  status: "pending" | "partial" | "paid" | "cancelled";
  currency?: string | null;
};

type Disbursement = {
  id: string;
  booking_id?: string | null;
  amount_cents: number;
  currency?: string | null;
  destination_account?: string | null;
  stripe_transfer_id?: string | null;
  status: "pending" | "processing" | "paid" | "failed" | "cancelled";
  note?: string | null;
  failure_reason?: string | null;
};

const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""
);

const formatCurrency = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

const formatCents = (value?: number | null, currency = "USD") => {
  if (!value || Number.isNaN(value)) return "-";
  return (value / 100).toLocaleString("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
};

function CheckoutForm({ clientSecret }: { clientSecret: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const [message, setMessage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stripe || !elements) return;

    setProcessing(true);
    setMessage(null);

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: window.location.href,
      },
    });

    if (error) {
      setMessage(error.message ?? "Payment failed.");
      setProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      <button
        className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
        disabled={!stripe || processing}
      >
        {processing ? "Processing..." : "Pay Now"}
      </button>
      {message && <p className="text-xs text-red-600">{message}</p>}
    </form>
  );
}

const defaultTimeline = (trip: Trip | null): TimelineItem[] => {
  if (!trip?.start_date) return [];
  const start = new Date(trip.start_date);
  const second = new Date(start);
  second.setDate(start.getDate() + 1);
  const third = new Date(start);
  third.setDate(start.getDate() + 2);
  const format = (date: Date) => date.toISOString().slice(0, 10);

  return [
    {
      id: "checkin",
      label: "Check-in + Welcome",
      date: format(start),
      time: "4:00 PM",
      location: trip.destination ?? "",
      type: "lodging",
    },
    {
      id: "round1",
      label: "Round 1",
      date: format(second),
      time: "8:30 AM",
      location: "Course 1",
      type: "golf",
    },
    {
      id: "night1",
      label: "Night Game",
      date: format(second),
      time: "7:30 PM",
      location: "Downtown",
      type: "event",
    },
    {
      id: "round2",
      label: "Round 2",
      date: format(third),
      time: "9:00 AM",
      location: "Course 2",
      type: "golf",
    },
  ];
};

export default function TripPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tripId = params?.id as string;
  const inviteToken = searchParams.get("invite");
  const captainTokenParam = searchParams.get("captain");
  const [trip, setTrip] = useState<Trip | null>(null);
  const [packages, setPackages] = useState<TripPackage[]>([]);
  const [votes, setVotes] = useState<TripVote[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [selectedPackage, setSelectedPackage] = useState<TripPackage | null>(null);
  const [status, setStatus] = useState("Loading trip...");
  const [stripeStatus, setStripeStatus] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [inviteEmails, setInviteEmails] = useState("");
  const [inviteLinks, setInviteLinks] = useState<InviteLink[]>([]);
  const [finalizeStatus, setFinalizeStatus] = useState<string | null>(null);
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const [inviteDetails, setInviteDetails] = useState<Invite | null>(null);
  const [guestName, setGuestName] = useState("");
  const [teeTimePref, setTeeTimePref] = useState("early");
  const [captainConfirmed, setCaptainConfirmed] = useState(false);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [teeTimeAssignments, setTeeTimeAssignments] = useState<Record<string, string>>({});
  const [assignmentStatus, setAssignmentStatus] = useState<string | null>(null);
  const [newGuestEmail, setNewGuestEmail] = useState("");
  const [newGuestName, setNewGuestName] = useState("");
  const [guestStatus, setGuestStatus] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [timelineStatus, setTimelineStatus] = useState<string | null>(null);
  const [bookings, setBookings] = useState<TripBooking[]>([]);
  const [bookingStatusMessage, setBookingStatusMessage] = useState<string | null>(null);
  const [bookingCategory, setBookingCategory] = useState<TripBooking["category"]>("golf");
  const [bookingVendor, setBookingVendor] = useState("");
  const [bookingItemName, setBookingItemName] = useState("");
  const [bookingUrl, setBookingUrl] = useState("");
  const [bookingAmount, setBookingAmount] = useState("");
  const [bookingRefDrafts, setBookingRefDrafts] = useState<Record<string, string>>({});
  const [bookingUrlDrafts, setBookingUrlDrafts] = useState<Record<string, string>>({});
  const [potSummary, setPotSummary] = useState<PotSummary | null>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [disbursements, setDisbursements] = useState<Disbursement[]>([]);
  const [potStatus, setPotStatus] = useState<string | null>(null);
  const [contributionClientSecret, setContributionClientSecret] = useState<string | null>(null);
  const [selectedContributionId, setSelectedContributionId] = useState<string | null>(null);
  const [payoutBookingId, setPayoutBookingId] = useState("");
  const [payoutDestination, setPayoutDestination] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutNote, setPayoutNote] = useState("");
  const [captainToken, setCaptainToken] = useState<string>(captainTokenParam ?? "");
  const [accessRole, setAccessRole] = useState<"captain" | "guest" | "none">(
    captainTokenParam ? "captain" : inviteToken ? "guest" : "none"
  );

  const authedFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers ?? {});
      if (inviteToken) headers.set("x-invite-token", inviteToken);
      if (captainToken) headers.set("x-captain-token", captainToken);
      const url = new URL(path, window.location.origin);
      if (inviteToken && !url.searchParams.get("invite")) {
        url.searchParams.set("invite", inviteToken);
      }
      if (captainToken && !url.searchParams.get("captain")) {
        url.searchParams.set("captain", captainToken);
      }
      return fetch(url.toString(), { ...init, headers });
    },
    [captainToken, inviteToken]
  );

  const loadPotState = useCallback(async () => {
    if (!tripId) return;
    try {
      const response = await authedFetch(`/api/trips/${tripId}/pot/summary`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Failed to load Trip Pot");
      }
      setPotSummary(data.summary ?? null);
      setContributions(data.contributions ?? []);
      setDisbursements(data.disbursements ?? []);
    } catch (error) {
      setPotStatus(error instanceof Error ? error.message : "Failed to load Trip Pot");
    }
  }, [tripId, authedFetch]);

  useEffect(() => {
    if (!tripId || typeof window === "undefined") return;
    if (captainTokenParam) {
      setCaptainToken(captainTokenParam);
      window.localStorage.setItem(`chipin_captain_${tripId}`, captainTokenParam);
      setAccessRole("captain");
      return;
    }
    const saved = window.localStorage.getItem(`chipin_captain_${tripId}`);
    if (saved) {
      setCaptainToken(saved);
      setAccessRole("captain");
    }
  }, [captainTokenParam, tripId]);

  useEffect(() => {
    let mounted = true;

    const loadTrip = async () => {
      try {
        const response = await authedFetch(`/api/trips/${tripId}`);
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error ?? "Trip not found");
        }
        if (mounted) {
          setTrip(data.trip);
          setPackages(data.packages ?? []);
          setVotes(data.votes ?? []);
          setInvites(data.invites ?? []);
          setBookings(data.bookings ?? []);
          setSelectedPackage(data.selectedPackage ?? null);
          setStartDate(data.trip?.start_date ?? "");
          setEndDate(data.trip?.end_date ?? "");
          const initialAssignments: Record<string, string> = {};
          (data.invites ?? []).forEach((invite: Invite) => {
            if (invite.tee_time_slot) {
              initialAssignments[invite.id] = invite.tee_time_slot;
            }
          });
          setTeeTimeAssignments(initialAssignments);
          const fallbackTimeline = defaultTimeline(data.trip);
          setTimeline(data.trip?.timeline ?? fallbackTimeline);
          const refMap: Record<string, string> = {};
          const urlMap: Record<string, string> = {};
          (data.bookings ?? []).forEach((booking: TripBooking) => {
            refMap[booking.id] = booking.external_booking_ref ?? "";
            urlMap[booking.id] = booking.booking_url ?? "";
          });
          setBookingRefDrafts(refMap);
          setBookingUrlDrafts(urlMap);
          if (data.access?.role) {
            setAccessRole(data.access.role);
          }
          if (data.access?.captainToken) {
            setCaptainToken(data.access.captainToken);
            if (typeof window !== "undefined") {
              window.localStorage.setItem(`chipin_captain_${tripId}`, data.access.captainToken);
            }
          }
          setStatus("Ready.");
          void loadPotState();
        }
      } catch (err) {
        if (mounted) {
          setStatus(err instanceof Error ? err.message : "Failed to load trip");
        }
      }
    };

    if (tripId) {
      loadTrip();
    }

    return () => {
      mounted = false;
    };
  }, [tripId, authedFetch, loadPotState]);

  useEffect(() => {
    let mounted = true;
    const loadInvite = async () => {
      if (!inviteToken) return;
      try {
        const response = await authedFetch(
          `/api/trips/${tripId}/invites/lookup?token=${inviteToken}`
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error ?? "Invite not found");
        }
        if (mounted) {
          setInviteDetails(data.invite);
          setGuestName(data.invite?.guest_name ?? "");
          setTeeTimePref(data.invite?.tee_time_pref ?? "early");
        }
      } catch (err) {
        if (mounted) {
          setInviteStatus(err instanceof Error ? err.message : "Invite not found");
        }
      }
    };

    if (tripId && inviteToken) {
      loadInvite();
    }

    return () => {
      mounted = false;
    };
  }, [tripId, inviteToken, authedFetch]);

  const voteCounts = useMemo(() => {
    return packages.reduce<Record<string, { yes: number; no: number; maybe: number }>>(
      (acc, pkg) => {
        const pkgVotes = votes.filter((vote) => vote.package_id === pkg.id);
        acc[pkg.id] = {
          yes: pkgVotes.filter((vote) => vote.vote === "yes").length,
          no: pkgVotes.filter((vote) => vote.vote === "no").length,
          maybe: pkgVotes.filter((vote) => vote.vote === "maybe").length,
        };
        return acc;
      },
      {}
    );
  }, [packages, votes]);

  const topPackage = useMemo(() => {
    return packages
      .map((pkg) => ({
        pkg,
        score: (voteCounts[pkg.id]?.yes ?? 0) * 2 + (voteCounts[pkg.id]?.maybe ?? 0),
      }))
      .sort((a, b) => b.score - a.score)[0]?.pkg;
  }, [packages, voteCounts]);

  const teeTimeSummary = useMemo(() => {
    const counts = invites.reduce<Record<string, number>>((acc, invite) => {
      const pref = invite.tee_time_pref ?? "unknown";
      acc[pref] = (acc[pref] ?? 0) + 1;
      return acc;
    }, {});
    return counts;
  }, [invites]);

  const teeTimeConflicts = useMemo(() => {
    const slotMap: Record<string, Invite[]> = {};
    invites.forEach((invite) => {
      const raw = teeTimeAssignments[invite.id] ?? invite.tee_time_slot ?? "";
      const slot = raw.trim();
      if (!slot) return;
      slotMap[slot] = slotMap[slot] ? [...slotMap[slot], invite] : [invite];
    });
    return Object.entries(slotMap).filter(([, list]) => list.length > 1);
  }, [invites, teeTimeAssignments]);

  const bookingSummary = useMemo(() => {
    const total = bookings.length;
    const booked = bookings.filter((item) => item.booking_status === "booked").length;
    const inFlight = bookings.filter((item) =>
      ["planned", "hold", "pending_payment"].includes(item.booking_status)
    ).length;
    const issues = bookings.filter((item) =>
      ["failed", "cancelled"].includes(item.booking_status)
    ).length;
    return { total, booked, inFlight, issues };
  }, [bookings]);

  const accessQuery = useMemo(() => {
    if (captainToken) return `captain=${encodeURIComponent(captainToken)}`;
    if (inviteToken) return `invite=${encodeURIComponent(inviteToken)}`;
    return "";
  }, [captainToken, inviteToken]);
  const isCaptain = accessRole === "captain";

  const submitVote = async (pkgId: string, vote: "yes" | "no" | "maybe") => {
    setStatus("Submitting vote...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/votes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: pkgId, vote }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Vote failed");
      }
      setVotes((prev) => [...prev, data.vote]);
      setStatus("Vote recorded.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Vote failed");
    }
  };

  const respondToInvite = async (response: "accepted" | "declined") => {
    if (!inviteToken) return;
    setInviteStatus("Submitting response...");
    try {
      const res = await authedFetch(`/api/trips/${tripId}/invites/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: inviteToken,
          status: response,
          guestName,
          teeTimePref,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error ?? "Invite response failed");
      }
      setInviteDetails(data.invite);
      setInviteStatus(`Invite ${response}.`);
    } catch (err) {
      setInviteStatus(err instanceof Error ? err.message : "Invite response failed");
    }
  };

  const createPaymentIntent = async () => {
    if (!trip) return;
    setStripeStatus("Creating payment intent...");
    try {
      const response = await authedFetch("/api/stripe/create-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: trip.budget_per_person * trip.golfers,
          currency: "usd",
          description: trip.title,
          metadata: { tripId: trip.id },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Stripe setup failed");
      }
      setClientSecret(data.clientSecret ?? null);
      setStripeStatus(`PaymentIntent ready: ${data.paymentIntentId}`);
    } catch (err) {
      setStripeStatus(err instanceof Error ? err.message : "Stripe setup failed");
    }
  };

  const allocateContributions = async () => {
    setPotStatus("Allocating contribution shares...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/contributions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "split_even",
          replaceExisting: true,
          includePending: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Could not allocate contributions");
      }
      setContributions(data.contributions ?? []);
      setPotStatus("Contribution shares created.");
      await loadPotState();
    } catch (error) {
      setPotStatus(error instanceof Error ? error.message : "Could not allocate contributions");
    }
  };

  const startContributionCheckout = async (contributionId: string) => {
    setPotStatus("Preparing payment...");
    try {
      const response = await authedFetch(
        `/api/trips/${tripId}/contributions/${contributionId}/intent`,
        {
          method: "POST",
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Failed to create payment intent");
      }
      setSelectedContributionId(contributionId);
      setContributionClientSecret(data.clientSecret ?? null);
      setPotStatus("Payment form ready.");
    } catch (error) {
      setPotStatus(error instanceof Error ? error.message : "Payment setup failed");
    }
  };

  const disburseForBooking = async () => {
    if (!payoutBookingId || !payoutDestination || !payoutAmount) {
      setPotStatus("Select a booking, destination account, and amount.");
      return;
    }
    setPotStatus("Submitting disbursement...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/disbursements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: payoutBookingId,
          destinationAccount: payoutDestination,
          amount: Number(payoutAmount),
          note: payoutNote || null,
          requestedBy: "captain",
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Disbursement failed");
      }
      setPotStatus("Disbursement created.");
      setPayoutAmount("");
      setPayoutNote("");
      await loadPotState();
    } catch (error) {
      setPotStatus(error instanceof Error ? error.message : "Disbursement failed");
    }
  };

  const sendInvites = async () => {
    const emails = inviteEmails
      .split(/[,\n]/)
      .map((email) => email.trim())
      .filter(Boolean);

    if (emails.length === 0) {
      setStatus("Add at least one email.");
      return;
    }

    setStatus("Creating invites...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emails }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Invite failed");
      }
      setInviteLinks(data.invites ?? []);
      setInviteEmails("");
      if (data?.emailsQueued === false && data?.warning) {
        setStatus(`Invites created, but email send failed: ${data.warning}`);
      } else if (data?.emailsQueued === true) {
        setStatus("Invites created and emails sent.");
      } else {
        setStatus("Invites created. Share the links below.");
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Invite failed");
    }
  };

  const finalizePackage = async (packageId?: string) => {
    if (!captainConfirmed) {
      setFinalizeStatus("Please confirm as Captain before finalizing.");
      return;
    }
    const finalPackageId = packageId ?? topPackage?.id;
    if (!finalPackageId || !trip) {
      setFinalizeStatus("Select a package first.");
      return;
    }
    setFinalizeStatus("Finalizing trip...");
    try {
      const response = await authedFetch(`/api/trips/${trip.id}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: finalPackageId }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Finalize failed");
      }
      setTrip(data.trip);
      setFinalizeStatus("Trip finalized and payment captured.");
    } catch (err) {
      setFinalizeStatus(err instanceof Error ? err.message : "Finalize failed");
    }
  };

  const updateDates = async () => {
    if (!tripId) return;
    setStatus("Saving dates...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/dates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startDate, endDate }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Failed to save dates");
      }
      setTrip(data.trip);
      setTimeline((prev) => (prev.length ? prev : defaultTimeline(data.trip)));
      setStatus("Dates saved.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to save dates");
    }
  };

  const saveTeeTimes = async () => {
    if (!tripId) return;
    if (trip?.tee_times_locked) {
      setAssignmentStatus("Tee times are locked.");
      return;
    }
    setAssignmentStatus("Saving tee times...");
    try {
      const assignments = Object.entries(teeTimeAssignments).map(([inviteId, slot]) => ({
        inviteId,
        teeTimeSlot: slot,
      }));
      const response = await authedFetch(`/api/trips/${tripId}/tee-times`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignments }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Failed to save tee times");
      }
      setInvites((prev) =>
        prev.map((invite) => {
          const updated = data.updated?.find((u: Invite) => u.id === invite.id);
          return updated ?? invite;
        })
      );
      setAssignmentStatus("Tee times saved.");
    } catch (err) {
      setAssignmentStatus(err instanceof Error ? err.message : "Failed to save tee times");
    }
  };

  const addGuest = async () => {
    if (!newGuestEmail) {
      setGuestStatus("Enter an email.");
      return;
    }
    setGuestStatus("Adding guest...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/guests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: newGuestEmail, guestName: newGuestName }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Add guest failed");
      }
      setInvites((prev) => [data.invite, ...prev]);
      setNewGuestEmail("");
      setNewGuestName("");
      setGuestStatus("Guest added.");
    } catch (err) {
      setGuestStatus(err instanceof Error ? err.message : "Add guest failed");
    }
  };

  const removeGuest = async (inviteId: string) => {
    setGuestStatus("Removing guest...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/guests`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Remove guest failed");
      }
      setInvites((prev) => prev.filter((invite) => invite.id !== inviteId));
      setGuestStatus("Guest removed.");
    } catch (err) {
      setGuestStatus(err instanceof Error ? err.message : "Remove guest failed");
    }
  };

  const createBooking = async () => {
    if (!bookingVendor || !bookingItemName) {
      setBookingStatusMessage("Vendor and item name are required.");
      return;
    }

    setBookingStatusMessage("Creating booking item...");
    try {
      const parsedAmount = bookingAmount ? Number(bookingAmount) : null;
      const response = await authedFetch(`/api/trips/${tripId}/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: bookingCategory,
          vendor: bookingVendor,
          itemName: bookingItemName,
          bookingUrl: bookingUrl || null,
          amount: parsedAmount,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Failed to create booking");
      }
      const created = data.booking as TripBooking;
      setBookings((prev) => [created, ...prev]);
      setBookingRefDrafts((prev) => ({ ...prev, [created.id]: "" }));
      setBookingUrlDrafts((prev) => ({ ...prev, [created.id]: created.booking_url ?? "" }));
      setBookingVendor("");
      setBookingItemName("");
      setBookingUrl("");
      setBookingAmount("");
      setBookingStatusMessage("Booking item created.");
    } catch (err) {
      setBookingStatusMessage(err instanceof Error ? err.message : "Failed to create booking");
    }
  };

  const generateBookingsFromPackage = async () => {
    const packageId = selectedPackage?.id ?? topPackage?.id;
    if (!packageId) {
      setBookingStatusMessage("Finalize or select a package first.");
      return;
    }
    setBookingStatusMessage("Generating booking checklist from package...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoCreateFromPackage: true,
          packageId,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Could not generate bookings");
      }
      const created = (data.bookings ?? []) as TripBooking[];
      setBookings((prev) => [...created, ...prev]);
      const newRefs: Record<string, string> = {};
      const newUrls: Record<string, string> = {};
      created.forEach((booking) => {
        newRefs[booking.id] = booking.external_booking_ref ?? "";
        newUrls[booking.id] = booking.booking_url ?? "";
      });
      setBookingRefDrafts((prev) => ({ ...prev, ...newRefs }));
      setBookingUrlDrafts((prev) => ({ ...prev, ...newUrls }));
      setBookingStatusMessage("Booking checklist generated.");
    } catch (err) {
      setBookingStatusMessage(err instanceof Error ? err.message : "Could not generate bookings");
    }
  };

  const updateBooking = async (
    bookingId: string,
    payload: {
      bookingStatus?: BookingStatus;
      externalBookingRef?: string;
      bookingUrl?: string;
      note?: string;
    }
  ) => {
    setBookingStatusMessage("Updating booking...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/bookings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId,
          bookingStatus: payload.bookingStatus,
          externalBookingRef: payload.externalBookingRef,
          bookingUrl: payload.bookingUrl,
          note: payload.note,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Booking update failed");
      }
      const updated = data.booking as TripBooking;
      setBookings((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      setBookingRefDrafts((prev) => ({
        ...prev,
        [updated.id]: updated.external_booking_ref ?? "",
      }));
      setBookingUrlDrafts((prev) => ({
        ...prev,
        [updated.id]: updated.booking_url ?? "",
      }));
      setBookingStatusMessage("Booking updated.");
    } catch (err) {
      setBookingStatusMessage(err instanceof Error ? err.message : "Booking update failed");
    }
  };

  const removeBooking = async (bookingId: string) => {
    setBookingStatusMessage("Removing booking...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/bookings`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Remove failed");
      }
      if (data.ok) {
        setBookings((prev) => prev.filter((booking) => booking.id !== bookingId));
      }
      setBookingStatusMessage("Booking removed.");
    } catch (err) {
      setBookingStatusMessage(err instanceof Error ? err.message : "Remove failed");
    }
  };

  const saveTimeline = async () => {
    if (!tripId) return;
    if (trip?.status === "confirmed") {
      setTimelineStatus("Timeline locked after confirmation.");
      return;
    }
    setTimelineStatus("Saving timeline...");
    try {
      const response = await authedFetch(`/api/trips/${tripId}/timeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeline }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Timeline save failed");
      }
      setTimelineStatus("Timeline saved.");
      setTrip(data.trip);
    } catch (err) {
      setTimelineStatus(err instanceof Error ? err.message : "Timeline save failed");
    }
  };

  const addTimelineItem = () => {
    if (trip?.status === "confirmed") {
      setTimelineStatus("Timeline locked after confirmation.");
      return;
    }
    const id = `item-${Math.random().toString(36).slice(2, 8)}`;
    setTimeline((prev) => [
      ...prev,
      {
        id,
        label: "New Item",
        date: startDate || new Date().toISOString().slice(0, 10),
        time: "10:00 AM",
        location: trip?.destination ?? "",
        type: "event",
      },
    ]);
  };

  return (
    <div className="min-h-screen px-6 py-10">
      <div className="mx-auto max-w-5xl">
        {inviteToken && (
          <div className="mb-6 rounded-2xl border border-gold-500/40 bg-gold-500/10 p-4 text-xs uppercase tracking-[0.3em] text-navy-900">
            Invite token detected. You can vote on packages below.
          </div>
        )}
        {inviteDetails && (
          <div className="mb-6 rounded-2xl border border-navy-800/15 bg-white/90 p-4 text-sm text-navy-900">
            <p className="text-xs uppercase tracking-[0.3em] text-navy-700">
              Invite for {inviteDetails.email}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs uppercase tracking-[0.3em] text-navy-600">
                  Name
                </label>
                <input
                  className="mt-2 w-full rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm"
                  value={guestName}
                  onChange={(event) => setGuestName(event.target.value)}
                />
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.3em] text-navy-600">
                  Tee Time Preference
                </label>
                <select
                  className="mt-2 w-full rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm"
                  value={teeTimePref}
                  onChange={(event) => setTeeTimePref(event.target.value)}
                >
                  <option value="early">Early AM</option>
                  <option value="mid">Mid Day</option>
                  <option value="late">Twilight</option>
                </select>
              </div>
            </div>
            <p className="mt-2 text-sm text-navy-600">Status: {inviteDetails.status}</p>
            <div className="mt-3 flex gap-3">
              <button
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                onClick={() => respondToInvite("accepted")}
              >
                Accept
              </button>
              <button
                className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
                onClick={() => respondToInvite("declined")}
              >
                Decline
              </button>
              <span className="text-xs text-navy-600">{inviteStatus ?? ""}</span>
            </div>
          </div>
        )}

        <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
            Trip HQ
          </p>
          <h1 className="display-text mt-3 text-4xl text-navy-900">
            {trip?.title ?? "Trip"}
          </h1>
          <p className="mt-2 text-sm text-navy-600">
            {trip?.destination ?? "Destination"} · {trip?.travel_month ?? "Month"} ·{" "}
            {trip?.nights ?? "-"} nights · {trip?.golfers ?? "-"} golfers
          </p>
          <div className="mt-5 flex flex-wrap gap-3 text-xs uppercase tracking-[0.3em] text-navy-600">
            <span>Status: {trip?.status ?? "draft"}</span>
            <span>Role: {accessRole}</span>
            <span>Budget: {trip ? formatCurrency(trip.budget_per_person) : "-"}</span>
            <span>Trip ID: {trip?.id ?? "-"}</span>
            {trip?.notified_at && <span>Guests Notified</span>}
            {trip?.start_date && trip?.end_date && (
              <span>
                Dates: {trip.start_date} - {trip.end_date}
              </span>
            )}
          </div>
          {selectedPackage && (
            <div className="mt-4 rounded-2xl border border-gold-500/50 bg-gold-500/10 px-4 py-3 text-sm text-navy-900">
              <p className="text-xs uppercase tracking-[0.3em] text-navy-700">
                Finalized Package
              </p>
              <p className="mt-2 font-semibold">{selectedPackage.package_name}</p>
              <p className="text-sm text-navy-700">
                {formatCurrency(selectedPackage.price_per_person)} per person
              </p>
            </div>
          )}
          {topPackage && (
            <div className="mt-4 rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3 text-sm text-navy-900">
              Current leader: <span className="font-semibold">{topPackage.package_name}</span>
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
              href="/"
            >
              New Trip
            </Link>
            <button
              className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
              onClick={createPaymentIntent}
              disabled={!isCaptain}
            >
              Start Checkout
            </button>
            <button
              className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
              onClick={() => finalizePackage()}
              disabled={!captainConfirmed || !isCaptain}
            >
              Finalize Leader
            </button>
            <a
              className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
              href={`/trips/${tripId}/summary${accessQuery ? `?${accessQuery}` : ""}`}
            >
              Captain Summary
            </a>
            <a
              className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
              href={`/trips/${tripId}/timeline${accessQuery ? `?${accessQuery}` : ""}`}
            >
              Guest Timeline
            </a>
            <a
              className="rounded-full border border-red-600/30 bg-red-600/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-red-700"
              href={`/trips/${tripId}/draft${accessQuery ? `?${accessQuery}` : ""}`}
            >
              Draft Party
            </a>
            <span className="text-xs text-navy-600">{stripeStatus ?? ""}</span>
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-navy-700">
            <input
              type="checkbox"
              id="captain-confirm"
              checked={captainConfirmed}
              onChange={(event) => setCaptainConfirmed(event.target.checked)}
              disabled={!isCaptain}
            />
            <label htmlFor="captain-confirm">
              I am the Captain and approve finalizing this package.
            </label>
          </div>
          {finalizeStatus && (
            <p className="mt-2 text-xs text-navy-600">{finalizeStatus}</p>
          )}
          {clientSecret && (
            <div className="mt-6 rounded-2xl border border-navy-800/15 bg-white/90 p-4">
              <Elements
                stripe={stripePromise}
                options={{
                  clientSecret,
                  appearance: { theme: "stripe" },
                }}
              >
                <CheckoutForm clientSecret={clientSecret} />
              </Elements>
            </div>
          )}
          <p className="mt-4 text-sm text-navy-700">{status}</p>
        </div>

        <div className="mt-8 grid gap-6">
          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Trip Pot Ledger
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-4 text-sm text-navy-700">
              <div className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.3em] text-navy-600">Collected</p>
                <p className="display-text text-3xl text-navy-900">
                  {formatCents(potSummary?.totalInCents ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.3em] text-navy-600">Paid Out</p>
                <p className="display-text text-3xl text-navy-900">
                  {formatCents(potSummary?.totalOutCents ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.3em] text-navy-600">Available</p>
                <p className="display-text text-3xl text-navy-900">
                  {formatCents(potSummary?.balanceCents ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.3em] text-navy-600">Outstanding</p>
                <p className="display-text text-3xl text-red-600">
                  {formatCents(potSummary?.outstandingCents ?? 0)}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                onClick={allocateContributions}
                disabled={!isCaptain}
              >
                Allocate Shares
              </button>
              <button
                className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
                onClick={() => void loadPotState()}
              >
                Refresh Pot
              </button>
              <span className="text-xs text-navy-600">{potStatus ?? ""}</span>
            </div>

            <div className="mt-4 grid gap-3 text-sm text-navy-700">
              <p className="text-xs uppercase tracking-[0.3em] text-navy-600">Contributions</p>
              {contributions.length === 0 ? (
                <p className="rounded-2xl border border-navy-800/15 bg-cream-100 p-3 text-sm text-navy-600">
                  No contribution shares allocated yet.
                </p>
              ) : (
                contributions.map((contribution) => (
                  <div
                    key={contribution.id}
                    className="rounded-2xl border border-navy-800/15 bg-cream-100 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-navy-900">
                          {contribution.payer_name || contribution.payer_email || "Guest"}
                        </p>
                        <p className="text-xs uppercase tracking-[0.3em] text-navy-600">
                          {contribution.status}
                        </p>
                      </div>
                      <div className="text-xs text-navy-700">
                        Due {formatCents(contribution.amount_due_cents)} · Paid{" "}
                        {formatCents(contribution.amount_paid_cents)}
                      </div>
                    </div>
                    {contribution.status !== "paid" && (
                      <button
                        className="mt-2 rounded-full border border-navy-800/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-navy-900"
                        onClick={() => startContributionCheckout(contribution.id)}
                      >
                        Pay This Share
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {contributionClientSecret && (
              <div className="mt-4 rounded-2xl border border-navy-800/15 bg-white p-4">
                <p className="mb-3 text-xs uppercase tracking-[0.3em] text-navy-700">
                  Contribution Checkout {selectedContributionId ? `(${selectedContributionId.slice(0, 8)})` : ""}
                </p>
                <Elements
                  stripe={stripePromise}
                  options={{ clientSecret: contributionClientSecret, appearance: { theme: "stripe" } }}
                >
                  <CheckoutForm clientSecret={contributionClientSecret} />
                </Elements>
              </div>
            )}

            <div className="mt-6 rounded-2xl border border-navy-800/15 bg-cream-100 p-4">
              <p className="text-xs uppercase tracking-[0.3em] text-navy-700">
                Captain Disbursement
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <select
                  className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-sm"
                  value={payoutBookingId}
                  onChange={(event) => setPayoutBookingId(event.target.value)}
                  disabled={!isCaptain}
                >
                  <option value="">Select booking</option>
                  {bookings.map((booking) => (
                    <option key={booking.id} value={booking.id}>
                      {booking.item_name}
                    </option>
                  ))}
                </select>
                <input
                  className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-sm"
                  placeholder="Vendor Stripe account (acct_...)"
                  value={payoutDestination}
                  onChange={(event) => setPayoutDestination(event.target.value)}
                  disabled={!isCaptain}
                />
                <input
                  className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-sm"
                  placeholder="Amount USD"
                  type="number"
                  min={0}
                  step="0.01"
                  value={payoutAmount}
                  onChange={(event) => setPayoutAmount(event.target.value)}
                  disabled={!isCaptain}
                />
                <input
                  className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-sm"
                  placeholder="Note"
                  value={payoutNote}
                  onChange={(event) => setPayoutNote(event.target.value)}
                  disabled={!isCaptain}
                />
              </div>
              <button
                className="mt-3 rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                onClick={disburseForBooking}
                disabled={!isCaptain}
              >
                Pay Vendor From Pot
              </button>

              {disbursements.length > 0 && (
                <div className="mt-4 grid gap-2 text-xs text-navy-700">
                  {disbursements.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between rounded-xl border border-navy-800/15 bg-white px-3 py-2"
                    >
                      <span>{item.status}</span>
                      <span>{formatCents(item.amount_cents, item.currency ?? "USD")}</span>
                      <span>{item.destination_account ?? "-"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Trip Dates
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs uppercase tracking-[0.3em] text-navy-600">
                  Start Date
                </label>
                <input
                  className="mt-2 w-full rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm"
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  disabled={trip?.status === "confirmed" || !isCaptain}
                />
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.3em] text-navy-600">
                  End Date
                </label>
                <input
                  className="mt-2 w-full rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm"
                  type="date"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  disabled={trip?.status === "confirmed" || !isCaptain}
                />
              </div>
            </div>
            <button
              className="mt-4 rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
              onClick={updateDates}
              disabled={trip?.status === "confirmed" || !isCaptain}
            >
              Save Dates
            </button>
          </div>

          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Trip Timeline
            </p>
            <div className="mt-4 grid gap-3 text-sm text-navy-700">
              {timeline.length === 0 && (
                <p className="text-sm text-navy-600">
                  Set trip dates to generate the initial timeline.
                </p>
              )}
              {timeline.map((item, index) => (
                <div key={item.id} className="rounded-2xl border border-navy-800/15 bg-cream-100 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-navy-900">{item.label}</p>
                      <p className="text-xs uppercase tracking-[0.3em] text-navy-600">
                        {item.type}
                      </p>
                    </div>
                    <div className="text-xs uppercase tracking-[0.3em] text-navy-600">
                      {item.date} · {item.time}
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <input
                      className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-xs"
                      value={item.label}
                      onChange={(event) => {
                        const updated = [...timeline];
                        updated[index] = { ...item, label: event.target.value };
                        setTimeline(updated);
                      }}
                      disabled={trip?.status === "confirmed" || !isCaptain}
                    />
                    <input
                      className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-xs"
                      value={item.date}
                      onChange={(event) => {
                        const updated = [...timeline];
                        updated[index] = { ...item, date: event.target.value };
                        setTimeline(updated);
                      }}
                      disabled={trip?.status === "confirmed" || !isCaptain}
                    />
                    <input
                      className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-xs"
                      value={item.time}
                      onChange={(event) => {
                        const updated = [...timeline];
                        updated[index] = { ...item, time: event.target.value };
                        setTimeline(updated);
                      }}
                      disabled={trip?.status === "confirmed" || !isCaptain}
                    />
                    <input
                      className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-xs"
                      value={item.location}
                      onChange={(event) => {
                        const updated = [...timeline];
                        updated[index] = { ...item, location: event.target.value };
                        setTimeline(updated);
                      }}
                      disabled={trip?.status === "confirmed" || !isCaptain}
                    />
                    <select
                      className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-xs"
                      value={item.type}
                      onChange={(event) => {
                        const updated = [...timeline];
                        updated[index] = {
                          ...item,
                          type: event.target.value as "golf" | "lodging" | "event",
                        };
                        setTimeline(updated);
                      }}
                      disabled={trip?.status === "confirmed" || !isCaptain}
                    >
                      <option value="golf">Golf</option>
                      <option value="lodging">Lodging</option>
                      <option value="event">Event</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3 text-xs text-navy-600">
              <button
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                onClick={saveTimeline}
                disabled={trip?.status === "confirmed" || !isCaptain}
              >
                Save Timeline
              </button>
              <button
                className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
                onClick={addTimelineItem}
                disabled={trip?.status === "confirmed" || !isCaptain}
              >
                Add Item
              </button>
              {timelineStatus}
            </div>
            {trip?.status === "confirmed" && (
              <p className="mt-2 text-xs text-navy-600">
                Timeline edits are locked after confirmation.
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Booking Hub
            </p>
            <p className="mt-2 text-sm text-navy-600">
              Keep golf, lodging, and event reservations organized in one place.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-4 text-sm text-navy-700">
              <div className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.3em] text-navy-600">Total</p>
                <p className="display-text text-3xl text-navy-900">{bookingSummary.total}</p>
              </div>
              <div className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.3em] text-navy-600">Booked</p>
                <p className="display-text text-3xl text-navy-900">{bookingSummary.booked}</p>
              </div>
              <div className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.3em] text-navy-600">In Flight</p>
                <p className="display-text text-3xl text-navy-900">{bookingSummary.inFlight}</p>
              </div>
              <div className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.3em] text-navy-600">Issues</p>
                <p className="display-text text-3xl text-red-600">{bookingSummary.issues}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                onClick={generateBookingsFromPackage}
                disabled={!isCaptain}
              >
                Generate From Package
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <select
                className="rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm text-navy-900"
                value={bookingCategory}
                onChange={(event) => setBookingCategory(event.target.value as TripBooking["category"])}
                disabled={!isCaptain}
              >
                <option value="golf">Golf</option>
                <option value="lodging">Lodging</option>
                <option value="event">Event</option>
                <option value="transport">Transport</option>
                <option value="other">Other</option>
              </select>
              <input
                className="rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm text-navy-900"
                placeholder="Vendor (GolfNow, VRBO, etc.)"
                value={bookingVendor}
                onChange={(event) => setBookingVendor(event.target.value)}
                disabled={!isCaptain}
              />
              <input
                className="rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm text-navy-900"
                placeholder="Item name"
                value={bookingItemName}
                onChange={(event) => setBookingItemName(event.target.value)}
                disabled={!isCaptain}
              />
              <input
                className="rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm text-navy-900"
                placeholder="Booking URL"
                value={bookingUrl}
                onChange={(event) => setBookingUrl(event.target.value)}
                disabled={!isCaptain}
              />
              <input
                className="rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm text-navy-900 sm:col-span-2"
                placeholder="Amount in USD (optional)"
                type="number"
                min={0}
                step="0.01"
                value={bookingAmount}
                onChange={(event) => setBookingAmount(event.target.value)}
                disabled={!isCaptain}
              />
            </div>

            <div className="mt-3 flex items-center gap-3 text-xs text-navy-600">
              <button
                className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
                onClick={createBooking}
                disabled={!isCaptain}
              >
                Add Booking Item
              </button>
              {bookingStatusMessage}
            </div>

            <div className="mt-4 grid gap-3 text-sm text-navy-700">
              {bookings.length === 0 ? (
                <p className="rounded-2xl border border-navy-800/15 bg-cream-100 p-3 text-sm text-navy-600">
                  No booking items yet.
                </p>
              ) : (
                bookings.map((booking) => (
                  <article
                    key={booking.id}
                    className="rounded-2xl border border-navy-800/15 bg-cream-100 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-navy-900">{booking.item_name}</p>
                        <p className="text-xs uppercase tracking-[0.3em] text-navy-600">
                          {booking.category} · {booking.vendor}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-xs"
                          value={booking.booking_status}
                          onChange={(event) =>
                            updateBooking(booking.id, {
                              bookingStatus: event.target.value as BookingStatus,
                            })
                          }
                          disabled={!isCaptain}
                        >
                          <option value="planned">Planned</option>
                          <option value="hold">Hold</option>
                          <option value="pending_payment">Pending Payment</option>
                          <option value="booked">Booked</option>
                          <option value="failed">Failed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                        <button
                          className="rounded-full border border-navy-800/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-navy-900"
                          onClick={() => removeBooking(booking.id)}
                          disabled={!isCaptain}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <input
                        className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-xs"
                        placeholder="Confirmation number"
                        value={bookingRefDrafts[booking.id] ?? ""}
                        onChange={(event) =>
                          setBookingRefDrafts((prev) => ({
                            ...prev,
                            [booking.id]: event.target.value,
                          }))
                        }
                        disabled={!isCaptain}
                      />
                      <input
                        className="rounded-xl border border-navy-800/15 bg-white px-3 py-2 text-xs"
                        placeholder="Booking URL"
                        value={bookingUrlDrafts[booking.id] ?? ""}
                        onChange={(event) =>
                          setBookingUrlDrafts((prev) => ({
                            ...prev,
                            [booking.id]: event.target.value,
                          }))
                        }
                        disabled={!isCaptain}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-navy-600">
                      <button
                        className="rounded-full border border-navy-800/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-navy-900"
                        onClick={() =>
                          updateBooking(booking.id, {
                            externalBookingRef: bookingRefDrafts[booking.id] ?? "",
                            bookingUrl: bookingUrlDrafts[booking.id] ?? "",
                            note: "Captain updated confirmation details",
                          })
                        }
                        disabled={!isCaptain}
                      >
                        Save Confirmation
                      </button>
                      <span>Amount: {formatCents(booking.amount_cents, booking.currency ?? "USD")}</span>
                      {booking.external_booking_ref ? (
                        <span>Confirmation: {booking.external_booking_ref}</span>
                      ) : (
                        <span>No confirmation yet</span>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Tee Time Preference Summary
            </p>
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm text-navy-700">
              {[
                ["early", "Early AM"],
                ["mid", "Mid Day"],
                ["late", "Twilight"],
              ].map(([key, label]) => (
                <div
                  key={key}
                  className="rounded-2xl border border-navy-800/15 bg-cream-100 px-4 py-3"
                >
                  <p className="text-xs uppercase tracking-[0.3em] text-navy-600">
                    {label}
                  </p>
                  <p className="display-text text-3xl text-navy-900">
                    {teeTimeSummary[key] ?? 0}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Tee Time Assignments (Captain)
            </p>
            {teeTimeConflicts.length > 0 && (
              <div className="mt-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-600">
                <p className="text-xs uppercase tracking-[0.3em] text-red-600">
                  Conflicts Detected
                </p>
                <div className="mt-2 grid gap-1">
                  {teeTimeConflicts.map(([slot, list]) => (
                    <div key={slot}>
                      {slot}: {list.map((invite) => invite.guest_name ?? invite.email).join(", ")}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 grid gap-3 text-sm text-navy-700">
              {invites.map((invite) => (
                <div key={invite.id} className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-navy-900">
                      {invite.guest_name ?? invite.email}
                    </p>
                    <p className="text-xs uppercase tracking-[0.3em] text-navy-600">
                      Pref: {invite.tee_time_pref ?? ""}
                    </p>
                  </div>
                  <input
                    className={`w-32 rounded-xl border px-3 py-2 text-xs ${
                      teeTimeConflicts.some(
                        ([slot]) =>
                          slot ===
                          (teeTimeAssignments[invite.id] ?? invite.tee_time_slot ?? "").trim()
                      )
                        ? "border-red-500/60 bg-red-500/10"
                        : "border-navy-800/15 bg-cream-100"
                    }`}
                    placeholder="7:30 AM"
                    value={teeTimeAssignments[invite.id] ?? ""}
                    onChange={(event) =>
                      setTeeTimeAssignments((prev) => ({
                        ...prev,
                        [invite.id]: event.target.value,
                      }))
                    }
                    disabled={trip?.tee_times_locked}
                    
                  />
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3 text-xs text-navy-600">
              <button
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                onClick={saveTeeTimes}
                disabled={trip?.tee_times_locked || !isCaptain}
              >
                Save Tee Times
              </button>
              <button
                className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
                onClick={async () => {
                  if (!isCaptain) return;
                  if (!tripId) return;
                  setAssignmentStatus("Locking tee times...");
                  const response = await authedFetch(`/api/trips/${tripId}/tee-times/lock`, {
                    method: "POST",
                  });
                  const data = await response.json();
                  if (!response.ok) {
                    setAssignmentStatus(data?.error ?? "Failed to lock tee times");
                    return;
                  }
                  setTrip(data.trip);
                  setAssignmentStatus("Tee times locked.");
                }}
                disabled={trip?.tee_times_locked}
                
              >
                {trip?.tee_times_locked ? "Locked" : "Lock Tee Times"}
              </button>
              {assignmentStatus}
            </div>
          </div>

          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Guest List (Captain)
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <input
                className="rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm"
                placeholder="Guest name"
                value={newGuestName}
                onChange={(event) => setNewGuestName(event.target.value)}
              />
              <input
                className="rounded-xl border border-navy-800/15 bg-cream-100 px-3 py-2 text-sm"
                placeholder="guest@email.com"
                value={newGuestEmail}
                onChange={(event) => setNewGuestEmail(event.target.value)}
              />
            </div>
            <div className="mt-3 flex items-center gap-3 text-xs text-navy-600">
              <button
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                onClick={addGuest}
                disabled={!isCaptain}
              >
                Add Guest
              </button>
              {guestStatus}
            </div>
            <div className="mt-4 grid gap-2 text-xs text-navy-700">
              {invites.map((invite) => (
                <div key={invite.id} className="flex items-center justify-between">
                  <div>
                    <span>{invite.email}</span>
                    {invite.guest_name && (
                      <span className="ml-2 text-navy-600">({invite.guest_name})</span>
                    )}
                  </div>
                  <button
                    className="rounded-full border border-navy-800/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-navy-900"
                    onClick={() => removeGuest(invite.id)}
                    disabled={!isCaptain}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Invite the Squad
            </p>
            <p className="mt-2 text-sm text-navy-600">
              Enter emails separated by commas or new lines. We will generate invite links
              and send emails via SendGrid.
            </p>
            <textarea
              className="mt-4 h-24 w-full rounded-2xl border border-navy-800/15 bg-cream-100 p-3 text-sm text-navy-900"
              value={inviteEmails}
              onChange={(event) => setInviteEmails(event.target.value)}
              disabled={!isCaptain}
              placeholder="golf1@email.com, golf2@email.com"
            />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                onClick={sendInvites}
                disabled={!isCaptain}
              >
                Create Invites
              </button>
              {!isCaptain && (
                <span className="text-xs text-red-600">
                  Captain access required. Open Trip HQ using the `?captain=` link.
                </span>
              )}
              <span className="text-xs text-navy-600">
                {inviteLinks.length > 0
                  ? `Generated ${inviteLinks.length} links`
                  : "No invite links yet."}
              </span>
            </div>
            {inviteLinks.length > 0 && (
              <div className="mt-4 grid gap-2 text-xs text-navy-700">
                {inviteLinks.map((invite) => (
                  <div key={invite.link} className="flex items-center justify-between gap-3">
                    <span>{invite.email}</span>
                    <span className="truncate text-navy-900">{invite.link}</span>
                  </div>
                ))}
              </div>
            )}
            {invites.length > 0 && (
              <div className="mt-4 grid gap-2 text-xs text-navy-700">
                {invites.map((invite) => (
                  <div key={invite.id} className="flex items-center justify-between">
                    <div>
                      <span>{invite.email}</span>
                      {invite.guest_name && (
                        <span className="ml-2 text-navy-600">({invite.guest_name})</span>
                      )}
                    </div>
                    <span className="uppercase tracking-[0.3em] text-navy-600">
                      {invite.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-navy-800/15 bg-white/90 p-6 shadow-[0_20px_35px_rgba(10,16,32,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-navy-700">
              Package Comparison
            </p>
            {packages.length === 0 ? (
              <p className="mt-4 text-sm text-navy-700">
                No packages saved yet. Reserve one from the landing page.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 text-sm text-navy-700">
                {packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className={`rounded-2xl border p-4 ${
                      topPackage?.id === pkg.id
                        ? "border-gold-500/70 bg-gold-500/10"
                        : "border-navy-800/15 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-navy-900">{pkg.package_name}</p>
                        <p className="text-xs uppercase tracking-[0.3em] text-navy-600">
                          {formatCurrency(pkg.price_per_person)} per person
                        </p>
                      </div>
                      <div className="flex gap-3 text-xs uppercase tracking-[0.3em] text-navy-600">
                        <span>Yes: {voteCounts[pkg.id]?.yes ?? 0}</span>
                        <span>Maybe: {voteCounts[pkg.id]?.maybe ?? 0}</span>
                        <span>No: {voteCounts[pkg.id]?.no ?? 0}</span>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      {["yes", "maybe", "no"].map((vote) => (
                        <button
                          key={vote}
                          className="rounded-full border border-navy-800/20 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-navy-900"
                          onClick={() => submitVote(pkg.id, vote as "yes" | "maybe" | "no")}
                        >
                          Vote {vote}
                        </button>
                      ))}
                      <button
                        className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cream-100"
                        onClick={() => finalizePackage(pkg.id)}
                        disabled={!captainConfirmed || !isCaptain}
                      >
                        Finalize This Package
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

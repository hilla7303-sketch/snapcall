export type BookingCategory = "golf" | "lodging" | "event" | "transport" | "other";

export type BookingStatus =
  | "planned"
  | "hold"
  | "pending_payment"
  | "booked"
  | "failed"
  | "cancelled";

export type BookingDraft = {
  category: BookingCategory;
  vendor: string;
  item_name: string;
  booking_url?: string | null;
  booking_status?: BookingStatus;
  amount_cents?: number | null;
  currency?: string;
  metadata?: Record<string, unknown>;
};

type PackageLink = {
  vendor?: string;
  label?: string;
  url?: string;
};

type PackagePayload = {
  name?: string;
  destination?: string;
  house?: string;
  golf?: string;
  nightGame?: string;
  pricePerPerson?: number;
  golfers?: number;
  bookingLinks?: PackageLink[];
};

const normalizeVendor = (input?: string) => {
  const raw = (input ?? "").toLowerCase();
  if (!raw) return "Partner";
  if (raw.includes("golfnow")) return "GolfNow";
  if (raw.includes("vrbo")) return "VRBO";
  if (raw.includes("expedia")) return "Expedia";
  if (raw.includes("ticketmaster")) return "Ticketmaster";
  if (raw.includes("instacart")) return "Instacart";
  if (raw.includes("shipsticks")) return "ShipSticks";
  return input ?? "Partner";
};

const pickLink = (links: PackageLink[], keys: string[]) => {
  const lowerKeys = keys.map((k) => k.toLowerCase());
  return (
    links.find((link) => {
      const value = `${link.vendor ?? ""} ${link.label ?? ""}`.toLowerCase();
      return lowerKeys.some((key) => value.includes(key));
    }) ?? null
  );
};

export const draftBookingsFromPackage = (
  payload: unknown,
  packageName: string,
  packageId?: string
): BookingDraft[] => {
  const pkg = (payload ?? {}) as PackagePayload;
  const destination = pkg.destination ?? "Trip destination";
  const links = Array.isArray(pkg.bookingLinks) ? pkg.bookingLinks : [];

  const golfLink = pickLink(links, ["golf", "golfnow"]);
  const stayLink = pickLink(links, ["vrbo", "expedia", "lodging", "house", "stay"]);
  const eventLink = pickLink(links, ["ticket", "ticketmaster", "event", "night"]);

  const perPerson = Number(pkg.pricePerPerson ?? 0);
  const golfers = Number(pkg.golfers ?? 0);
  const total = perPerson > 0 && golfers > 0 ? Math.round(perPerson * golfers * 100) : null;

  const sharedMeta = {
    source: "package_autogen",
    packageName,
    packageId: packageId ?? null,
  };

  return [
    {
      category: "golf",
      vendor: normalizeVendor(golfLink?.vendor),
      item_name: pkg.golf ?? `${packageName} golf rounds`,
      booking_url: golfLink?.url ?? null,
      booking_status: "planned",
      metadata: { ...sharedMeta, destination },
    },
    {
      category: "lodging",
      vendor: normalizeVendor(stayLink?.vendor),
      item_name: pkg.house ?? `${packageName} lodging`,
      booking_url: stayLink?.url ?? null,
      booking_status: "planned",
      amount_cents: total,
      metadata: { ...sharedMeta, destination },
    },
    {
      category: "event",
      vendor: normalizeVendor(eventLink?.vendor),
      item_name: pkg.nightGame ?? `${packageName} night game`,
      booking_url: eventLink?.url ?? null,
      booking_status: "planned",
      metadata: { ...sharedMeta, destination },
    },
  ];
};

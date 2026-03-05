import { affiliateLinks } from "@/app/lib/affiliates";

export type PackageTier = {
  label: string;
  basePerPerson: number;
  perRound: number;
  highlight: string;
};

export type LodgingTier = {
  label: string;
  nightlyTotal: number;
  highlight: string;
};

export type NightTier = {
  label: string;
  perPerson: number;
  highlight: string;
};

export type GeneratedPackage = {
  id: string;
  name: string;
  pricePerPerson: number;
  nights: number;
  rounds: number;
  golfers: number;
  destination: string;
  season: string;
  house: string;
  golf: string;
  nightGame: string;
  rating: number;
  tier: string;
  baseComponents: {
    lodgingPerPerson: number;
    golfPerPerson: number;
    opsPerPerson: number;
  };
  addOns: {
    flightsPerPerson: number;
    rentalCarPerPerson: number;
    foodPerPerson: number;
    nightlifePerPerson: number;
  };
  selectedAddOns: string[];
  bookingLinks: { vendor: string; label: string; url: string }[];
};

const destinations = [
  "Pinehurst, NC",
  "Austin, TX",
  "Scottsdale, AZ",
  "Hilton Head, SC",
  "Denver, CO",
  "Charleston, SC",
  "Napa, CA",
  "Orlando, FL",
  "Kohler, WI",
  "Ocean City, MD",
];

const seasons = ["Winter", "Spring", "Summer", "Fall"];

const areaDestinations: Record<string, string[]> = {
  "Southeast US": ["Pinehurst, NC", "Hilton Head, SC", "Charleston, SC", "Orlando, FL"],
  "Southwest US": ["Scottsdale, AZ", "Napa, CA"],
  "Texas Hill Country": ["Austin, TX"],
  "Carolina Coast": ["Pinehurst, NC", "Hilton Head, SC", "Charleston, SC"],
  "Mountain West": ["Denver, CO", "Kohler, WI"],
};

const golfTiers: PackageTier[] = [
  { label: "Classic", basePerPerson: 190, perRound: 140, highlight: "2 public courses" },
  { label: "Premier", basePerPerson: 260, perRound: 185, highlight: "1 public + 1 resort" },
  { label: "Flagship", basePerPerson: 340, perRound: 230, highlight: "2 resort + 1 private" },
];

const lodgingTiers: LodgingTier[] = [
  { label: "Bungalow", nightlyTotal: 520, highlight: "4BR house" },
  { label: "Estate", nightlyTotal: 780, highlight: "5-6BR estate" },
  { label: "Resort", nightlyTotal: 1040, highlight: "Resort villa" },
];

const nightTiers: NightTier[] = [
  { label: "Local", perPerson: 60, highlight: "local night out" },
  { label: "Game", perPerson: 120, highlight: "tickets + transport" },
  { label: "Signature", perPerson: 170, highlight: "headline event" },
];

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const pickTierIndex = (budget: number) => {
  if (budget < 1000) return 0;
  if (budget < 1350) return 1;
  return 2;
};

const seeded = (seed: number) => {
  let value = seed % 2147483647;
  return () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
};

export const generatePackages = (input: {
  budget: number;
  golfers: number;
  nights: number;
  rounds?: number;
  area?: string;
  travelMonth?: string;
  includeFlights?: boolean;
  includeRentalCar?: boolean;
  includeFood?: boolean;
  includeNightlife?: boolean;
}) => {
  const { budget, nights } = input;
  const golfers = Math.max(1, input.golfers);
  const area = input.area ?? "";
  const travelMonth = input.travelMonth ?? "";
  const rounds = input.rounds ?? Math.min(4, Math.max(2, Math.round(nights - 1)));
  const tierIndex = pickTierIndex(budget);
  const areaBias = area.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const monthBias = travelMonth.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const rng = seeded(budget * 31 + golfers * 7 + nights * 11 + areaBias + monthBias);
  const eligibleDestinations = areaDestinations[area] ?? destinations;
  const monthToSeason: Record<string, string> = {
    December: "Winter",
    January: "Winter",
    February: "Winter",
    March: "Spring",
    April: "Spring",
    May: "Spring",
    June: "Summer",
    July: "Summer",
    August: "Summer",
    September: "Fall",
    October: "Fall",
    November: "Fall",
  };
  const selectedSeason = monthToSeason[travelMonth] ?? seasons[Math.floor(rng() * seasons.length)];
  const includeFlights = Boolean(input.includeFlights);
  const includeRentalCar = Boolean(input.includeRentalCar);
  const includeFood = Boolean(input.includeFood);
  const includeNightlife = Boolean(input.includeNightlife);

  const combos = Array.from({ length: 14 }).map((_, idx) => {
    const destination =
      eligibleDestinations[Math.floor(rng() * eligibleDestinations.length)] ??
      destinations[Math.floor(rng() * destinations.length)];
    const season = selectedSeason;
    const golfTier = golfTiers[Math.min(golfTiers.length - 1, tierIndex + (idx % 2))];
    const lodgingTier = lodgingTiers[Math.min(lodgingTiers.length - 1, tierIndex + ((idx + 1) % 2))];
    const nightTier = nightTiers[Math.min(nightTiers.length - 1, tierIndex + (idx % 3 === 2 ? 1 : 0))];

    const lodgingPerPerson = Math.round((lodgingTier.nightlyTotal * nights) / golfers);
    const golfPerPerson = Math.round(golfTier.basePerPerson + golfTier.perRound * rounds);
    const flightsPerPerson = Math.round(240 + rng() * 280);
    const rentalCarPerPerson = Math.round((55 + rng() * 35) * Math.max(1, nights - 1) / 2);
    const foodPerPerson = Math.round((28 + rng() * 14) * nights);
    const nightPerPerson = Math.round(nightTier.perPerson);
    const opsFee = 65;
    const addOnTotal =
      (includeFlights ? flightsPerPerson : 0) +
      (includeRentalCar ? rentalCarPerPerson : 0) +
      (includeFood ? foodPerPerson : 0) +
      (includeNightlife ? nightPerPerson : 0);
    const pricePerPerson = Math.round(lodgingPerPerson + golfPerPerson + opsFee + addOnTotal);
    const rating = Math.min(4.9, 4.2 + rng() * 0.8);
    const selectedAddOns = [
      includeFlights ? "Flights" : null,
      includeRentalCar ? "Rental Car" : null,
      includeFood ? "Food" : null,
      includeNightlife ? "Nightlife/Events" : null,
    ].filter(Boolean) as string[];

    const name = `${destination.split(",")[0]} ${golfTier.label}`;

    return {
      id: `${slugify(destination)}-${slugify(golfTier.label)}-${idx}`,
      name,
      pricePerPerson,
      nights,
      rounds,
      golfers,
      destination,
      season,
      house: `${lodgingTier.label} · ${lodgingTier.highlight}`,
      golf: `${rounds} rounds · ${golfTier.highlight}`,
      nightGame: includeNightlife
        ? `${nightTier.label} · ${nightTier.highlight}`
        : "Nightlife/Event add-on not included",
      rating: Number(rating.toFixed(1)),
      tier: golfTier.label,
      baseComponents: {
        lodgingPerPerson,
        golfPerPerson,
        opsPerPerson: opsFee,
      },
      addOns: {
        flightsPerPerson,
        rentalCarPerPerson,
        foodPerPerson,
        nightlifePerPerson: nightPerPerson,
      },
      selectedAddOns,
      bookingLinks: affiliateLinks({ destination, budget: pricePerPerson }),
    };
  });

  const scored = combos
    .map((pkg) => ({
      pkg,
      score: Math.abs(pkg.pricePerPerson - budget) - pkg.rating * 10,
    }))
    .sort((a, b) => a.score - b.score)
    .map(({ pkg }) => pkg)
    .slice(0, 10);

  return scored;
};

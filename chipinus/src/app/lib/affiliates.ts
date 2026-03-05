const buildUrl = (base: string, params: Record<string, string | undefined>) => {
  const url = new URL(base);
  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      url.searchParams.set(key, value);
    }
  });
  return url.toString();
};

export const affiliateLinks = (input: {
  destination?: string;
  budget?: number;
}) => {
  const destination = input.destination ?? "";
  const budget = input.budget ? String(input.budget) : undefined;

  return [
    {
      vendor: "GolfNow",
      label: "Find Tee Times",
      url: buildUrl("https://www.golfnow.com/tee-times/", {
        aid: process.env.NEXT_PUBLIC_GOLFNOW_AFFILIATE_ID,
        q: destination,
      }),
    },
    {
      vendor: "VRBO",
      label: "Book the House",
      url: buildUrl("https://www.vrbo.com/", {
        aff: process.env.NEXT_PUBLIC_VRBO_AFFILIATE_ID,
        destination,
      }),
    },
    {
      vendor: "Expedia",
      label: "Reserve Lodging",
      url: buildUrl("https://www.expedia.com/", {
        aff: process.env.NEXT_PUBLIC_EXPEDIA_AFFILIATE_ID,
        destination,
      }),
    },
    {
      vendor: "Ticketmaster",
      label: "Night Game Tickets",
      url: buildUrl("https://www.ticketmaster.com/", {
        irgwc: process.env.NEXT_PUBLIC_TICKETMASTER_AFFILIATE_ID,
        keyword: destination,
      }),
    },
    {
      vendor: "ShipSticks",
      label: "Ship Clubs",
      url: buildUrl("https://www.shipsticks.com/", {
        aff: process.env.NEXT_PUBLIC_SHIPSTICKS_AFFILIATE_ID,
      }),
    },
    {
      vendor: "Instacart",
      label: "Stock the House",
      url: buildUrl("https://www.instacart.com/", {
        aff: process.env.NEXT_PUBLIC_INSTACART_AFFILIATE_ID,
      }),
    },
  ];
};

const toDateString = (date: Date) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
};

const firstFriday = (year: number, monthIndex: number) => {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  const day = date.getUTCDay();
  const offset = (5 - day + 7) % 7; // Friday = 5
  date.setUTCDate(1 + offset);
  return date;
};

const monthIndexFromName = (month?: string | null) => {
  if (!month) return null;
  const lookup = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ];
  const index = lookup.indexOf(month.toLowerCase());
  return index === -1 ? null : index;
};

export const buildTripIcs = (params: {
  title: string;
  destination?: string | null;
  travelMonth?: string | null;
  nights: number;
  startDate?: string | null;
  endDate?: string | null;
  description?: string;
}) => {
  const now = new Date();

  let startDate: Date | null = null;
  let endDate: Date | null = null;

  if (params.startDate && params.endDate) {
    startDate = new Date(`${params.startDate}T00:00:00Z`);
    endDate = new Date(`${params.endDate}T00:00:00Z`);
  } else {
    const monthIndex = monthIndexFromName(params.travelMonth);
    const baseYear = now.getUTCFullYear();
    const year =
      monthIndex !== null && monthIndex < now.getUTCMonth()
        ? baseYear + 1
        : baseYear;

    startDate = monthIndex !== null ? firstFriday(year, monthIndex) : now;
    endDate = new Date(startDate);
    endDate.setUTCDate(endDate.getUTCDate() + Math.max(1, params.nights));
  }

  const dtStart = toDateString(startDate);
  const dtEnd = toDateString(endDate);
  const stamp = toDateString(now) + "T000000Z";

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ChipIn.us//Trip//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:chipin-${dtStart}-${Math.random().toString(36).slice(2)}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${params.title}`,
    params.destination ? `LOCATION:${params.destination}` : "",
    params.description ? `DESCRIPTION:${params.description}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);

  return lines.join("\r\n");
};

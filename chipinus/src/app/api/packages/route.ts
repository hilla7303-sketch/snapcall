import { NextResponse } from "next/server";
import { generatePackages } from "@/app/lib/pricing";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const budget = Number(searchParams.get("budget") ?? "1200");
  const golfers = Number(searchParams.get("golfers") ?? "10");
  const nights = Number(searchParams.get("nights") ?? "3");
  const area = searchParams.get("area") ?? "";
  const travelMonth = searchParams.get("travelMonth") ?? "";
  const includeFlights = searchParams.get("includeFlights") === "true";
  const includeRentalCar = searchParams.get("includeRentalCar") === "true";
  const includeFood = searchParams.get("includeFood") === "true";
  const includeNightlife = searchParams.get("includeNightlife") === "true";

  const packages = generatePackages({
    budget,
    golfers,
    nights,
    area,
    travelMonth,
    includeFlights,
    includeRentalCar,
    includeFood,
    includeNightlife,
  });

  return NextResponse.json({
    budget,
    golfers,
    nights,
    area,
    travelMonth,
    includeFlights,
    includeRentalCar,
    includeFood,
    includeNightlife,
    packages,
    asOf: new Date().toISOString(),
  });
}

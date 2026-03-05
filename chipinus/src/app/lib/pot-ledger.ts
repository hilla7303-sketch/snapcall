import { supabaseAdmin } from "@/app/lib/supabase-admin";

export type PotSummary = {
  totalInCents: number;
  totalOutCents: number;
  balanceCents: number;
  contributionDueCents: number;
  contributionPaidCents: number;
  outstandingCents: number;
};

export async function computePotSummary(tripId: string): Promise<PotSummary> {
  const { data: ledger } = await supabaseAdmin
    .from("trip_ledger_entries")
    .select("amount_cents,direction")
    .eq("trip_id", tripId);

  const { data: contributions } = await supabaseAdmin
    .from("trip_contributions")
    .select("amount_due_cents,amount_paid_cents")
    .eq("trip_id", tripId);

  const totalInCents = (ledger ?? [])
    .filter((row) => row.direction === "in")
    .reduce((sum, row) => sum + Number(row.amount_cents ?? 0), 0);

  const totalOutCents = (ledger ?? [])
    .filter((row) => row.direction === "out")
    .reduce((sum, row) => sum + Number(row.amount_cents ?? 0), 0);

  const contributionDueCents = (contributions ?? []).reduce(
    (sum, row) => sum + Number(row.amount_due_cents ?? 0),
    0
  );
  const contributionPaidCents = (contributions ?? []).reduce(
    (sum, row) => sum + Number(row.amount_paid_cents ?? 0),
    0
  );

  return {
    totalInCents,
    totalOutCents,
    balanceCents: totalInCents - totalOutCents,
    contributionDueCents,
    contributionPaidCents,
    outstandingCents: Math.max(0, contributionDueCents - contributionPaidCents),
  };
}

import { NextResponse } from "next/server";
import { loadDraftState, requireSupabaseAdminConfig } from "@/app/api/trips/[id]/draft/_lib/state";

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const configError = requireSupabaseAdminConfig();
  if (configError) return configError;

  const state = await loadDraftState(request, params.id, "guest");
  if (!state.ok) return state.response;

  return NextResponse.json(state.data);
}

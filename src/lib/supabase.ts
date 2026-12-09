import {authStorage} from "./session-storage";
import { activeClub } from "./club-context";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

export const supabaseConfigured = Boolean(supabaseUrl && supabaseKey);

// Scope is immutable until the next full-page reload. Explicit filters and payloads
// complement the server-side restrictive RLS policies, so missing headers fail closed.
const scopedTables = new Set(["players","controls","weight_records","objective_periods","hydration_tests","full_anthropometries","exchange_plans","long_term_anthropometry_goals","player_fine_adjustments","annual_report_notes","player_nutrition_notes","player_annual_targets","player_sum6_history","exchange_guide","club_admission_forms","club_admission_submissions"]);
async function clubFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  const table = url.pathname.split("/").pop() ?? "";
  if (!url.pathname.startsWith("/rest/v1/") || !scopedTables.has(table)) return fetch(input, init);
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set("x-client-info", `clubes:${activeClub.id}`);
  if (method !== "POST") url.searchParams.set("club_id", `eq.${activeClub.id}`);
  let body = init?.body;
  if (method === "POST" || method === "PATCH") {
    if (typeof body !== "string") throw new Error("No se pudo verificar el club del registro.");
    const payload = JSON.parse(body);
    const scoped = (row: Record<string, unknown>) => ({ ...row, club_id: activeClub.id });
    body = JSON.stringify(Array.isArray(payload) ? payload.map(scoped) : scoped(payload));
  }
  return fetch(url, { ...init, method, headers, body });
}

// La sesión se guarda en el navegador (persistSession) para mantenerla al reabrir la app.
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      global: { fetch: clubFetch, headers: { "X-Client-Info": `clubes:${activeClub.id}` } },
      auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

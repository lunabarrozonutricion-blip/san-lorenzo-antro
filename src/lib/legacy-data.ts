import { supabase } from "./supabase";
import { selectedClub, isLegacyClub } from "./club-context";
let values: Record<string, unknown> = {};
export function clearLegacyData() {
  values = {};
}
export async function loadLegacyData() {
  clearLegacyData();
  if (!selectedClub || !isLegacyClub) return;
  const { data, error } = await supabase!
    .from("club_private_legacy")
    .select("payload")
    .eq("club_id", selectedClub.id)
    .maybeSingle();
  if (error || !data) throw Error("No se pudieron cargar las referencias históricas privadas.");
  values = data.payload as Record<string, unknown>;
}
export function legacyData<T>(key: string, fallback: T): T {
  return isLegacyClub && selectedClub ? ((values[key] as T) ?? fallback) : fallback;
}

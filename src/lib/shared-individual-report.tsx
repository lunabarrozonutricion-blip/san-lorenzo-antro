import { createContext, useContext } from "react";
import type { Control, FullAnthropometry, HydrationTest, Player, WeightRecord } from "@/lib/types";
import { useControls, useFullAnthropometries, useHydrationTests, usePlayers, useWeightRecords } from "@/lib/hooks";

/**
 * Datos de solo lectura para el informe individual compartido (invitados).
 * Cuando hay un proveedor, el informe usa estos datos (traídos del servidor)
 * en lugar de la base local, y oculta toda edición.
 */
export type SharedNote = { id: number; player_id: number; category: "seguimiento" | "balance" | "proyeccion"; note_date: string; content: string; season: number };
export type SharedTarget = Record<string, unknown> & { player_id: number };
export type SharedIndividualData = {
  clubName?: string;
  clubCategory?: string;
  players: Player[];
  controls: Control[];
  weights: WeightRecord[];
  full: FullAnthropometry[];
  hydration: HydrationTest[];
  notes: SharedNote[];
  targets: SharedTarget[];
  history: {player_id: number; season: number; initial_sum6: number | null; final_sum6: number | null}[];
};
export const SharedIndividualContext = createContext<SharedIndividualData | null>(null);
export const useSharedIndividual = () => useContext(SharedIndividualContext);

export function useReportPlayers() {
  const shared = useSharedIndividual();
  const local = usePlayers();
  return shared ? shared.players : local;
}
export function useReportControls(playerId: number | null) {
  const shared = useSharedIndividual();
  const local = useControls(shared ? -1 : playerId);
  return shared ? shared.controls.filter(c => c.playerId === playerId) : local;
}
export function useReportWeights(playerId: number | null) {
  const shared = useSharedIndividual();
  const local = useWeightRecords(shared ? -1 : playerId);
  return shared ? shared.weights.filter(w => w.playerId === playerId) : local;
}
export function useReportFull(playerId: number | null) {
  const shared = useSharedIndividual();
  const local = useFullAnthropometries(shared ? -1 : playerId);
  return shared ? shared.full.filter(f => f.playerId === playerId) : local;
}
export function useReportHydration() {
  const shared = useSharedIndividual();
  const local = useHydrationTests();
  return shared ? shared.hydration : local;
}

type Row = Record<string, unknown>;
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
/** Convierte la respuesta del servidor al formato que usa el informe. */
export function mapSharedResponse(data: Row): SharedIndividualData {
  const arr = (v: unknown) => (Array.isArray(v) ? (v as Row[]) : []);
  return {
    clubName: typeof data.clubName === "string" ? data.clubName : undefined,
    clubCategory: typeof data.clubCategory === "string" ? data.clubCategory : undefined,
    players: arr(data["players"]).map(p => ({ id: Number(p["id"]), name: String(p["name"] ?? ""), position: (p["position"] as string | null) ?? null }) as unknown as Player)
      .sort((a, b) => a.name.localeCompare(b.name, "es")),
    controls: arr(data["controls"]).map(r => ({
      id: Number(r["id"]), playerId: Number(r["player_id"]), date: String(r["date"]), weight: null,
      triceps: num(r["triceps"]), subscapular: num(r["subscapular"]), supraespinal: num(r["supraespinal"]), abdominal: num(r["abdominal"]),
      thighSkinfold: num(r["thigh_skinfold"]), calfSkinfold: num(r["calf_skinfold"]),
      armPerimeter: null, thighPerimeter: null, calfPerimeter: null, notes: null, createdAt: "", updatedAt: "",
    }) as unknown as Control),
    weights: arr(data["weights"]).map(r => ({ id: Number(r["id"]), playerId: Number(r["player_id"]), date: String(r["date"]), weight: num(r["weight"]) }) as unknown as WeightRecord),
    full: arr(data["full"]).map(r => ({ id: Number(r["id"]), playerId: Number(r["player_id"]), date: String(r["date"]), measures: r["measures"] ?? {}, results: r["results"] ?? null }) as unknown as FullAnthropometry),
    hydration: arr(data["hydration"]).map(r => ({ id: Number(r["id"]), date: String(r["date"]), entries: arr(r["entries"]) }) as unknown as HydrationTest),
    notes: arr(data["notes"]) as unknown as SharedNote[],
    targets: arr(data["targets"]) as unknown as SharedTarget[],
    history: arr(data["history"]).map(r => ({player_id:Number(r["player_id"]),season:Number(r["season"]),initial_sum6:num(r["initial_sum6"]),final_sum6:num(r["final_sum6"])})),
  };
}

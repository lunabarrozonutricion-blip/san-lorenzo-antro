import { legacyData } from "@/lib/legacy-data";
import { isLegacyClub } from "./club-context";
import type { Player } from "./types";

/**
 * Referencias históricas "Mejor Sum6 2025".
 *
 * IMPORTANTE: estos datos provienen de un informe PDF que sólo informa
 * Peso y Sum6 por período. NO son controles completos (no tienen los 6
 * pliegues individuales ni una fecha exacta de día), por eso NO se
 * insertan en IndexedDB como controles normales. Son un archivo
 * estático de referencia para comparar contra el control actual.
 */
export interface HistoricalBest2025 {
  /** Apellido normalizado (minúsculas, sin tildes) para matching. */
  key: string;
  /** Nombre legible tal como figura en el informe. */
  label: string;
  /** Período del mejor registro 2025 (ej: "Noviembre 2do control 2025"). */
  period: string;
  weight: number;
  sum6: number;
}



/** Normaliza: minúsculas, sin tildes, sin espacios extra. */
export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Busca la referencia 2025 para una jugadora de la app.
 * Matching tolerante: la clave puede ser apellido solo ("gomez") o
 * apellido + nombre ("coronel sabina"); se considera match si todas las
 * palabras de la clave aparecen en el nombre normalizado de la jugadora.
 */
export function best2025ForPlayer(
  player: Player | null | undefined,
): HistoricalBest2025 | null {
  if (!isLegacyClub || !player?.name) return null;
  const name = normalizeName(player.name);
  const tokens = new Set(name.split(" "));

  for (const ref of legacyData<HistoricalBest2025[]>("HISTORICAL_BEST_2025", [])) {
    const refTokens = ref.key.split(" ");
    if (refTokens.every((t) => tokens.has(t))) return ref;
  }
  return null;
}

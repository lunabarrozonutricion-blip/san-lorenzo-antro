import { legacyData } from "@/lib/legacy-data";
import { db, nowISO } from "./db";
import type { HydrationTest, Player } from "./types";

type RawEntry = readonly [string, number | null, string?];

type RawTest = {
  date: string;
  round: number;
  rival: string;
  entries: readonly RawEntry[];
};

export function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}



export function resolvePlayerId(name: string, players: Player[]) {
  const normalized = normalizeName(name);

  const exactOriginal = players.find(
    (player) => normalizeName(player.name) === normalized,
  );

  if (exactOriginal?.id != null) return exactOriginal.id;

  const target = legacyData<Record<string, string>>("PLAYER_ALIASES", {})[normalized] ?? normalized;

  const exactAlias = players.find(
    (player) => normalizeName(player.name) === target,
  );

  if (exactAlias?.id != null) return exactAlias.id;

  const tokens = target.split(" ");

  if (tokens.length === 1) {
    const matches = players.filter((player) =>
      normalizeName(player.name).split(" ").includes(tokens[0]),
    );

    if (matches.length === 1 && matches[0].id != null) {
      return matches[0].id;
    }
  }

  return null;
}

export function hydrationStatus(value: number | null) {
  if (value == null) return null;
  return value <= 1020 ? "Bien hidratada" : "Deshidratada";
}


export async function ensureHydrationSeed() {
  const d = db();
  const players =
    await d.players.toArray();

  /*
   * Usamos una transacción para evitar que
   * dos cargas simultáneas creen dos copias
   * del mismo histórico.
   */
  await d.transaction(
    "rw",
    d.hydrationTests,
    async () => {
      for (
        const seed of
        legacyData<readonly RawTest[]>("HYDRATION_HISTORY", [])
      ) {
        const sameDate =
          await d.hydrationTests
            .where("date")
            .equals(seed.date)
            .toArray();

        /*
         * Buscamos solamente las copias
         * correspondientes al histórico
         * inicial que importamos del Excel.
         */
        const existingSeedTests =
          sameDate
            .filter(
              (test) =>
                test.round ===
                  seed.round &&
                test.rival ===
                  seed.rival &&
                test.context ===
                  "pre_entreno" &&
                test.dayType ===
                  "sin_especificar",
            )
            .sort(
              (a, b) =>
                (a.id ?? 0) -
                (b.id ?? 0),
            );

        /*
         * Si por el error anterior quedaron
         * dos o más copias, conservamos una
         * sola y eliminamos las repetidas.
         */
        if (
          existingSeedTests.length >
          1
        ) {
          const duplicateIds =
            existingSeedTests
              .slice(1)
              .map(
                (test) =>
                  test.id,
              )
              .filter(
                (
                  id,
                ): id is number =>
                  id != null,
              );

          if (
            duplicateIds.length >
            0
          ) {
            await d.hydrationTests.bulkDelete(
              duplicateIds,
            );
          }
        }

        /*
         * Si ya existe al menos una copia,
         * no volvemos a crearla.
         */
        if (
          existingSeedTests.length >
          0
        ) {
          continue;
        }

        const test: HydrationTest =
          {
            date: seed.date,
            round: seed.round,
            rival: seed.rival,
            dayType:
              "sin_especificar",
            context:
              "pre_entreno",
            customContext: null,

            entries:
              seed.entries.map(
                ([
                  playerName,
                  value,
                  observation,
                ]) => ({
                  playerId:
                    resolvePlayerId(
                      playerName,
                      players,
                    ),
                  playerName,
                  value,
                  observation:
                    observation ??
                    null,
                }),
              ),

            createdAt:
              nowISO(),
            updatedAt:
              nowISO(),
          };

        await d.hydrationTests.add(
          test,
        );
      }
    },
  );
}


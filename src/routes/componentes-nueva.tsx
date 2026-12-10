import {
  createFileRoute,
  useNavigate,
} from "@tanstack/react-router";
import {
  Calculator,
  Copy,
  Save,
} from "lucide-react";
import {
  useMemo,
  useState,
} from "react";
import { toast } from "sonner";

import { AppLayout } from "@/components/app-layout";
import { ClientOnly } from "@/components/client-only";
import { PlayerNav } from "@/components/player-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  fmt,
  fmtDate,
  parseNum,
  sum6,
  todayISO,
} from "@/lib/calc";

import {
  upsertFullAnthropometry,
} from "@/lib/db";

import {
  calculateFiveComponents,
  calculateMeasureStatistics,
  missingKerrMeasures,
} from "@/lib/kerr";

import {
  useControls,
  useFullAnthropometries,
  usePlayer,
} from "@/lib/hooks";

import {
  FULL_ANTHROPOMETRY_GROUP_LABELS,
  FULL_ANTHROPOMETRY_MEASURES,
} from "@/lib/types";

import type {
  AnthropometrySex,
  FullAnthropometry,
  FullAnthropometryGroup,
  FullAnthropometryMeasure,
  FullAnthropometryMeasureKey,
} from "@/lib/types";

export const Route = createFileRoute(
  "/componentes-nueva",
)({
  validateSearch: (
    s: Record<string, unknown>,
  ): { player?: number } => ({
    player:
      s.player != null &&
      s.player !== ""
        ? Number(s.player)
        : undefined,
  }),

  component: () => (
    <ClientOnly>
      <NuevaAntropometria />
    </ClientOnly>
  ),
});

/* ============================================================
   TIPOS DEL FORMULARIO
============================================================ */

type SeriesStrings = [
  string,
  string,
  string,
  string,
  string,
];

type FormMeasurements = Record<
  FullAnthropometryMeasureKey,
  SeriesStrings
>;

const GROUP_ORDER:
  FullAnthropometryGroup[] = [
    "basicos",
    "diametros",
    "perimetros",
    "pliegues",
  ];

/*
 * En estas medidas mostramos además
 * el botón "Copiar".
 *
 * El resto también muestra el valor
 * anterior, pero sin copiar.
 */
const COPY_PREVIOUS_KEYS =
  new Set<FullAnthropometryMeasureKey>([
    "biacromial",
    "thoraxTransverse",
    "thoraxAP",
    "biiliocristal",
    "humeral",
    "femoral",
    "head",
  ]);

/*
 * Los seis pliegues que usamos para
 * la referencia rápida de la última
 * medición disponible.
 */
const SKINFOLD_DISPLAY = [
  {
    key: "triceps",
    label: "Tríceps",
  },
  {
    key: "subscapular",
    label: "Subescapular",
  },
  {
    key: "supraespinal",
    label: "Supraespinal",
  },
  {
    key: "abdominal",
    label: "Abdominal",
  },
  {
    key: "thighSkinfold",
    label: "Muslo",
  },
  {
    key: "calfSkinfold",
    label: "Pierna",
  },
] as const;

/* ============================================================
   HELPERS
============================================================ */

function createEmptyMeasurements():
  FormMeasurements {
  return Object.fromEntries(
    FULL_ANTHROPOMETRY_MEASURES.map(
      (definition) => [
        definition.key,
        ["", "", "", "", ""],
      ],
    ),
  ) as FormMeasurements;
}

function toMeasure(
  values: SeriesStrings,
): FullAnthropometryMeasure {
  const series = values.map(
    (value) => parseNum(value),
  ) as [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ];

  return calculateMeasureStatistics(
    series,
  );
}

function buildMeasures(
  form: FormMeasurements,
): FullAnthropometry["measures"] {
  const result:
    FullAnthropometry["measures"] =
      {};

  for (
    const definition of
    FULL_ANTHROPOMETRY_MEASURES
  ) {
    result[definition.key] =
      toMeasure(
        form[definition.key],
      );
  }

  return result;
}

function decimalAgeAtDate(
  birthDate:
    | string
    | null
    | undefined,
  evaluationDate: string,
): number | null {
  if (
    !birthDate ||
    !evaluationDate
  ) {
    return null;
  }

  const birthParts =
    birthDate
      .split("-")
      .map(Number);

  const evaluationParts =
    evaluationDate
      .split("-")
      .map(Number);

  if (
    birthParts.length !== 3 ||
    evaluationParts.length !== 3
  ) {
    return null;
  }

  const [
    birthYear,
    birthMonth,
    birthDay,
  ] = birthParts;

  const [
    evaluationYear,
    evaluationMonth,
    evaluationDay,
  ] = evaluationParts;

  if (
    !birthYear ||
    !birthMonth ||
    !birthDay ||
    !evaluationYear ||
    !evaluationMonth ||
    !evaluationDay
  ) {
    return null;
  }

  const birth =
    Date.UTC(
      birthYear,
      birthMonth - 1,
      birthDay,
    );

  const evaluation =
    Date.UTC(
      evaluationYear,
      evaluationMonth - 1,
      evaluationDay,
    );

  if (
    evaluation < birth
  ) {
    return null;
  }

  const millisecondsPerDay =
    1000 * 60 * 60 * 24;

  const days =
    (evaluation - birth) /
    millisecondsPerDay;

  const years =
    days / 365.2425;

  return (
    Math.round(
      years * 1000,
    ) / 1000
  );
}

function optionalInteger(
  value: string,
): number | null {
  const parsed =
    Number.parseInt(
      value,
      10,
    );

  return Number.isFinite(parsed)
    ? parsed
    : null;
}

/*
 * Antropogims muestra:
 *
 * - kg con mayor precisión
 * - porcentaje con 2 decimales
 */
function massText(
  kg: number | null,
  percent: number | null,
) {
  if (kg == null) {
    return "—";
  }

  return `${fmt(
    kg,
    3,
  )} kg${
    percent != null
      ? ` · ${fmt(
          percent,
          2,
        )}%`
      : ""
  }`;
}

/* ============================================================
   PANTALLA
============================================================ */

function NuevaAntropometria() {
  const navigate =
    useNavigate();

  const search =
    Route.useSearch();

  const playerId =
    search.player ?? null;

  const player =
    usePlayer(playerId);

  const [
    measurements,
    setMeasurements,
  ] =
    useState<FormMeasurements>(
      () =>
        createEmptyMeasurements(),
    );

  const [date, setDate] =
    useState(todayISO());

  /*
   * Traemos todas las antropometrías
   * completas previas del/de la deportista.
   *
   * No se completa ningún dato
   * automáticamente.
   */
  const fullAnthropometries =
    useFullAnthropometries(
      playerId,
    );

  /*
   * Busca la evaluación anterior más
   * reciente respecto de la fecha
   * que estamos cargando.
   */
  const previousAnthropometry =
    useMemo(
      () =>
        fullAnthropometries?.find(
          (row) =>
            row.date <= date,
        ),
      [
        fullAnthropometries,
        date,
      ],
    );

  /*
   * Controles habituales del/de la deportista.
   * Acá pueden existir controles de pliegues
   * más recientes que el último 5 componentes.
   */
  const controls =
    useControls(playerId);

  const [
    showLatestSkinfolds,
    setShowLatestSkinfolds,
  ] = useState(false);

  /*
   * Busca el control más reciente hasta
   * la fecha de la evaluación actual que
   * tenga al menos un pliegue cargado.
   *
   * Como useControls ya devuelve los
   * controles del más reciente al más
   * antiguo, find() nos da el último.
   */
  const latestSkinfoldControl =
    useMemo(
      () =>
        controls?.find(
          (row) =>
            row.date <= date &&
            SKINFOLD_DISPLAY.some(
              ({ key }) =>
                row[key] != null,
            ),
        ),
      [controls, date],
    );

  const latestSkinfoldSum6 =
    useMemo(
      () =>
        latestSkinfoldControl
          ? sum6(
              latestSkinfoldControl,
            )
          : null,
      [latestSkinfoldControl],
    );

  const [
    measurementNumber,
    setMeasurementNumber,
  ] = useState("");

  const [sport, setSport] =
    useState("Fútbol");

  const [
    physicalActivity,
    setPhysicalActivity,
  ] = useState("");

  const [
    activityType,
    setActivityType,
  ] =
    useState("Deportista");

  const [sex, setSex] =
    useState<AnthropometrySex>(
      "female",
    );

  const [
    boneReference,
    setBoneReference,
  ] = useState("");

  const [notes, setNotes] =
    useState("");

  const [saving, setSaving] =
    useState(false);

  const measures =
    useMemo(
      () =>
        buildMeasures(
          measurements,
        ),
      [measurements],
    );

  const age =
    decimalAgeAtDate(
      player?.birthDate,
      date,
    );

  const preview =
    useMemo(
      () =>
        calculateFiveComponents(
          {
            measures,
            sex,
            ageYears: age,
            boneReferenceKg:
              parseNum(
                boneReference,
              ),
          },
        ),
      [
        measures,
        sex,
        age,
        boneReference,
      ],
    );

  const missing =
    useMemo(
      () =>
        missingKerrMeasures({
          measures,
        }),
      [measures],
    );

  /*
   * Los kg finales siguen la lógica
   * completa de Antropogims:
   *
   * 1. Kerr
   * 2. reajuste al peso real
   * 3. reajuste por MOR, si existe
   */
  const finalMasses =
    preview
      .boneReferenceAdjustedMassesKg ??
    preview.weightAdjustedMassesKg;

  /*
   * Antropogims conserva en su
   * presentación los porcentajes
   * obtenidos después del primer
   * reajuste al peso real.
   *
   * No vuelve a calcular estos %
   * después del reajuste por MOR.
   */
  const finalPercentages =
    preview.weightAdjustedMassesPercent;

  function updateSeries(
    key:
      FullAnthropometryMeasureKey,
    index: number,
    value: string,
  ) {
    setMeasurements(
      (previous) => {
        const nextSeries = [
          ...previous[key],
        ] as SeriesStrings;

        nextSeries[index] =
          value;

        return {
          ...previous,
          [key]: nextSeries,
        };
      },
    );
  }

  /*
   * Copia el valor anterior solamente
   * a la primera toma.
   *
   * Este botón aparece únicamente para
   * diámetros y perímetro de cabeza.
   */
  function copyPreviousValue(
    key:
      FullAnthropometryMeasureKey,
  ) {
    const previousValue =
      previousAnthropometry
        ?.measures[key]
        ?.median;

    if (
      previousValue == null
    ) {
      return;
    }

    updateSeries(
      key,
      0,
      String(previousValue),
    );
  }

  async function save() {
    if (
      playerId == null ||
      !player
    ) {
      return;
    }

    if (!date) {
      toast.error(
        "Ingresá la fecha de la evaluación.",
      );

      return;
    }

    if (
      missing.length > 0
    ) {
      const labels =
        missing
          .slice(0, 4)
          .map(
            (key) =>
              FULL_ANTHROPOMETRY_MEASURES.find(
                (definition) =>
                  definition.key ===
                  key,
              )?.label ??
              key,
          )
          .join(", ");

      toast.error(
        `Faltan ${missing.length} mediciones necesarias para Kerr. ${labels}${
          missing.length > 4
            ? "…"
            : ""
        }`,
      );

      return;
    }

    setSaving(true);

    try {
      const now =
        new Date().toISOString();

      const anthropometry:
        FullAnthropometry = {
        playerId,

        date,

        measurementNumber:
          optionalInteger(
            measurementNumber,
          ),

        sport:
          sport.trim() ||
          null,

        physicalActivity:
          physicalActivity.trim() ||
          null,

        activityType:
          activityType.trim() ||
          null,

        sex,

        birthDate:
          player.birthDate ??
          null,

        ageYears: age,

        measures,

        boneReferenceKg:
          parseNum(
            boneReference,
          ),

        results: null,

        linkedControlId:
          null,

        source: "manual",

        sourceFileName:
          null,

        sourceSheetName:
          null,

        sourcePlayerName:
          player.name,

        notes:
          notes.trim() ||
          null,

        createdAt: now,
        updatedAt: now,
      };

      await upsertFullAnthropometry(
        anthropometry,
      );

      toast.success(
        "Antropometría completa guardada",
      );

      await navigate({
        to: "/componentes",
        search: {
          player:
            playerId,
        },
      });
    } catch (error) {
      console.error(error);

      toast.error(
        "No se pudo guardar la evaluación.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (!playerId) {
    return (
      <AppLayout title="Nueva evaluación">
        <p className="text-sm text-muted-foreground">
          No se seleccionó una
          deportista.
        </p>
      </AppLayout>
    );
  }

  if (!player) {
    return (
      <AppLayout title="Nueva evaluación">
        <p className="text-sm text-muted-foreground">
          Cargando deportista…
        </p>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title={`Nueva evaluación · ${player.name}`}
      subtitle="Antropometría completa · 5 componentes"
    >
      <PlayerNav
        playerId={playerId}
        playerName={
          player.name
        }
        current="componentes"
      />

      {/* ====================================================
          DATOS GENERALES
      ===================================================== */}

      <section className="rounded-lg border border-border bg-card p-4 shadow-panel">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Datos de la evaluación
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="font-medium">
              Fecha
            </span>

            <Input
              type="date"
              value={date}
              onChange={(
                event,
              ) =>
                setDate(
                  event.target
                    .value,
                )
              }
              className="mt-1"
            />
          </label>

          <label className="text-sm">
            <span className="font-medium">
              N.º de medición
            </span>

            <Input
              type="number"
              min="1"
              value={
                measurementNumber
              }
              onChange={(
                event,
              ) =>
                setMeasurementNumber(
                  event.target
                    .value,
                )
              }
              placeholder="Opcional"
              className="mt-1"
            />
          </label>

          <label className="text-sm">
            <span className="font-medium">
              Sexo
            </span>

            <select
              value={sex}
              onChange={(
                event,
              ) =>
                setSex(
                  event.target
                    .value as AnthropometrySex,
                )
              }
              className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="female">
                Femenino
              </option>

              <option value="male">
                Masculino
              </option>

              <option value="unspecified">
                Sin especificar
              </option>
            </select>
          </label>

          <div className="text-sm">
            <span className="font-medium">
              Edad decimal
            </span>

            <div className="mt-1 flex h-10 items-center rounded-md border border-input bg-muted/40 px-3 font-medium">
              {age != null
                ? `${fmt(
                    age,
                    1,
                  )} años`
                : "—"}
            </div>

            <p className="mt-1 text-xs text-muted-foreground">
              {player.birthDate
                ? `Nacimiento: ${fmtDate(
                    player.birthDate,
                  )}`
                : "El/la deportista no tiene fecha de nacimiento cargada."}
            </p>
          </div>

          <label className="text-sm">
            <span className="font-medium">
              Deporte
            </span>

            <Input
              value={sport}
              onChange={(
                event,
              ) =>
                setSport(
                  event.target
                    .value,
                )
              }
              className="mt-1"
            />
          </label>

          <label className="text-sm">
            <span className="font-medium">
              Actividad física
            </span>

            <Input
              value={
                physicalActivity
              }
              onChange={(
                event,
              ) =>
                setPhysicalActivity(
                  event.target
                    .value,
                )
              }
              placeholder="Opcional"
              className="mt-1"
            />
          </label>

          <label className="text-sm">
            <span className="font-medium">
              Tipo de actividad
            </span>

            <Input
              value={
                activityType
              }
              onChange={(
                event,
              ) =>
                setActivityType(
                  event.target
                    .value,
                )
              }
              className="mt-1"
            />
          </label>

          <label className="text-sm">
            <span className="font-medium">
              Masa ósea de referencia
            </span>

            <Input
              inputMode="decimal"
              value={
                boneReference
              }
              onChange={(
                event,
              ) =>
                setBoneReference(
                  event.target
                    .value,
                )
              }
              placeholder="kg · opcional"
              className="mt-1"
            />

            <p className="mt-1 text-xs text-muted-foreground">
              Anterior:{" "}
              {previousAnthropometry
                ?.boneReferenceKg !=
              null
                ? `${fmt(
                    previousAnthropometry
                      .boneReferenceKg,
                    3,
                  )} kg`
                : "—"}
            </p>
          </label>
        </div>
      </section>

      {/* ====================================================
          MEDICIONES
      ===================================================== */}

      {GROUP_ORDER.map(
        (group) => {
          const definitions =
            FULL_ANTHROPOMETRY_MEASURES.filter(
              (definition) =>
                definition.group ===
                group,
            );

          return (
            <section
              key={group}
              className="mt-4 overflow-hidden rounded-lg border border-border bg-card shadow-panel"
            >
              <div className="border-b border-border px-4 py-3">
                <p className="font-display text-lg font-semibold">
                  {
                    FULL_ANTHROPOMETRY_GROUP_LABELS[
                      group
                    ]
                  }
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  Podés cargar hasta
                  tres tomas. Con una
                  sola medición ya es
                  suficiente; si
                  repetís, la app usa
                  la mediana.
                </p>

                <p className="mt-1 text-xs font-medium text-muted-foreground">
                  {previousAnthropometry
                    ? `Valores anteriores: ${fmtDate(
                        previousAnthropometry
                          .date,
                      )}`
                    : "Todavía no hay una evaluación anterior para comparar."}
                </p>

                {group ===
                  "pliegues" && (
                  <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">
                          Última medición de pliegues
                        </p>

                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {latestSkinfoldControl
                            ? `Último control disponible: ${fmtDate(
                                latestSkinfoldControl.date,
                              )}`
                            : "Todavía no hay una medición de pliegues disponible."}
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          !latestSkinfoldControl
                        }
                        onClick={() =>
                          setShowLatestSkinfolds(
                            (value) =>
                              !value,
                          )
                        }
                      >
                        {showLatestSkinfolds
                          ? "Ocultar pliegues"
                          : "Ver últimos pliegues"}
                      </Button>
                    </div>

                    {showLatestSkinfolds &&
                      latestSkinfoldControl && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                          {SKINFOLD_DISPLAY.map(
                            ({
                              key,
                              label,
                            }) => {
                              const value =
                                latestSkinfoldControl[
                                  key
                                ];

                              return (
                                <div
                                  key={key}
                                  className="rounded-md border border-border bg-background px-3 py-2"
                                >
                                  <p className="text-[11px] font-medium text-muted-foreground">
                                    {label}
                                  </p>

                                  <p className="numeric mt-0.5 text-sm font-semibold">
                                    {value !=
                                    null
                                      ? `${fmt(
                                          value,
                                          1,
                                        )} mm`
                                      : "—"}
                                  </p>
                                </div>
                              );
                            },
                          )}

                          <div className="rounded-md border border-primary/20 bg-primary/10 px-3 py-2">
                            <p className="text-[11px] font-semibold text-primary">
                              Sum6
                            </p>

                            <p className="numeric mt-0.5 text-sm font-bold text-primary">
                              {latestSkinfoldSum6 !=
                              null
                                ? `${fmt(
                                    latestSkinfoldSum6,
                                    1,
                                  )} mm`
                                : "—"}
                            </p>
                          </div>
                        </div>
                      )}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] table-fixed text-sm">
                  <colgroup>
                    <col
                      style={{
                        width:
                          "34%",
                      }}
                    />

                    <col
                      style={{
                        width:
                          "14%",
                      }}
                    />

                    <col
                      style={{
                        width:
                          "14%",
                      }}
                    />

                    <col
                      style={{
                        width:
                          "14%",
                      }}
                    />

                    <col
                      style={{
                        width:
                          "24%",
                      }}
                    />
                  </colgroup>

                  <thead className="bg-muted/60">
                    <tr>
                      <th className="px-3 py-2 text-left">
                        Medición
                      </th>

                      <th className="px-2 py-2 text-center">
                        1
                      </th>

                      <th className="px-2 py-2 text-center">
                        2
                      </th>

                      <th className="px-2 py-2 text-center">
                        3
                      </th>

                      <th className="px-3 py-2 text-right">
                        Mediana
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {definitions.map(
                      (
                        definition,
                      ) => {
                        const measure =
                          toMeasure(
                            measurements[
                              definition
                                .key
                            ],
                          );

                        const previousValue =
                          previousAnthropometry
                            ?.measures[
                              definition
                                .key
                            ]
                            ?.median ??
                          null;

                        const canCopyPrevious =
                          COPY_PREVIOUS_KEYS.has(
                            definition.key,
                          ) &&
                          previousValue !=
                            null;

                        return (
                          <tr
                            key={
                              definition.key
                            }
                            className="border-t border-border"
                          >
                            <td className="px-3 py-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-medium">
                                    {
                                      definition.label
                                    }
                                  </div>

                                  <div className="text-xs text-muted-foreground">
                                    {
                                      definition.unit
                                    }
                                    {definition.usedInKerr
                                      ? " · Kerr"
                                      : ""}
                                  </div>
                                </div>

                                <div className="shrink-0 text-right">
                                  <div className="text-[11px] text-muted-foreground">
                                    Anterior
                                  </div>

                                  <div className="numeric whitespace-nowrap text-xs font-semibold">
                                    {previousValue !=
                                    null
                                      ? `${fmt(
                                          previousValue,
                                          2,
                                        )} ${definition.unit}`
                                      : "—"}
                                  </div>

                                  {canCopyPrevious && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="mt-1 h-7 px-2 text-xs"
                                      onClick={() =>
                                        copyPreviousValue(
                                          definition.key,
                                        )
                                      }
                                    >
                                      <Copy className="h-3.5 w-3.5" />
                                      Copiar
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </td>

                            {measurements[
                              definition
                                .key
                            ]
                              .slice(
                                0,
                                3,
                              )
                              .map(
                                (
                                  value,
                                  index,
                                ) => (
                                  <td
                                    key={
                                      index
                                    }
                                    className="px-1.5 py-2"
                                  >
                                    <Input
                                      inputMode="decimal"
                                      value={
                                        value
                                      }
                                      onChange={(
                                        event,
                                      ) =>
                                        updateSeries(
                                          definition.key,
                                          index,
                                          event
                                            .target
                                            .value,
                                        )
                                      }
                                      className="h-9 w-full text-center"
                                    />
                                  </td>
                                ),
                              )}

                            <td className="numeric whitespace-nowrap px-3 py-2 text-right font-semibold">
                              {measure.median !=
                              null
                                ? `${fmt(
                                    measure.median,
                                    2,
                                  )} ${
                                    definition.unit
                                  }`
                                : "—"}
                            </td>
                          </tr>
                        );
                      },
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          );
        },
      )}

      {/* ====================================================
          PREVISUALIZACIÓN KERR
      ===================================================== */}

      <section className="mt-4 rounded-lg border border-border bg-card p-4 shadow-panel">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-primary" />

          <div>
            <p className="font-display text-lg font-semibold">
              Vista previa
            </p>

            <p className="text-xs text-muted-foreground">
              Cálculos automáticos
              según las mediciones
              cargadas.
            </p>
          </div>
        </div>

        {missing.length >
          0 && (
          <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Faltan{" "}
            <strong>
              {missing.length}
            </strong>{" "}
            mediciones necesarias
            para completar Kerr.
            Podés seguir cargando
            los valores y la vista
            previa se irá
            actualizando.
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ResultCard
            label="Sum6"
            value={
              preview.sum6 !=
              null
                ? `${fmt(
                    preview.sum6,
                    1,
                  )} mm`
                : "—"
            }
          />

          <ResultCard
            label="Masa muscular"
            value={massText(
              finalMasses.muscle,
              finalPercentages.muscle,
            )}
          />

          <ResultCard
            label="Masa adiposa"
            value={massText(
              finalMasses.adipose,
              finalPercentages.adipose,
            )}
          />

          <ResultCard
            label="Masa ósea"
            value={massText(
              finalMasses.bone,
              finalPercentages.bone,
            )}
          />

          <ResultCard
            label="Masa residual"
            value={massText(
              finalMasses.residual,
              finalPercentages.residual,
            )}
          />

          <ResultCard
            label="Masa de piel"
            value={massText(
              finalMasses.skin,
              finalPercentages.skin,
            )}
          />

          {/*
           * El IMO de la presentación
           * de Antropogims se calcula
           * antes del reajuste por MOR.
           */}
          <ResultCard
            label="IMO"
            value={
              preview
                .muscleBoneIndexRaw !=
              null
                ? fmt(
                    preview
                      .muscleBoneIndexRaw,
                    2,
                  )
                : "—"
            }
          />

          <ResultCard
            label="Peso estructurado"
            value={
              preview
                .structuredWeightKg !=
              null
                ? `${fmt(
                    preview
                      .structuredWeightKg,
                    1,
                  )} kg`
                : "—"
            }
          />
        </div>
      </section>

      {/* ====================================================
          NOTAS Y GUARDADO
      ===================================================== */}

      <section className="mt-4 rounded-lg border border-border bg-card p-4 shadow-panel">
        <label className="text-sm">
          <span className="font-medium">
            Observaciones
          </span>

          <textarea
            value={notes}
            onChange={(
              event,
            ) =>
              setNotes(
                event.target
                  .value,
              )
            }
            rows={3}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Opcional"
          />
        </label>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-xs text-muted-foreground">
            Al guardar, esta
            antropometría también va
            a actualizar el
            seguimiento habitual de
            {` ${player.name}`} con
            peso, pliegues y
            perímetros compartidos.
          </p>

          <Button
            onClick={() =>
              void save()
            }
            disabled={
              saving ||
              missing.length >
                0
            }
          >
            <Save className="h-4 w-4" />

            {saving
              ? "Guardando…"
              : "Guardar evaluación"}
          </Button>
        </div>
      </section>
    </AppLayout>
  );
}

function ResultCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>

      <p className="mt-1 numeric text-lg font-bold">
        {value}
      </p>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/app-layout";
import { ClientOnly } from "@/components/client-only";
import { AdmissionDetails } from "@/components/admission-details";
import { activeClub } from "@/lib/club-context";
import { defaultQuestions, type Admission } from "@/lib/admission";
import { supabase } from "@/lib/supabase";
import { syncCloudToLocal } from "@/lib/cloud-sync";
import { toast } from "sonner";
export const Route = createFileRoute("/admision")({
  component: () => (
    <ClientOnly>
      <Admin />
    </ClientOnly>
  ),
});
const btn = "rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50";
function Admin() {
  const [form, setForm] = useState<{
    token: string;
    questions: string[];
    active: boolean;
    auto_create: boolean;
  } | null>(null);
  const [autoCreate, setAutoCreate] = useState(false);
  const [questions, setQuestions] = useState(defaultQuestions.join("\n"));
  const [items, setItems] = useState<Admission[]>([]);
  const [players, setPlayers] = useState<{ id: number; name: string }[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const load = async () => {
    if (!supabase) return;
    const [f, s, p] = await Promise.all([
      supabase
        .from("club_admission_forms")
        .select("token,questions,active,auto_create")
        .maybeSingle(),
      supabase
        .from("club_admission_submissions")
        .select("*")
        .order("submitted_at", { ascending: false }),
      supabase.from("players").select("id,name").order("name"),
    ]);
    if (f.error || s.error || p.error) {
      toast.error("No se pudieron cargar las admisiones");
      return;
    }
    setForm(f.data);
    setAutoCreate(f.data?.auto_create ?? false);
    setQuestions((f.data?.questions || defaultQuestions).join("\n"));
    setItems(s.data || []);
    setPlayers(p.data || []);
  };
  useEffect(() => {
    void load();
  }, []);
  async function save(active = true) {
    if (!supabase) return;
    setBusy(true);
    try {
      const qs = questions
        .split("\n")
        .map((q) => q.trim())
        .filter(Boolean);
      if (qs.length > 25 || qs.some((q) => q.length > 300))
        throw Error("Máximo 25 preguntas de 300 caracteres.");
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw Error("Iniciá sesión");
      const { error } = await supabase.from("club_admission_forms").upsert(
        {
          owner_id: user.id,
          club_id: activeClub.id,
          questions: qs,
          active,
          auto_create: autoCreate,
        },
        { onConflict: "owner_id,club_id" },
      );
      if (error) throw error;
      await load();
      toast.success("Formulario guardado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  }
  async function link(i: Admission) {
    if (!supabase) return;
    setBusy(true);
    try {
      const choice = selected[i.id];
      if (!choice) throw Error("Elegí una ficha o crear nueva");
      const { error } = await supabase.rpc("club_admission_link", {
        p_id: i.id,
        p_player: choice === "new" ? null : Number(choice),
      });
      if (error) throw error;
      await load();
      try {
        await syncCloudToLocal();
        toast.success("Ficha actualizada");
      } catch {
        toast.warning("Admisión guardada. Sincronizá desde Datos para actualizar la ficha.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo vincular");
    } finally {
      setBusy(false);
    }
  }
  const url = form ? "https://san-lorenzo-antro.lovable.app/admision-formulario?token=" + form.token : "";
  return (
    <AppLayout title="Admisión online" subtitle={activeClub.name}>
      <div className="space-y-5">
        <section className="rounded-xl border bg-card p-5 space-y-3">
          <h2 className="text-lg font-bold">Formulario para jugadoras</h2>
          <p className="text-sm text-muted-foreground">
            Cada club tiene su propio enlace. Editá las preguntas, una por línea.
          </p>
          <textarea
            className="w-full rounded-md border bg-background p-3"
            rows={10}
            value={questions}
            onChange={(e) => setQuestions(e.target.value)}
          />
          <label className="flex gap-2 items-start text-sm">
            <input
              type="checkbox"
              checked={autoCreate}
              onChange={(e) => setAutoCreate(e.target.checked)}
            />{" "}
            Crear fichas automáticamente cuando no haya coincidencias; las posibles duplicadas
            quedan pendientes de revisión.
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={busy} onClick={() => save(true)}>
              {form ? "Guardar preguntas y activar" : "Crear formulario"}
            </button>
            {form?.active && (
              <button
                className="rounded-md border px-4 py-2"
                disabled={busy}
                onClick={() => save(false)}
              >
                Desactivar
              </button>
            )}
          </div>
          {form?.active && (
            <>
              <input readOnly value={url} className="w-full rounded-md border p-2 text-sm" />
              <div className="flex flex-wrap gap-2">
                <button
                  className={btn}
                  onClick={() =>
                    navigator.clipboard
                      .writeText(url)
                      .then(() => toast.success("Enlace copiado"))
                      .catch(() => toast.error("Copiá el enlace manualmente"))
                  }
                >
                  Copiar enlace
                </button>
                <a
                  className="rounded-md border px-4 py-2"
                  href={
                    "https://wa.me/?text=" +
                    encodeURIComponent("Completá tu admisión nutricional: " + url)
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Compartir por WhatsApp
                </a>
                <a
                  className="rounded-md border px-4 py-2"
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ver formulario
                </a>
              </div>
            </>
          )}
        </section>
        <section className="rounded-xl border bg-card p-5 space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="font-bold">
              Admisiones recibidas ({items.filter((i) => !i.player_id).length} pendientes)
            </h2>
            <button
              className="rounded-md border px-3 py-2"
              onClick={async () => {
                await load();
                try {
                  await syncCloudToLocal();
                } catch {
                  toast.warning("No se pudo actualizar la copia local");
                }
              }}
            >
              Actualizar
            </button>
          </div>
          {!items.length && <p>No hay formularios recibidos.</p>}
          {items.map((i) => (
            <details key={i.id} className="rounded-md border p-3">
              <summary className="cursor-pointer font-medium">
                {i.personal.name} ·{" "}
                {i.player_id
                  ? i.reviewed_at
                    ? "Vinculada"
                    : "Nueva · vinculada automáticamente"
                  : "Nueva admisión"}
              </summary>
              <AdmissionDetails item={i} />
              {i.player_id && !i.reviewed_at && (
                <button
                  className={btn}
                  onClick={async () => {
                    const result = await supabase?.rpc("club_admission_review", { p_id: i.id });
                    if (result?.error) toast.error("No se pudo marcar como revisada");
                    else await load();
                  }}
                >
                  Marcar revisada
                </button>
              )}
              {!i.player_id && (
                <div className="mt-3 space-y-2">
                  <label className="block text-sm">
                    Elegí la ficha existente para evitar duplicados, o creá una nueva.
                  </label>
                  <select
                    className="w-full rounded-md border bg-background p-2"
                    value={selected[i.id] || ""}
                    onChange={(e) => setSelected({ ...selected, [i.id]: e.target.value })}
                  >
                    <option value="">Seleccionar…</option>
                    <option value="new">Crear nueva jugadora</option>
                    {players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className={btn}
                    disabled={busy || !selected[i.id]}
                    onClick={() => link(i)}
                  >
                    Guardar en ficha
                  </button>
                </div>
              )}
            </details>
          ))}
        </section>
      </div>
    </AppLayout>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@supabase/supabase-js";
import { fieldLabels } from "@/lib/admission";
export const Route = createFileRoute("/admision-formulario")({ component: PublicForm });
const input = "w-full rounded-md border bg-background p-3";
function PublicForm() {
  const [form, setForm] = useState<{ club: string; questions: string[] } | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  function client() {
    return createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  const token = () => new URLSearchParams(location.search).get("token");
  useEffect(() => {
    void (async () => {
      try {
        const { data, error } = await client().rpc("club_admission_public", { p_token: token() });
        if (error || !data) throw Error();
        setForm(data);
      } catch {
        setError("Este formulario no está disponible.");
      } finally {
        setReady(true);
      }
    })();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const values = new FormData(e.currentTarget);
    const personal = Object.fromEntries(
      Object.keys(fieldLabels).map((k) => [k, String(values.get(k) || "")]),
    );
    const answers = Object.fromEntries(
      (form?.questions || []).map((_, i) => [String(i), String(values.get("q" + i) || "")]),
    );
    try {
      const { error } = await client().rpc("club_admission_submit", {
        p_token: token(),
        p_personal: { ...personal, consent: "true" },
        p_answers: answers,
      });
      if (error) throw error;
      setDone(true);
    } catch {
      setError("No se pudo enviar. Revisá los datos e intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-2xl p-4 py-8">
      <header className="rounded-xl bg-[#18345f] p-6 text-white">
        <p className="text-sm">Área nutricional</p>
        <h1 className="text-2xl font-bold">Admisión online</h1>
        <p>{form?.club}</p>
      </header>
      {done ? (
        <div className="mt-6 rounded-xl border p-6">
          <h2 className="text-xl font-bold">¡Gracias por completar el formulario!</h2>
          <p>Tus respuestas fueron recibidas.</p>
        </div>
      ) : form ? (
        <form onSubmit={submit} className="mt-6 space-y-5">
          <h2 className="font-bold">Datos personales y deportivos</h2>
          {Object.entries(fieldLabels).map(([key, label]) => (
            <label key={key} className="block space-y-1">
              <span>{label}</span>
              <input
                className={input}
                name={key}
                type={
                  key === "birth_date"
                    ? "date"
                    : key === "email"
                      ? "email"
                      : key === "phone"
                        ? "tel"
                        : "text"
                }
                required={["name", "dni", "birth_date"].includes(key)}
                pattern={key === "dni" ? "[0-9]{7,9}" : undefined}
                maxLength={150}
              />
            </label>
          ))}
          <h2 className="font-bold">Cuestionario nutricional</h2>
          {form.questions.map((q, i) => (
            <label key={i} className="block space-y-1">
              <span>{q}</span>
              <textarea className={input} name={"q" + i} rows={3} maxLength={1500} />
            </label>
          ))}
          <label className="flex gap-2 text-sm">
            <input type="checkbox" required /> Autorizo al equipo de nutrición del club a utilizar
            estos datos para mi atención nutricional. Las respuestas de salud son opcionales.
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="w-full rounded-md bg-[#18345f] p-3 text-white">
            {busy ? "Enviando…" : "Enviar formulario"}
          </button>
        </form>
      ) : (
        <p className="mt-5">{ready ? error : "Cargando…"}</p>
      )}
    </main>
  );
}

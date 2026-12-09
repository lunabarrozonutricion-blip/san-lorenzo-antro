import { useEffect, useState } from "react";
import { ShieldCheck, ArrowLeft, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useProfessional } from "@/lib/professional-access";
type Member = {
  user_id: string;
  full_name: string;
  license: string;
  email: string;
  email_confirmed: boolean;
  status: string;
  expires_at: string | null;
  paid_at: string | null;
  created_at: string;
  club_count: number;
};
const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  active: "Activa",
  expired: "Vencida",
  suspended: "Suspendida",
  rejected: "Rechazada",
};
const defaultDate = () => {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return date.toISOString().slice(0, 10);
};
export function PlatformAdmin({ onBack }: { onBack: () => void }) {
  const access = useProfessional();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [paid, setPaid] = useState<Record<string, boolean>>({});
  const load = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("platform_professionals");
    if (error) {
      setError("No se pudieron consultar las solicitudes.");
      return;
    }
    setMembers(data || []);
    setError("");
  };
  useEffect(() => {
    if (access?.is_superadmin) void load();
  }, [access?.is_superadmin]);
  if (!access?.is_superadmin) return null;
  async function update(m: Member, status: string) {
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    try {
      const date = dates[m.user_id] || defaultDate();
      const expires = new Date(date + "T23:59:59-03:00").toISOString();
      const { error } = await supabase.rpc("platform_set_access", {
        p_user: m.user_id,
        p_status: status,
        p_expires: status === "active" ? expires : null,
        p_paid: status === "active" && !!paid[m.user_id],
      });
      if (error) throw error;
      await load();
      setPaid((prev) => ({ ...prev, [m.user_id]: false }));
    } catch {
      setError("No se pudo actualizar la cuenta. Revisá el vencimiento e intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }
  const counts = [
    ["Pendientes", "pending"],
    ["Activas", "active"],
    ["Vencidas", "expired"],
    ["Suspendidas", "suspended"],
  ];
  return (
    <main className="min-h-screen bg-background p-5 py-10">
      <div className="mx-auto max-w-5xl space-y-5">
        <button onClick={onBack} className="flex items-center gap-2 rounded-lg border px-3 py-2">
          <ArrowLeft size={16} /> Mis clubes
        </button>
        <header className="flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Administración general</h1>
            <p className="text-sm text-muted-foreground">
              Acceso exclusivo · Gestión de profesionales y suscripciones
            </p>
          </div>
        </header>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {counts.map(([label, status]) => (
            <div className="rounded-xl border bg-card p-4" key={status}>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="text-2xl font-bold">
                {members.filter((m) => m.status === status).length}
              </p>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Profesionales</h2>
          <button onClick={load} className="flex gap-2 rounded-lg border p-2">
            <RefreshCw size={16} /> Actualizar
          </button>
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {!members.length && <p className="rounded-xl border p-5">Todavía no hay solicitudes.</p>}
        {members.map((m) => (
          <article key={m.user_id} className="rounded-xl border bg-card p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{m.full_name || "Sin nombre"}</h3>
                <p className="break-all text-sm">{m.email}</p>
                <p className="text-sm text-muted-foreground">
                  Matrícula: {m.license || "Sin informar"} · {m.club_count} clubes
                </p>
              </div>
              <span className="rounded-full bg-muted px-3 py-1 text-sm">
                {statusLabels[m.status] || m.status}
              </span>
            </div>
            <p className="text-sm">
              Registro: {new Date(m.created_at).toLocaleDateString("es-AR")} · Correo{" "}
              {m.email_confirmed ? "confirmado" : "sin confirmar"}
            </p>
            <p className="text-sm">
              Vencimiento:{" "}
              {m.expires_at
                ? new Date(m.expires_at).toLocaleDateString("es-AR", {
                    timeZone: "America/Argentina/Buenos_Aires",
                  })
                : "—"}{" "}
              · Último pago registrado:{" "}
              {m.paid_at ? new Date(m.paid_at).toLocaleDateString("es-AR") : "—"}
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                Vencimiento
                <input
                  type="date"
                  className="block rounded-lg border bg-background p-2"
                  value={dates[m.user_id] || defaultDate()}
                  onChange={(e) => setDates({ ...dates, [m.user_id]: e.target.value })}
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!paid[m.user_id]}
                  onChange={(e) => setPaid({ ...paid, [m.user_id]: e.target.checked })}
                />{" "}
                Registrar pago recibido
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={busy}
                onClick={() => update(m, "active")}
                className="rounded-lg bg-primary px-4 py-2 text-primary-foreground"
              >
                {m.status === "active" ? "Renovar" : "Autorizar acceso"}
              </button>
              {m.status === "pending" && (
                <button
                  disabled={busy}
                  onClick={() => update(m, "rejected")}
                  className="rounded-lg border px-4 py-2"
                >
                  Rechazar
                </button>
              )}
              {m.status !== "suspended" && m.status !== "pending" && (
                <button
                  disabled={busy}
                  onClick={() => update(m, "suspended")}
                  className="rounded-lg border px-4 py-2"
                >
                  Suspender
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}

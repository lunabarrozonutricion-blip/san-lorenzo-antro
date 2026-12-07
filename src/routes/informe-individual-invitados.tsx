import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import { ClientOnly } from "@/components/client-only";
import { supabase } from "@/lib/supabase";
import { IndividualReportView } from "./informe-anual-individual";
import { SharedIndividualContext, mapSharedResponse, type SharedIndividualData } from "@/lib/shared-individual-report";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/informe-individual-invitados")({
  component: () => <ClientOnly><GuestIndividual /></ClientOnly>,
});

function GuestIndividual() {
  const clubId = new URLSearchParams(window.location.search).get("club") ?? "san-lorenzo";
 const owner = new URLSearchParams(window.location.search).get("owner") ?? "";
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [report, setReport] = useState<SharedIndividualData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expires, setExpires] = useState(0);
  function logout() { setReport(null); setToken(""); setExpires(0); setPassword(""); }
  useEffect(() => {
    if (!expires) return;
    const timer = window.setTimeout(() => { logout(); setError("Sesión vencida. Ingresá nuevamente."); }, Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expires]);
  async function call(body: Record<string, unknown>) {
    if (!supabase) throw Error("La conexión no está disponible.");
    const { data, error } = await supabase.functions.invoke("annual-report-guest", { body: { ...body, ownerId: owner, clubId } });
    if (error || !data || data.error) throw Error(data?.error ?? "No se pudo acceder al informe. Verificá la clave o intentá nuevamente.");
    return data;
  }
  async function enter(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const login = await call({ action: "login", password });
      const expiry = Date.now() + Math.min(Number(login.expiresIn) || 1800, 1800) * 1000;
      const data = await call({ action: "individual", token: login.token });
      setReport(mapSharedResponse(data)); setToken(login.token); setExpires(expiry);
    } catch (e) { logout(); setError(e instanceof Error ? e.message : "Error de acceso"); }
    finally { setPassword(""); setBusy(false); }
  }
  async function reload() {
    setBusy(true); setError("");
    try { const data = await call({ action: "individual", token }); if (Date.now() >= expires) throw Error("Sesión vencida"); setReport(mapSharedResponse(data)); }
    catch (e) { logout(); setError(e instanceof Error ? e.message : "Sesión vencida"); }
    finally { setBusy(false); }
  }
  if (report) return <SharedIndividualContext.Provider value={report}>
    <IndividualReportView sharedActions={<><Button variant="outline" disabled={busy} onClick={() => void reload()}>{busy ? "Actualizando…" : "Actualizar datos"}</Button><Button variant="outline" disabled={busy} onClick={logout}>Cerrar sesión</Button></>} />
  </SharedIndividualContext.Provider>;
  return <div className="min-h-screen bg-[#f0f4f9] px-4 py-8 text-[#0b234a]"><div className="mx-auto max-w-5xl space-y-5">
    <header className="rounded-2xl border-t-4 border-[#c8102e] bg-[#0b234a] p-7 text-white shadow"><p className="text-xs font-semibold uppercase tracking-widest text-[#f4b4c0]">{clubId==="san-lorenzo"?"San Lorenzo · Fútbol Femenino":"Clubes · Gestión nutricional"}</p><h1 className="mt-2 text-2xl font-bold">Informe Anual Nutricional Individual · 2026</h1><p className="mt-2 text-sm text-[#d3ddea]">Acceso de invitados · Consulta de solo lectura</p></header>
    <form onSubmit={enter} className="mx-auto max-w-md space-y-4 rounded-2xl bg-white p-7 shadow"><h2 className="text-lg font-bold">Clave de acceso</h2><p className="text-sm text-slate-600">Ingresá la misma clave del informe grupal.</p><input required type="password" autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} placeholder="Clave de acceso" className="w-full rounded-xl border border-slate-300 p-3" /><button disabled={busy || !owner} className="w-full rounded-xl bg-[#0b234a] p-3 font-semibold text-white disabled:opacity-50">{busy ? "Verificando…" : "Ingresar al informe"}</button>{!owner && <p role="alert">Enlace incompleto. Solicitá el enlace compartido.</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</form>
  </div></div>;
}

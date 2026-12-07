import { useState, type ReactNode } from "react";
import { ArrowRight, Building2, Plus, ShieldCheck } from "lucide-react";

export function ClubSelector({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState(false);
  if (selected) return <><button type="button" className="no-print fixed bottom-4 right-4 z-40 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lg" onClick={() => setSelected(false)}>Mis clubes</button>{children}</>;
  return (
    <main className="min-h-screen bg-background px-5 py-12">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex items-center gap-3">
          <div className="rounded-xl bg-primary p-3 text-primary-foreground"><Building2 className="h-7 w-7" /></div>
          <div><h1 className="font-display text-3xl font-bold">Clubes</h1><p className="text-sm text-muted-foreground">Gestión nutricional deportiva</p></div>
        </div>
        <h2 className="mb-4 text-xl font-semibold">Mis clubes</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <button type="button" onClick={() => setSelected(true)} className="flex items-center gap-4 rounded-2xl border bg-card p-6 text-left shadow-sm transition hover:border-primary">
            <img src="/logo-san-lorenzo.png" alt="Escudo San Lorenzo" className="h-16 w-16 object-contain" />
            <div className="flex-1"><h3 className="text-lg font-bold">San Lorenzo</h3><p className="text-sm text-muted-foreground">Primera División · Fútbol Femenino</p><span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><ShieldCheck className="h-4 w-4"/> Datos actuales</span></div>
            <ArrowRight className="h-5 w-5 shrink-0" />
          </button>
          <div className="flex items-center gap-4 rounded-2xl border border-dashed p-6 text-muted-foreground">
            <Plus className="h-8 w-8 shrink-0" />
            <div><h3 className="font-semibold">Agregar club</h3><p className="text-sm">Disponible cuando finalice la separación segura de los datos.</p></div>
          </div>
        </div>
      </div>
    </main>
  );
}

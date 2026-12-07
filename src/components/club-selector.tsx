import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Building2, Plus } from "lucide-react";
import { LEGACY_CLUB, type Club, selectedClub, enterClub, leaveClub } from "@/lib/club-context";
import { supabase } from "@/lib/supabase";
import { SignOutButton } from "./auth-gate";

export function ClubSelector({ children }: { children: ReactNode }) {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (selectedClub || !supabase) return;
    let alive = true;
    void supabase.from("clubs").select("id,name,category").order("created_at").then(({ data, error }) => {
      if (!alive) return;
      setClubs(error ? [LEGACY_CLUB] : (data ?? []));
      setError(error ? "No se pudo consultar el catálogo. San Lorenzo sigue disponible; no se pueden crear clubes sin conexión." : "");
      setReady(!error);
    });
    return () => { alive = false; };
  }, []);
  async function create(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !ready || !name.trim() || busy) return;
    setBusy(true); setError("");
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) throw new Error("Iniciá sesión nuevamente.");
      const club = { id: crypto.randomUUID(), name: name.trim(), category: category.trim() };
      const { error } = await supabase.from("clubs").insert({ ...club, owner_id: auth.user.id });
      if (error) throw error;
      setClubs(previous => [...previous, club]); setName(""); setCategory(""); setCreating(false);
    } catch (e) { setError(e instanceof Error ? e.message : String((e as { message?: string }).message ?? "No se pudo crear el club.")); }
    finally { setBusy(false); }
  }
  if (selectedClub) return <><button type="button" className="no-print fixed bottom-4 right-4 z-40 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lg" onClick={leaveClub}>Mis clubes</button>{children}</>;
  return <main className="min-h-screen bg-background px-5 py-12"><div className="mx-auto max-w-4xl">
    <div className="mb-8 flex items-center gap-3"><div className="rounded-xl bg-primary p-3 text-primary-foreground"><Building2 className="h-7 w-7" /></div><div><h1 className="font-display text-3xl font-bold">Clubes</h1><p className="text-sm text-muted-foreground">Gestión nutricional deportiva</p></div></div>
    <h2 className="mb-4 text-xl font-semibold">Mis clubes</h2>
    {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      {clubs.map(club => <button key={club.id} type="button" onClick={() => enterClub(club)} className="flex items-center gap-4 rounded-2xl border bg-card p-6 text-left shadow-sm hover:border-primary"><img src={club.id === LEGACY_CLUB.id ? "/logo-san-lorenzo.png" : "/club-default.svg"} alt="" className="h-16 w-16 object-contain" /><div className="flex-1"><h3 className="text-lg font-bold">{club.name}</h3><p className="text-sm text-muted-foreground">{club.category}</p></div><ArrowRight className="h-5 w-5 shrink-0" /></button>)}
      <button type="button" disabled={!ready} onClick={() => setCreating(true)} className="flex items-center gap-4 rounded-2xl border border-dashed p-6 text-left disabled:opacity-50"><Plus className="h-8 w-8 shrink-0" /><div><h3 className="font-semibold">Agregar club</h3><p className="text-sm text-muted-foreground">Nuevo espacio sin registros</p></div></button>
    </div>
    {creating && <form onSubmit={create} className="mt-6 space-y-4 rounded-2xl border bg-card p-5"><h3 className="text-lg font-semibold">Nuevo club</h3><label className="block text-sm">Nombre<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} className="mt-1 block w-full rounded-lg border p-3" /></label><label className="block text-sm">Categoría o deporte<input maxLength={120} value={category} onChange={e => setCategory(e.target.value)} className="mt-1 block w-full rounded-lg border p-3" /></label><div className="flex gap-2"><button disabled={busy} type="submit" className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">Crear club</button><button type="button" onClick={() => setCreating(false)} className="rounded-lg border px-4 py-2">Cancelar</button></div></form>}
    <div className="mt-6"><SignOutButton /></div>
  </div></main>;
}

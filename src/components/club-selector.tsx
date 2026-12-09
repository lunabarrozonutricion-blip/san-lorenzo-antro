import { PlatformAdmin } from "./platform-admin";
import { useProfessional } from "@/lib/professional-access";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, UserCircle, ChevronDown, Plus } from "lucide-react";
import { LEGACY_CLUB, type Club, selectedClub, enterClub } from "@/lib/club-context";
import { supabase } from "@/lib/supabase";
import { SignOutButton } from "./auth-gate";

export function ClubSelector({ children }: { children: ReactNode }) {
  const access = useProfessional();
  const [admin, setAdmin] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [pending, setPending] = useState(0);
  useEffect(() => {
    if (!access?.is_superadmin || !supabase) return;
    const refresh = async () => {
      const { data, error } = await supabase!.rpc("platform_professionals");
      if (!error)
        setPending((data || []).filter((m: { status: string }) => m.status === "pending").length);
    };
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [access?.is_superadmin]);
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
    void supabase
      .from("clubs")
      .select("id,name,category")
      .order("created_at")
      .then(({ data, error }) => {
        if (!alive) return;
        setClubs(error ? [] : (data ?? []));
        setError(error ? "No se pudo consultar el catálogo. Volvé a intentar con conexión." : "");
        setReady(!error);
      });
    return () => {
      alive = false;
    };
  }, []);
  async function create(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !ready || !name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) throw new Error("Iniciá sesión nuevamente.");
      const club = { id: crypto.randomUUID(), name: name.trim(), category: category.trim() };
      const { error } = await supabase.from("clubs").insert({ ...club, owner_id: auth.user.id });
      if (error) throw error;
      setClubs((previous) => [...previous, club]);
      setName("");
      setCategory("");
      setCreating(false);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : String((e as { message?: string }).message ?? "No se pudo crear el club."),
      );
    } finally {
      setBusy(false);
    }
  }
  if (admin && access?.is_superadmin)
    return (
      <div className="platform-theme bg-background text-foreground">
        <PlatformAdmin onBack={() => setAdmin(false)} />
      </div>
    );
  if (selectedClub) return <>{children}</>;
  return (
    <main className="platform-theme min-h-screen bg-background text-foreground px-5 py-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/clubes-brand.svg" alt="" className="h-14 w-14" />
            <div>
              <h1 className="text-3xl font-bold tracking-tight">
                clubes<span className="text-primary">.</span>
              </h1>
              <p className="text-sm text-muted-foreground">Nutrición · Deporte · Rendimiento</p>
            </div>
          </div>
          <div className="relative">
            <button
              type="button"
              aria-expanded={accountOpen}
              aria-controls="account-menu"
              onClick={() => setAccountOpen(!accountOpen)}
              className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2.5 text-sm font-medium"
            >
              <UserCircle size={21} /> Mi cuenta <ChevronDown size={16} />
            </button>
            {accountOpen && (
              <div
                id="account-menu"
                className="absolute right-0 z-20 mt-2 w-64 rounded-xl border bg-card p-2 shadow-lg"
              >
                <p className="border-b px-3 py-2 text-sm font-semibold">
                  {access?.full_name || "Profesional"}
                </p>
                <SignOutButton platform label="Cambiar de cuenta" />
                <SignOutButton platform />
              </div>
            )}
          </div>
        </header>
        <p className="mb-4 font-medium">Bienvenida/o, {access?.full_name || "profesional"}</p>
        {access?.is_superadmin && (
          <button
            onClick={() => setAdmin(true)}
            className="mb-7 flex w-full items-center gap-3 rounded-2xl bg-[#102820] p-5 text-left text-white shadow-sm"
          >
            <ShieldCheck className="h-7 w-7 text-[#c6f46b]" />
            <div className="flex-1">
              <h2 className="font-bold">Administración general</h2>
              <p className="text-sm text-[#d5e6dc]">Solicitudes, suscripciones y accesos</p>
            </div>
            {pending > 0 && (
              <span className="rounded-full bg-red-600 px-3 py-1 text-sm text-white">
                {pending} pendientes
              </span>
            )}
            <ArrowRight size={18} />
          </button>
        )}
        <h2 className="mb-4 text-xl font-semibold">Mis clubes</h2>
        {error && (
          <p role="alert" className="mb-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {clubs.map((club) => (
            <button
              key={club.id}
              type="button"
              onClick={() => enterClub(club)}
              className="flex items-center gap-4 rounded-2xl border bg-card p-6 text-left shadow-sm hover:border-primary"
            >
              <img
                src={club.id === LEGACY_CLUB.id ? "/logo-san-lorenzo.png" : "/club-default.svg"}
                alt=""
                className="h-16 w-16 object-contain"
              />
              <div className="flex-1">
                <h3 className="text-lg font-bold">{club.name}</h3>
                <p className="text-sm text-muted-foreground">{club.category}</p>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0" />
            </button>
          ))}
          <button
            type="button"
            disabled={!ready}
            onClick={() => setCreating(true)}
            className="flex items-center gap-4 rounded-2xl border border-dashed p-6 text-left disabled:opacity-50"
          >
            <Plus className="h-8 w-8 shrink-0" />
            <div>
              <h3 className="font-semibold">Agregar club</h3>
              <p className="text-sm text-muted-foreground">Nuevo espacio sin registros</p>
            </div>
          </button>
        </div>
        {creating && (
          <form onSubmit={create} className="mt-6 space-y-4 rounded-2xl border bg-card p-5">
            <h3 className="text-lg font-semibold">Nuevo club</h3>
            <label className="block text-sm">
              Nombre
              <input
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block w-full rounded-lg border p-3"
              />
            </label>
            <label className="block text-sm">
              Categoría o deporte
              <input
                maxLength={120}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 block w-full rounded-lg border p-3"
              />
            </label>
            <div className="flex gap-2">
              <button
                disabled={busy}
                type="submit"
                className="rounded-lg bg-primary px-4 py-2 text-primary-foreground"
              >
                Crear club
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="rounded-lg border px-4 py-2"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
        <div className="mt-8 max-w-48">
          <SignOutButton platform />
        </div>
      </div>
    </main>
  );
}

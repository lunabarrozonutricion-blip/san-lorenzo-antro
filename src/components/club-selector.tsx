import { PlatformAdmin } from "./platform-admin";
import { useProfessional } from "@/lib/professional-access";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, UserCircle, ChevronDown, Plus, Palette } from "lucide-react";
import {
  type Club,
  selectedClub,
  enterClub,
  getClubLogo,
  defaultColors,
  readableColor,
  applyClubTheme,
} from "@/lib/club-context";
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
  const [editing, setEditing] = useState<Club | null>(null);
  const [primary, setPrimary] = useState("#204537");
  const [secondary, setSecondary] = useState("#527d48");
  const [logo, setLogo] = useState<string | null>(null);
  const [loadingLogo, setLoadingLogo] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (selectedClub || !supabase) return;
    let alive = true;
    void supabase
      .from("clubs")
      .select("id,name,category,primary_color,secondary_color,logo_data")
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
  useEffect(() => {
    return selectedClub ? applyClubTheme(selectedClub) : undefined;
  }, []);
  function openEditor(club: Club | null) {
    setError("");
    setEditing(club);
    setCreating(true);
    setName(club?.name ?? "");
    setCategory(club?.category ?? "");
    const colors = defaultColors(club ?? { id: "", name: "", category: "" });
    setPrimary(colors.primary_color);
    setSecondary(colors.secondary_color);
    setLogo(club?.logo_data ?? null);
  }
  async function uploadLogo(file?: File) {
    if (!file) return;
    setLoadingLogo(true);
    setError("");
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024)
        throw new Error("Elegí una imagen PNG, JPG o WebP de hasta 10 MB.");
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 256 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      let result = canvas.toDataURL("image/webp", 0.85);
      if (result.length > 250000) result = canvas.toDataURL("image/webp", 0.65);
      if (result.length > 250000) throw new Error("La imagen es demasiado grande.");
      setLogo(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la imagen.");
    } finally {
      setLoadingLogo(false);
    }
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !ready || !name.trim() || busy || loadingLogo) return;
    setBusy(true);
    setError("");
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) throw new Error("Iniciá sesión nuevamente.");
      const branding = { primary_color: primary, secondary_color: secondary, logo_data: logo };
      const club = {
        id: editing?.id ?? crypto.randomUUID(),
        name: name.trim(),
        category: category.trim(),
        ...branding,
      };
      const result = editing
        ? await supabase
            .from("clubs")
            .update(branding)
            .eq("id", editing.id)
            .eq("owner_id", auth.user.id)
            .select("id")
            .single()
        : await supabase.from("clubs").insert({ ...club, owner_id: auth.user.id });
      if (result.error) throw result.error;
      setClubs((previous) =>
        editing ? previous.map((item) => (item.id === club.id ? club : item)) : [...previous, club],
      );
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
            <div key={club.id} className="rounded-2xl border bg-card shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => enterClub(club)}
                className="flex w-full items-center gap-4 p-6 text-left hover:bg-muted"
              >
                <img src={getClubLogo(club)} alt="" className="h-16 w-16 object-contain" />
                <div className="flex-1">
                  <h3 className="text-lg font-bold">{club.name}</h3>
                  <p className="text-sm text-muted-foreground">{club.category}</p>
                </div>
                <ArrowRight className="h-5 w-5 shrink-0" />
              </button>
              <div className="flex items-center gap-2 border-t px-5 py-3">
                {Object.values(defaultColors(club)).map((color, i) => (
                  <span
                    key={i}
                    className="h-4 w-4 rounded-full border"
                    style={{ background: color }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => openEditor(club)}
                  className="ml-auto flex items-center gap-2 text-sm font-semibold text-primary"
                >
                  <Palette size={16} /> Personalizar
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            disabled={!ready}
            onClick={() => openEditor(null)}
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
            <h3 className="text-lg font-semibold">
              {editing ? `Personalizar ${editing.name}` : "Nuevo club"}
            </h3>
            <label className="block text-sm">
              Nombre
              <input
                required
                readOnly={!!editing}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block w-full rounded-lg border p-3"
              />
            </label>
            <label className="block text-sm">
              Categoría o deporte
              <input
                readOnly={!!editing}
                maxLength={120}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 block w-full rounded-lg border p-3"
              />
            </label>
            <div className="space-y-3 rounded-xl border p-4">
              <h4 className="font-semibold">Identidad visual</h4>
              <label className="block text-sm">
                Escudo o logo (opcional)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={busy || loadingLogo}
                  onChange={(e) => void uploadLogo(e.target.files?.[0])}
                  className="mt-2 block w-full text-sm"
                />
              </label>
              {logo && (
                <button
                  type="button"
                  disabled={busy || loadingLogo}
                  onClick={() => setLogo(null)}
                  className="text-sm underline"
                >
                  Restaurar logo predeterminado
                </button>
              )}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Color principal", value: primary, set: setPrimary },
                  { label: "Color secundario", value: secondary, set: setSecondary },
                ].map((field) => (
                  <label key={field.label} className="text-sm font-medium">
                    {field.label}
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={field.value}
                        onChange={(e) => field.set(e.target.value)}
                        className="h-10 w-12 rounded border"
                      />
                      <span>{field.value}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {[
                        "#193467",
                        "#c8102e",
                        "#205d43",
                        "#e4bd55",
                        "#55a8df",
                        "#783a91",
                        "#ef7d24",
                        "#222222",
                        "#ffffff",
                      ].map((color) => (
                        <button
                          type="button"
                          key={color}
                          aria-label={`Elegir ${color} para ${field.label}`}
                          aria-pressed={field.value === color}
                          onClick={() => field.set(color)}
                          style={{ background: color }}
                          className={`h-6 w-6 rounded-full border ${field.value === color ? "ring-2 ring-primary ring-offset-2" : ""}`}
                        />
                      ))}
                    </div>
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Vista previa · Los tonos claros se ajustan para mantener el texto legible.
              </p>
              <div
                className="flex items-center gap-4 rounded-xl p-5 text-white"
                style={{
                  background: `linear-gradient(110deg, ${readableColor(primary)}, ${readableColor(secondary)})`,
                }}
              >
                <img
                  src={getClubLogo({ id: editing?.id ?? "", name, category, logo_data: logo })}
                  alt=""
                  className="h-16 w-16 rounded-lg bg-white p-2 object-contain"
                />
                <div>
                  <p className="text-xs uppercase tracking-widest">{name || "Mi club"}</p>
                  <p className="text-xl font-bold">Área nutricional</p>
                  <p className="text-sm">{category || "Nutrición deportiva"}</p>
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                disabled={busy || loadingLogo}
                type="submit"
                className="rounded-lg bg-primary px-4 py-2 text-primary-foreground"
              >
                {editing ? "Guardar personalización" : "Crear club"}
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

import { rememberSession, setRememberSession } from "@/lib/session-storage";
import { clearLegacyData, loadLegacyData } from "@/lib/legacy-data";
import { ProfessionalContext, type ProfessionalAccess } from "@/lib/professional-access";
import { selectedClub, leaveClub } from "@/lib/club-context";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import type { Session } from "@supabase/supabase-js";

import { Cloud, LogOut, RefreshCw, Eye, EyeOff } from "lucide-react";

import { supabase, supabaseConfigured } from "@/lib/supabase";

import { syncCloudToLocal } from "@/lib/cloud-sync";

import { useHydrated } from "@/components/client-only";

/* ============================================================
   AUTH GATE
============================================================ */

export function AuthGate({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const [session, setSession] = useState<Session | null>(null);
  const [access, setAccess] = useState<ProfessionalAccess | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const identity = useRef<string | null>(null);
  const synced = useRef<string | null>(null);
  const generation = useRef(0);
  const inFlight = useRef(false);
  async function verify(next: Session | null, force = false) {
    const id = next?.user.id ?? null;
    if (identity.current === id && inFlight.current && !force) return;
    inFlight.current = true;
    if (identity.current !== id) {
      clearLegacyData();
      identity.current = id;
      setAccess(null);
      synced.current = null;
      setSyncError("");
      setChecking(true);
    }
    const version = ++generation.current;
    setSession(next);
    if (!next || !supabase) {
      inFlight.current = false;
      setChecking(false);
      return;
    }
    try {
      const { data, error } = await supabase.rpc("my_professional_access");
      if (version !== generation.current) return;
      if (error || !data) throw Error("No se pudo verificar el acceso.");
      const a = data as ProfessionalAccess;
      setAccess(a);
      setError("");
      if (a.status !== "active") {
        clearLegacyData();
        synced.current = null;
        setChecking(false);
        setSyncing(false);
        return;
      }
      if (selectedClub && (force || synced.current !== id)) {
        setSyncing(true);
        setSyncError("");
        const { data: club, error } = await supabase
          .from("clubs")
          .select("id")
          .eq("id", selectedClub.id)
          .maybeSingle();
        if (version !== generation.current) return;
        if (error) throw Error("No se pudo comprobar el club.");
        if (!club) {
          leaveClub();
          return;
        }
        try {
          await loadLegacyData();
          await syncCloudToLocal();
          if (version !== generation.current) return;
          synced.current = id;
        } catch (e) {
          if (version === generation.current)
            setSyncError(e instanceof Error ? e.message : "No se pudieron actualizar los datos.");
        } finally {
          if (version === generation.current) setSyncing(false);
        }
      }
    } catch (e) {
      if (version === generation.current) {
        clearLegacyData();
        synced.current = null;
        setAccess(null);
        setError("No pudimos verificar tu suscripción. Conectate a internet e intentá nuevamente.");
        setSyncing(false);
      }
    } finally {
      if (version === generation.current) {
        inFlight.current = false;
        setChecking(false);
      }
    }
  }
  useEffect(() => {
    if (!supabase) {
      setChecking(false);
      return;
    }
    let alive = true;
    let current: Session | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      current = next;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (alive) void verify(next);
      }, 0);
    });
    const refresh = () => {
      if (alive && current) void verify(current);
    };
    const interval = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      generation.current++;
      inFlight.current = false;
      if (timer) clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      listener.subscription.unsubscribe();
    };
  }, []);
  if (!hydrated || checking) return <SyncScreen message="Verificando acceso…" />;
  if (!session) return <LoginScreen />;
  if (!access || access.status !== "active") {
    const labels: Record<string, string> = {
      pending: "Solicitud pendiente de aprobación",
      rejected: "Solicitud no aprobada",
      suspended: "Acceso suspendido",
      expired: "Suscripción vencida",
    };
    return (
      <main className="platform-theme bg-background text-foreground flex min-h-screen items-center justify-center p-5">
        <section className="w-full max-w-md rounded-2xl border bg-card p-6 text-center">
          <h1 className="text-xl font-bold">
            {access ? labels[access.status] || "Acceso no habilitado" : "Verificación de acceso"}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {error ||
              "Tu cuenta no tiene acceso activo. Contactá a la administración para conocer el estado de tu solicitud o renovar tu suscripción."}
          </p>
          <button
            className="mt-5 w-full rounded-lg bg-primary p-3 text-primary-foreground"
            onClick={() => void verify(session, true)}
          >
            Comprobar estado
          </button>
          <SignOutButton platform />
        </section>
      </main>
    );
  }
  if (syncing) return <SyncScreen message="Actualizando datos del club…" />;
  if (syncError)
    return (
      <SyncErrorScreen
        message={syncError}
        canUseLocalCopy={false}
        onRetry={() => void verify(session, true)}
        onUseLocal={() => {}}
      />
    );
  return <ProfessionalContext.Provider value={access}>{children}</ProfessionalContext.Provider>;
}

/* ============================================================
   LOGIN
============================================================ */

function LoginScreen() {
  const [register, setRegister] = useState(false);
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  useEffect(() => setRemember(rememberSession()), []);
  const [name, setName] = useState("");
  const [license, setLicense] = useState("");
  const [notice, setNotice] = useState("");

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [error, setError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();

    if (!supabase) {
      return;
    }

    setError(null);
    setLoading(true);
    setRememberSession(remember);
    if (register) {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim(), license: license.trim() },
          emailRedirectTo: "https://san-lorenzo-antro.lovable.app/",
        },
      });
      setLoading(false);
      if (error) {
        setError("No se pudo registrar. Verificá los datos o iniciá sesión si ya tenés cuenta.");
        return;
      }
      setNotice(
        "Solicitud enviada. Si recibís un correo de confirmación, confirmá tu dirección. Tu acceso estará disponible cuando la administración lo apruebe.",
      );
      setRegister(false);
      setPassword("");
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),

      password,
    });

    setLoading(false);

    if (signInError) {
      setError(
        signInError.message.toLowerCase().includes("invalid")
          ? "Email o contraseña incorrectos."
          : navigator.onLine
            ? "No se pudo iniciar sesión. Intentá nuevamente."
            : "Sin conexión. Conectate a internet para iniciar sesión.",
      );
    }
  }

  return (
    <div className="platform-theme flex min-h-screen items-center justify-center bg-background text-foreground px-4 py-8">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-xl">
        <div className="flex flex-col items-center bg-[#102820] px-6 py-9 text-center text-white">
          <img src="/clubes-brand.svg" alt="" className="h-20 w-20" />
          <h1 className="mt-4 text-4xl font-bold tracking-tight">
            clubes<span className="text-[#c6f46b]">.</span>
          </h1>
          <p className="mt-2 text-sm font-medium text-[#c6f46b]">
            Nutrición · Deporte · Rendimiento
          </p>
        </div>
        {!supabaseConfigured ? (
          <p className="p-6 text-sm text-muted-foreground">
            Falta configurar la conexión de inicio de sesión.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4 p-6 sm:p-8">
            <div>
              <h2 className="text-2xl font-bold">
                {register ? "Solicitar acceso" : "Iniciar sesión"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {register
                  ? "Completá tus datos profesionales. Tu solicitud estará sujeta a aprobación."
                  : "Tu espacio de gestión nutricional deportiva."}
              </p>
            </div>
            {notice && (
              <p role="status" className="rounded-lg bg-muted p-3 text-sm">
                {notice}
              </p>
            )}
            {register && (
              <>
                <label className="block text-sm">
                  Nombre y apellido
                  <input
                    required
                    maxLength={150}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-lg border bg-background p-3"
                  />
                </label>
                <label className="block text-sm">
                  Matrícula profesional
                  <input
                    required
                    maxLength={100}
                    value={license}
                    onChange={(e) => setLicense(e.target.value)}
                    className="mt-1 w-full rounded-lg border bg-background p-3"
                  />
                </label>
              </>
            )}
            <label className="block">
              <span className="text-sm font-medium">Correo electrónico</span>

              <input
                type="email"
                placeholder="Ingresá tu correo"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <label className="block">
              <span className="text-sm font-medium">Contraseña</span>

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Ingresá tu contraseña"
                  required
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={register ? 8 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 pr-12 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-2 p-2 text-muted-foreground"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            {!register && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="h-4 w-4 accent-[#204537]"
                />{" "}
                Mantener sesión iniciada
              </label>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              {loading ? "Ingresando…" : register ? "Enviar solicitud" : "Iniciar sesión"}
            </button>
            <p className="border-t pt-4 text-center text-sm text-muted-foreground">
              {register ? "¿Ya tenés cuenta?" : "¿Todavía no tenés una cuenta?"}
            </p>
            <button
              type="button"
              className="w-full rounded-xl border border-primary p-3 font-semibold text-primary hover:bg-muted"
              onClick={() => {
                setRegister(!register);
                setError(null);
                setNotice("");
                setPassword("");
              }}
            >
              {register ? "Volver a iniciar sesión" : "Registrarse"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   SINCRONIZANDO
============================================================ */

function SyncScreen({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-7 text-center shadow-xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Cloud className="h-7 w-7" />
        </div>

        <h2 className="mt-4 font-display text-xl font-semibold">Actualizando datos</h2>

        <p className="mt-2 text-sm text-muted-foreground">{message}</p>

        <RefreshCw className="mx-auto mt-5 h-5 w-5 animate-spin text-primary" />

        <p className="mt-4 text-xs text-muted-foreground">No cierres la aplicación.</p>
      </div>
    </div>
  );
}

/* ============================================================
   ERROR DE SINCRONIZACIÓN
============================================================ */

function SyncErrorScreen({
  message,
  canUseLocalCopy,
  onRetry,
  onUseLocal,
}: {
  message: string;
  canUseLocalCopy: boolean;
  onRetry: () => void;
  onUseLocal: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-xl">
        <h2 className="font-display text-xl font-semibold">No se pudieron actualizar los datos</h2>

        <p className="mt-2 text-sm text-muted-foreground">{message}</p>

        <button
          type="button"
          onClick={onRetry}
          className="mt-5 w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
        >
          Reintentar
        </button>

        {canUseLocalCopy && (
          <button
            type="button"
            onClick={onUseLocal}
            className="mt-2 w-full rounded-lg border border-input bg-background px-4 py-3 text-sm font-semibold"
          >
            Usar copia local
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   CERRAR SESIÓN
============================================================ */

export function SignOutButton({
  platform = false,
  label = "Cerrar sesión",
}: { platform?: boolean; label?: string } = {}) {
  async function signOut() {
    if (!supabase) {
      return;
    }

    if (
      !window.confirm(
        label === "Cambiar de cuenta"
          ? "¿Cerrar esta sesión para ingresar con otra cuenta?"
          : "¿Cerrar sesión?",
      )
    ) {
      return;
    }

    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      window.alert("No se pudo cerrar sesión. Intentá nuevamente.");
      return;
    }
    leaveClub();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      className={
        platform
          ? "flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
          : "mt-2 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-sidebar-foreground/70 transition-colors hover:text-sidebar-foreground"
      }
    >
      <LogOut className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

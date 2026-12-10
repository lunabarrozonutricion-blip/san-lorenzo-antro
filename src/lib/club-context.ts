export const LEGACY_CLUB = {
  id: "san-lorenzo",
  name: "San Lorenzo",
  category: "Primera División · Fútbol Femenino",
};
export type Club = typeof LEGACY_CLUB & {
  primary_color?: string | null;
  secondary_color?: string | null;
  logo_data?: string | null;
};
export const defaultColors = (club: Club) => ({
  primary_color: club.primary_color || (club.id === LEGACY_CLUB.id ? "#193467" : "#204537"),
  secondary_color: club.secondary_color || (club.id === LEGACY_CLUB.id ? "#c8102e" : "#527d48"),
});
export const getClubLogo = (club: Club) =>
  club.logo_data || (club.id === LEGACY_CLUB.id ? "/logo-san-lorenzo.png" : "/club-default.svg");
// Keep white labels readable even when the selected identity includes white or yellow.
export function readableColor(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#204537";
  let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const luminance = () =>
    rgb
      .map((n) => n / 255)
      .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
      .reduce((v, n, i) => v + n * [0.2126, 0.7152, 0.0722][i], 0);
  while (luminance() > 0.18) rgb = rgb.map((n) => Math.floor(n * 0.94));
  return "#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join("");
}
// Brand surfaces use exact chosen colors; functional tokens remain contrast-safe.
export function clubBanner(primary: string, secondary: string) {
  const light = (hex: string) => readableColor(hex.toLowerCase()) !== hex.toLowerCase();
  const pLight = light(primary), aLight = light(secondary);
  if (pLight || aLight) {
    // Keep the text area on one solid, legible color, with the second color as a stripe.
    return { background: `linear-gradient(105deg, ${primary} 0%, ${primary} 82%, ${secondary} 82%, ${secondary} 100%)`, color: pLight ? "#111827" : "#ffffff" };
  }
  return { background: `linear-gradient(110deg, ${primary}, ${secondary})`, color: "#ffffff" };
}
export function applyClubTheme(club: Club) {
  if (club.id === LEGACY_CLUB.id && !club.primary_color && !club.secondary_color) return () => {};
  const colors = defaultColors(club);
  const p = readableColor(colors.primary_color),
    a = readableColor(colors.secondary_color);
  const values = {
    "--primary": p,
    "--accent": a,
    "--primary-foreground": "#ffffff",
    "--accent-foreground": "#ffffff",
    "--ring": p,
    "--secondary-foreground": p,
    "--sidebar": `color-mix(in srgb, ${p} 72%, #101010)`,
    "--sidebar-primary": a,
    "--sidebar-accent": p,
    "--sidebar-border": p,
    "--sidebar-ring": a,
    "--chart-1": p,
    "--chart-2": a,
  };
  const root = document.documentElement;
  for (const [key, value] of Object.entries(values)) root.style.setProperty(key, value);
  return () => Object.keys(values).forEach((key) => root.style.removeProperty(key));
}
const selectionKey = "clubes-active-v1";
function readSelection(): Club | null {
  if (
    typeof window === "undefined" ||
    /^\/(informe-anual-invitados|informe-individual-invitados)\/?$/.test(window.location.pathname)
  )
    return null;
  try {
    const value = JSON.parse(sessionStorage.getItem(selectionKey) ?? "null");
    if (
      value &&
      typeof value.name === "string" &&
      typeof value.category === "string" &&
      /^(san-lorenzo|[0-9a-f-]{36})$/.test(value.id)
    )
      return value;
  } catch {
    /* no active club */
  }
  return null;
}
export const selectedClub = readSelection();
export const activeClub: Club = selectedClub ?? LEGACY_CLUB;
export const isLegacyClub = activeClub.id === LEGACY_CLUB.id;
export const clubStorageKey = (key: string) =>
  isLegacyClub ? key : `${key}:club:${activeClub.id}`;
export const clubFolder = (owner: string, folder: string) =>
  isLegacyClub ? `${owner}/${folder}` : `${owner}/${activeClub.id}/${folder}`;
export const clubLogo = getClubLogo(activeClub);
export const clubReportPrimary = (legacy: string) =>
  isLegacyClub && !activeClub.primary_color
    ? legacy
    : readableColor(defaultColors(activeClub).primary_color);
export const clubReportSecondary = (legacy: string) =>
  isLegacyClub && !activeClub.secondary_color
    ? legacy
    : readableColor(defaultColors(activeClub).secondary_color);
export function enterClub(club: Club) {
  sessionStorage.setItem(selectionKey, JSON.stringify(club));
  window.location.assign("/");
}
export function leaveClub() {
  sessionStorage.removeItem(selectionKey);
  window.location.assign("/");
}

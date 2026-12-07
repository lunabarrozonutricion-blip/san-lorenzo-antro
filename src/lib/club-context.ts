export const LEGACY_CLUB = { id: "san-lorenzo", name: "San Lorenzo", category: "Primera División · Fútbol Femenino" };
export type Club = typeof LEGACY_CLUB;
const selectionKey = "clubes-active-v1";
function readSelection(): Club | null {
  if (typeof window === "undefined" || /^\/(informe-anual-invitados|informe-individual-invitados)\/?$/.test(window.location.pathname)) return null;
  try {
    const value = JSON.parse(sessionStorage.getItem(selectionKey) ?? "null");
    if (value && typeof value.name === "string" && typeof value.category === "string" && /^(san-lorenzo|[0-9a-f-]{36})$/.test(value.id)) return value;
  } catch { /* no active club */ }
  return null;
}
export const selectedClub = readSelection();
export const activeClub = selectedClub ?? LEGACY_CLUB;
export const isLegacyClub = activeClub.id === LEGACY_CLUB.id;
export const clubStorageKey = (key: string) => isLegacyClub ? key : `${key}:club:${activeClub.id}`;
export const clubFolder = (owner: string, folder: string) => isLegacyClub ? `${owner}/${folder}` : `${owner}/${activeClub.id}/${folder}`;
export const clubLogo = isLegacyClub ? "/logo-san-lorenzo.png" : "/club-default.svg";
export function enterClub(club: Club) {
  sessionStorage.setItem(selectionKey, JSON.stringify(club));
  window.location.assign("/");
}
export function leaveClub() {
  sessionStorage.removeItem(selectionKey);
  window.location.assign("/");
}

// Existing sessions remain remembered by default. A non-remembered login
// persists across navigation within its tab, but not when that tab is closed.
const preferenceKey = "clubes-remember-session";
let memoryPreference = true;
const memory = new Map<string, string>();
export function rememberSession() {
  try {
    return sessionStorage.getItem(preferenceKey) !== "false";
  } catch {
    return memoryPreference;
  }
}
export function setRememberSession(value: boolean) {
  memoryPreference = value;
  try {
    sessionStorage.setItem(preferenceKey, String(value));
  } catch {
    /* storage unavailable */
  }
}
export const authStorage = {
  getItem(key: string) {
    try {
      return (rememberSession() ? localStorage : sessionStorage).getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  setItem(key: string, value: string) {
    try {
      const remember = rememberSession();
      const target = remember ? localStorage : sessionStorage;
      const other = remember ? sessionStorage : localStorage;
      target.setItem(key, value);
      other.removeItem(key);
    } catch {
      memory.set(key, value);
    }
  },
  removeItem(key: string) {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      /* storage unavailable */
    }
    memory.delete(key);
  },
};

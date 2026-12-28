// Einstellungen auf diesem Geraet. Der Speicher kann gesperrt sein (privater Modus), auf dem Server gibt es ihn nicht
export const readSetting = (key: string) => {
  if (import.meta.server) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
export const writeSetting = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* gilt bis zum Neuladen */
  }
};

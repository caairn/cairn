/* Cairn had another name until v24.6, and a browser can still hold a save under it. This file moves it, and it's the only
   one in the app that knows the name. Cairn.exe does the same for its folder (DataDir in src/CairnLauncher.cs).
   Every part of the save is copied and compared before the old one goes. Once there's a save under the new name, one under
   the old name is never read, so an older Cairn opened later can't replace it. */
const OLD = "clarity_desktop_v2", NEW = "cairn_save";
const PARTS = ["", "_locked", "_mine"];   // the save, the locked one, and your own numbers while the sample is open

const has = (key: string) => PARTS.some((part) => localStorage.getItem(key + part) !== null);

/** The name saves are kept under in this browser's storage. */
export function storageKey(): string {
  try { if (has(NEW) || !has(OLD)) return NEW; } catch { return NEW; }   // storage is off
  try {
    for (const part of PARTS) { const save = localStorage.getItem(OLD + part); if (save !== null) localStorage.setItem(NEW + part, save); }
    if (PARTS.every((part) => localStorage.getItem(NEW + part) === localStorage.getItem(OLD + part))) {
      for (const part of [...PARTS, "_locknow"]) localStorage.removeItem(OLD + part);
      return NEW;
    }
  } catch { /* no room for a second copy */ }
  for (const part of PARTS) localStorage.removeItem(NEW + part);
  return OLD;   // nothing moved, so Cairn goes on with the save it has and tries again next time
}

/** True for anything Cairn keeps in this browser, from this version or an older one. */
export const isCairns = (key: string) => key.startsWith("cairn") || key.startsWith("clarity");

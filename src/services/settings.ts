import { invoke } from "@tauri-apps/api/core";

/** The settings the frontend reads and writes, as camelCase over IPC. */
export type AppSettings = {
  journalDir: string | null;
  debounceMs: number;
  idleMs: number;
};

export function loadSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("settings_get");
}

export function saveSettings(settings: AppSettings): Promise<void> {
  return invoke<void>("settings_set", { settings });
}

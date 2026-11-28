import { invoke } from "@tauri-apps/api/core";

/** The journal operations the frontend needs, all behind Tauri commands. */
export type Journal = {
  pickFolder(): Promise<string | null>;
  readDay(date: string): Promise<string>;
  writeDay(date: string, content: string): Promise<void>;
  ensureDay(date: string): Promise<boolean>;
  listDays(): Promise<string[]>;
  normalizeLayout(): Promise<void>;
};

export function createJournal(): Journal {
  return {
    pickFolder() {
      return invoke<string | null>("journal_pick_folder");
    },
    readDay(date) {
      return invoke<string>("journal_read_day", { date });
    },
    writeDay(date, content) {
      return invoke<void>("journal_write_day", { date, content });
    },
    ensureDay(date) {
      return invoke<boolean>("journal_ensure_day", { date });
    },
    listDays() {
      return invoke<string[]>("journal_list_days");
    },
    normalizeLayout() {
      return invoke<void>("journal_normalize_layout");
    },
  };
}

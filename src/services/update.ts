import { invoke } from "@tauri-apps/api/core";

/**
 * Ask the backend to check the update endpoint and install a newer release.
 *
 * Resolves to `null` when this version is the newest one, or to the version it
 * installed. The backend verifies the signature before it installs.
 */
export function checkForUpdate(): Promise<string | null> {
  return invoke<string | null>("update_check_and_install");
}

/** Replace the running process with the installed build. It never resolves. */
export function restartApp(): Promise<void> {
  return invoke<void>("app_restart");
}

/** What the Settings row knows about the last update check. */
export type UpdateState =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "current" }
  | { phase: "installed"; version: string }
  | { phase: "failed"; reason: string };

/**
 * The one line the Settings row shows. An empty string means show nothing:
 * the row stays quiet until the first press. A failure names its reason and
 * never borrows the wording for a current app, because "Up to date." over a
 * failed request is the one lie this row must not tell.
 */
export function updateStatusLine(state: UpdateState): string {
  switch (state.phase) {
    case "idle":
      return "";
    case "checking":
      return "Checking for updates…";
    case "current":
      return "Up to date.";
    case "installed":
      return `Installed ${state.version}. Restarting.`;
    case "failed":
      return `Could not check: ${state.reason}`;
  }
}

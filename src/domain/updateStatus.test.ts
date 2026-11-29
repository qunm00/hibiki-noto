import { describe, expect, it } from "vitest";
import { updateStatusLine } from "./updateStatus";

describe("updateStatusLine", () => {
  it("says nothing before the first press", () => {
    expect(updateStatusLine({ phase: "idle" })).toBe("");
  });

  it("says what it is doing while it checks", () => {
    expect(updateStatusLine({ phase: "checking" })).toBe("Checking for updates…");
  });

  it("names the version it installed", () => {
    expect(updateStatusLine({ phase: "installed", version: "0.2.0" })).toBe(
      "Installed 0.2.0. Restarting.",
    );
  });

  it("reports a failure with its reason, and never as up to date", () => {
    const line = updateStatusLine({ phase: "failed", reason: "network unreachable" });
    expect(line).toBe("Could not check: network unreachable");
    expect(line).not.toContain("Up to date");
  });

  it("says the app is current only when the endpoint said so", () => {
    expect(updateStatusLine({ phase: "current" })).toBe("Up to date.");
  });
});

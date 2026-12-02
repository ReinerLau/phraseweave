import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const packageDir = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version?: unknown;
};

function commitCount(): number {
  try {
    const raw = execFileSync("git", ["rev-list", "--count", "HEAD"], {
      cwd: packageDir,
      encoding: "utf8",
    });
    const count = Number.parseInt(raw.trim(), 10);
    return Number.isFinite(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  }
}

function appVersion(): string {
  const base = typeof pkg.version === "string" ? pkg.version : "0.1.0";
  const [major = "0", minor = "1"] = base.split(".");
  return `${major}.${minor}.${commitCount()}`;
}

export const appVersionDefines = {
  __APP_VERSION__: JSON.stringify(appVersion()),
};

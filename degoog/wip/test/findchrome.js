// Finds a headless Chrome for the browser tests: CT_CHROME first, then the usual Linux paths, then Playwright's own download
// (chromium_headless_shell-* in ms-playwright: %LOCALAPPDATA% on Windows, ~/.cache on Linux, or PLAYWRIGHT_BROWSERS_PATH).
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
export const findChrome = (env = process.env, platform = process.platform, home = os.homedir(), usual = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/opt/pw-browsers/chromium"]) => {
  const root = env.PLAYWRIGHT_BROWSERS_PATH || (platform === "win32" ? path.join(env.LOCALAPPDATA || "", "ms-playwright") : path.join(home, ".cache/ms-playwright"));
  let shells = [];
  try { shells = fs.readdirSync(root).filter((d) => d.startsWith("chromium_headless_shell-")).map((d) => path.join(root, d, platform === "win32" ? "chrome-headless-shell-win64/chrome-headless-shell.exe" : "chrome-linux/headless_shell")); } catch {}
  return [env.CT_CHROME, ...usual, ...shells].find((c) => c && fs.existsSync(c));
};

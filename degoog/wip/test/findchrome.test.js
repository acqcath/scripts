// Task 336.1: aiwgo and imgcols failed on the Windows PC only because no Chrome was found; Playwright's own headless shell is found now.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { findChrome } from "./findchrome.js";
test("findChrome finds Playwright's headless shell on Windows and Linux, and CT_CHROME wins", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "fc-"));
  try {
    const win = path.join(d, "ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-win64/chrome-headless-shell.exe");
    fs.mkdirSync(path.dirname(win), { recursive: true }); fs.writeFileSync(win, "");
    expect(findChrome({ LOCALAPPDATA: d }, "win32", d, [])).toBe(win);
    const lin = path.join(d, ".cache/ms-playwright/chromium_headless_shell-9/chrome-linux/headless_shell");
    fs.mkdirSync(path.dirname(lin), { recursive: true }); fs.writeFileSync(lin, "");
    expect(findChrome({}, "linux", d, [])).toBe(lin);
    expect(findChrome({ CT_CHROME: win }, "linux", d, [])).toBe(win);
    expect(findChrome({ LOCALAPPDATA: path.join(d, "none") }, "win32", path.join(d, "none"), [])).toBeUndefined();
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

// Shared by tests that start other programs: on the Windows PC Bun's "python3" is the Microsoft Store stub,
// and file URLs / temp paths come back as '/C:/…' or with backslashes. Find these once here.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";

export const fromUrl = (rel, base) => fileURLToPath(new URL(rel, base)); // a real path on every OS (Windows: no '/C:/…')
export const fwd = (p) => p.replaceAll("\\", "/"); // for sh scripts and strings put inside code

let py;
export const python = () => {
  if (py !== undefined) return py;
  const names = process.platform === "win32" ? ["python3.exe", "python.exe"] : ["python3", "python"];
  const dirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const d of dirs) for (const n of names) {
    const f = path.join(d, n);
    if (/WindowsApps/i.test(f) || !fs.existsSync(f)) continue; // the Store stub only says "Python was not found"
    const r = spawnSync(f, ["-c", "print(1)"], { encoding: "utf8" });
    if (r.status === 0 && r.stdout.trim() === "1") return (py = f);
  }
  return (py = process.platform === "win32" ? "python" : "python3");
};

// A fake program (a script starting with "#!<bun>"): Windows can't run a shebang, nor spawn a .cmd, so there it is compiled to an .exe.
export const fakeExe = (file, body) => {
  if (process.platform !== "win32") { fs.writeFileSync(file, body, { mode: 0o755 }); return file; }
  fs.writeFileSync(`${file}.js`, body);
  const r = spawnSync(process.execPath, ["build", "--compile", `${file}.js`, "--outfile", `${file}.exe`], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`could not build ${file}.exe: ${r.stderr}${r.stdout}`);
  return `${file}.exe`;
};

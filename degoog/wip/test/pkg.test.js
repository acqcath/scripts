import { test, expect } from "bun:test";
import * as A from "../files/answers.js";
const now = Date.parse("2026-12-10T12:00:00Z");
test("package searches: registry or install command; ordinary words don't", () => {
  expect(A.pkgQuery("npm install react")).toEqual({ eco: "npm", n: "react", cmd: "npm install react", soft: false });
  expect(A.pkgQuery("yarn add @types/node").cmd).toBe("yarn add @types/node");
  expect(A.pkgQuery("pip install requests").eco).toBe("pypi");
  expect(A.pkgQuery("cargo add serde").cmd).toBe("cargo add serde");
  expect(A.pkgQuery("express npm")).toMatchObject({ eco: "npm", n: "express", soft: true });
  expect(A.pkgQuery("numpy python package")).toMatchObject({ eco: "pypi", soft: true });
  for (const q of ["npm run", "npm audit", "install npm", "what is npm", "pip boy", "forex pip", "milk crate", "crate training", "update npm", "pip install", "how to install npm on mac"]) expect(A.pkgQuery(q)).toBe(null);
});
test("package card: waiting, found, not found, no reply", () => {
  const pq = A.pkgQuery("npm react");
  expect(A.pkgAnswer(pq, undefined)).toMatchObject({ wait: true, value: "", cmd: "npm install react", label: "react · npm" });
  expect(A.pkgAnswer(pq, { p: { n: "react", v: "19.3.1", t: "2026-10-14T16:47:15Z", lic: "MIT", dl: 290415869, dlDays: 7, repo: "https://github.com/react/react" } }, now)).toMatchObject({ ok: true, value: "19.3.1", when: "released 8 weeks ago", lic: "MIT", dl: "290,415,869", dlK: "Weekly downloads" });
  expect(A.pkgAnswer(pq, { p: { nf: true } })).toMatchObject({ ok: false, value: "Not found" });
  expect(A.pkgAnswer(pq, null)).toMatchObject({ ok: false, value: "No reply" });
});
test("registry replies -> card data", async () => {
  const S = await import("../files/index.js");
  expect(S.pkgRepo({ url: "git+https://github.com/react/react.git" })).toBe("https://github.com/react/react");
  expect(S.pkgRepo("git@github.com:a/b.git")).toBe("https://github.com/a/b");
  expect(S.pkgRepo("javascript:alert(1)")).toBe("");
  expect(S.pkgFrom("npm", { name: "react", version: "19.3.1", license: "MIT" }, { search: { objects: [{ downloads: { weekly: 5 }, package: { name: "react", version: "19.3.1", date: "2026-10-14" } }] } })).toMatchObject({ v: "19.3.1", t: "2026-10-14", dl: 5, lic: "MIT" });
  expect(S.pkgFrom("pypi", { info: { name: "requests", version: "2.0", classifiers: ["License :: OSI Approved :: Apache Software License"], project_urls: { Source: "https://github.com/psf/requests" } }, urls: [] })).toMatchObject({ lic: "Apache Software", repo: "https://github.com/psf/requests" });
  expect(S.pkgFrom("crates", { crate: { name: "serde", default_version: "1.0.230", recent_downloads: 9 }, versions: [{ num: "1.0.230", license: "MIT OR Apache-2.0", created_at: "2026-12-08" }] })).toMatchObject({ v: "1.0.230", dlDays: 90, lic: "MIT OR Apache-2.0" });
});

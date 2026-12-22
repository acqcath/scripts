// 2026-12-22 updateIssue: the self-check's DOI row asked Crossref, which degoog stopped using in v121 (server/08
// doiHostAsk follows doi.org's redirect), so a Crossref timeout showed a FAIL while nothing degoog uses was down.
// The row must check the route the server really uses, with one retry.
import { test, expect } from "bun:test";
import fs from "node:fs";
const CHECK = fs.readFileSync(new URL("../files/ctcheck.js", import.meta.url), "utf8");
const SRV = fs.readFileSync(new URL("../files/server/08-vision.js", import.meta.url), "utf8");
test("self-check DOI row checks doi.org (the server's route), not Crossref", () => {
  expect(SRV).not.toContain("api.crossref.org/prefixes");
  expect(CHECK).not.toContain("api.crossref.org/prefixes");
  expect(CHECK).toMatch(/fetch\("https:\/\/doi\.org\/10\.\d+\/[^"]+", \{ redirect: "manual"/);
  expect(CHECK).toMatch(/for \(let i = 0; i < 2 && !doiOk; i\+\+\)/);
  expect(CHECK).toContain('row("DOI publisher sites (doi.org)"');
});

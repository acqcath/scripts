// v195 shadow probe for the top box lookup ladder (server/15-ladder.js); made-up pages only
import { test, expect } from "bun:test";
const S = await import("../files/index.js");
test("ladder: sign test", () => {
  expect(S.ladSign(0, 0)).toBe(null);
  expect(S.ladSign(5, 0)).toBe(0.0313);
  expect(S.ladSign(3, 3)).toBe(0.6563);
});
test("ladder: robot-check pages count as blocked", () => {
  expect(S.ladBlocked(403, "<title>Zorblax Widget</title>", "Zorblax Widget 3000")).toBe(true);
  expect(S.ladBlocked(200, "<title>Robot Check</title><p>are you human</p>", "Zorblax Widget 3000 review")).toBe(true);
  expect(S.ladBlocked(200, "<title>Zorblax Widget 3000 | Quillmart</title>", "Zorblax Widget 3000 review")).toBe(false);
});
test("ladder: page text skips nav/scripts, keeps the article", () => {
  const t = S.ladText("<body><nav>Home Shop</nav><script>x=1</script><article><h1>Zorblax</h1><p>The Zorblax weighs 4 kg.</p></article><footer>c</footer></body>");
  expect(t).toContain("weighs 4 kg"); expect(t).not.toContain("Home Shop"); expect(t).not.toContain("x=1");
});

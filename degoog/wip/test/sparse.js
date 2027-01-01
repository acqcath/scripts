// A task worktree checks out only /degoog/, so files above wip (cleanup/...) are absent there: tests about them skip.
import fs from "node:fs";
import path from "node:path";
export const absentAboveWip = (wip, rel) => {
  const m = /^(?:\.\.\/){2}([^/]+)\//.exec(rel);
  return !!m && !fs.existsSync(path.join(wip, "..", "..", m[1]));
};

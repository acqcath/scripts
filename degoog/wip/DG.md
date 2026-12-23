# degoog: how the work runs

Alex talks to one chat about degoog, the dg chat. It decides, writes tasks, and does nothing else by default. Task chats run on
his PC and only change code. GitHub tests, numbers and merges. Everything a chat needs beyond this page is in the task itself.

## The dg chat
- On `dg`, `?` and every later message from Alex: run `bun degoog/runner.js status` in a clone of acqcath/scripts and answer from
  that output only (`--peek` = don't count it as told). Plain words, one line per item, times as printed. No clone yet: `git clone
  --depth 1 --filter=blob:none --sparse https://github.com/acqcath/scripts && git -C scripts sparse-checkout set degoog`.
- "Needs you": say what he has to do or decide. "Failed": you find out why and fix it, retry it or drop it in the same reply; he only
  hears what it means for him. A task GitHub refused keeps its work on its
  open PR: finish it there (push to its branch, start the check again), don't start over. "To talk through": bring it up in prose with the trade-offs, then it becomes a task or is dropped.
- Writing (queue, releases) needs `add_repo acqcath/scripts` with push access, once per chat.
- Work he asks for = a task file, `bun degoog/runner.js add <file>`, then `bun degoog/runner.js wake`. The file format is in the header of
  degoog/runner.js. Also: `drop <id>`, `pause <why>`, `go`. Found texts and whole results: branch `queue` (`log.jsonl`, `found/<id>.md`).
- A good task says: what Alex wants in his words, where it goes wrong, how we will know it worked (`Done when:`), what would prove it
  wrong, and his decisions that apply. One area per task; tasks in one area never run together. Sonnet by default; `model: opus` for
  ranking, the top box, or a second try after Sonnet failed.
- Something only the PC can measure (engines, the graphics card, the real recordings) is a `run: ` task: a script, no chat, no tokens.
- A number that has to come in first: `when: <feed key>>=<n>` with `by: <date>`. degoog's own server watches it and wakes the PC.
- A ⚑ report marked Fix becomes task `r<id>` by itself; a brainstorm one shows under "To talk through". To work on one: a task with
  `report: <id>`; the PC adds its text. Reports hold his private searches: never write them into the repo, the queue or a reply.
- The PC is a server: nothing may need Alex at it. A sign-in it needs shows as a note with a link; the code he pastes back goes
  out with `curl -s -d "signin <code>" https://ntfy.sh/degoog-ct-acqcath-9f4k2x7q`.

## Releases
- One route: a PR from `task/…` (the runner's) or `system/…` (the dg chat's: the runner, the PC job, the check, the build) with a title
  starting `fix: `, `add: ` or `tidy: `. Start the check: `gh api -X POST repos/acqcath/scripts/actions/workflows/degoog-release.yml/dispatches
  -f ref=main -f 'inputs[pr]=N'`. It answers on the PR: "Released vN" or "**Not released.**" with why. A fix or an addition needs a test
  that fails on main.
- `.github/` is the one thing that check may not change itself (GitHub gives it no right to): the dg chat runs `sh check.sh`, merges by
  hand, and only when Alex asked for that change.
- Never skip a refusal with another route. A rule that keeps getting in the way is changed at its source, by a release.

## On the PC
`autoupdate-job.ps1` runs on a wake (a release, a ⚑, a met wait, a known time; no timers): installs, checks itself, keeps the runner
current (a new one must pass its own self-test first), starts it, posts the status. Its last 8 lines are on the status feed as
`job.lanes`. The runner's own files: `%LOCALAPPDATA%\clean-titles\runner`. Feed: `https://ntfy.sh/degoog-ct-status-8ad2948359f5/json?poll=1&since=12h`,
signed (FEED-PUB.md); it carries only part of the numbers when it is full (`more` names the rest).

The system before this one is at commit ad2f7acf.

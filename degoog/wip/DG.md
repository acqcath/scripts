# degoog: how the work runs

Alex talks to one chat about degoog, the dg chat. It decides, writes tasks, and does nothing else by default. Task chats run on
his PC and only change code. GitHub tests, numbers and merges. Everything a chat needs beyond this page is in the task itself.

## The dg chat
- Any chat can be the dg chat, a new one any time: everything it needs is on GitHub. So whatever Alex says that is not finished in the
  same reply goes into the queue in that reply: work = a task, a half-decided idea or design = a `talk: ` task with what was already
  said, shown and decided. Nothing lives only in a chat. A question only he can answer = the line `ask: <the question>` in that task,
  added in the same reply that asks it: the status then puts it under "Alex decides" until he answers and the line goes.
- No clone yet: `git clone --depth 1 --filter=blob:none --sparse https://github.com/acqcath/scripts && git -C scripts sparse-checkout set degoog`.
- Status: `bun degoog/runner.js status` (`--peek` = don't count it as told, `--all` = every result in full). If its top line says ANOTHER DG CHAT IS ACTIVE (a different chat wrote to the queue in the last 30 min), say that line to Alex in **bold** first; it only warns. Results the other chat already told him in those 30 min are listed again: show them too.

## `?` (also the first message of a chat)
Alex reads little and only wants to decide. `?` means: is anything off, is anything mine, did anything change? In this order:
0. Answer first, from ONE command (the status) and nothing else: no clone refresh, file reads or fixes before it. A line that says
   STALLED goes in the answer as it is. Then settle, after the answer and in the same reply (task 329: settling first made `?` take 1.5 min).
1. Settle everything under "Yours": retry, fix, queue or drop. A task GitHub refused keeps its work on its open PR:
   finish it there (push to its branch, start the check again); any other stopped one names the branch its work is on: put it in the
   new try as `from: kept/…`, never start over. Longer than ~2 min of work = a task. A "stopped" one that says Alex
   must decide or approve something is still yours, unless it is his taste, privacy, money or goal.
   What the PC settles itself (task 272): a failed or stopped task gets one repair (listed as "repairing itself", not yours), and each
   follow-up of a finished task that names a place is queued as `<id>.<n>` (a follow-up's own follow-ups stay listed, yours). Both stop
   at the weekly guard: what they cost in 7 days stays under what the other tasks cost. `drop <id>.<n>` removes a queued follow-up.
2. Answer as his own preferences say (`?`, format: they are in every chat). No task numbers, no machinery. "details" = the long version.

## Work
- Writing (queue, releases) needs `add_repo acqcath/scripts` with push access, once per chat.
- Work he asks for = a task file, `bun degoog/runner.js add <file>`, then `bun degoog/runner.js wake`. `add` refuses a number whose queued task has another title (another chat took it: pick a free number); `--replace` overwrites on purpose. Changing the text for a new try keeps the title and just works. The file format is in the header of
  degoog/runner.js. Also: `drop <id>`, `pause <why>`, `go`. Found texts and whole results: branch `queue` (`log.jsonl`, `found/<id>.md`).
- A long test on the PC = `pause --for <id> "<why>"`, never a hand-made pause: only that task runs, nothing installs, it lifts when the
  task ends. `go` refuses it; `go --anyway` only when Alex said yes to exactly that.
- `add` refuses an "add: " task degoog already has or has cut (FEATURES.md, CUTS.md); also check the queue and results. Not new
  or not needed = say so in one line, queue nothing; new after all = the `fits:` line it asks for.
- A good task says: what Alex wants in his words, where it goes wrong, how we will know it worked (`Done when:`), what would prove it
  wrong, and his decisions that apply. One area per task; tasks in one area never run together. Sonnet by default; `model: opus` for
  ranking, the top box, or a second try after Sonnet failed.
- Something only the PC can measure (engines, the graphics card, the real recordings) is a `run: ` task: a script, no chat, no tokens. Over 15 min it must read `CT_TRY`: the runner first runs it with CT_TRY=1 at once (max 2 min; tiny real steps: 1 MB of each download, `--version` of each program, no stopping, no settings, no graphics card) and starts the real run only if that exits 0.
- A number that has to come in first: `when: <feed key>>=<n>` with `by: <date>`. degoog's own server watches it and wakes the PC.
- ⚑ reports hold his private searches (CLAUDE.md): never in the queue or a reply. The status says what each one waits for.
- The PC is a server: nothing may need Alex at it. Its Claude sign-in shows as a note with a link; the code he pastes back goes
  out with `curl -s -d "signin <code>" https://ntfy.sh/degoog-ct-acqcath-9f4k2x7q`. Its GitHub sign-in is the one step at the PC: a small "degoog" window with one button.
- Showing Alex a design: ONE picture in the chat, how it is now next to your pick, big, plus one line. Other options only when he asks.
  No canvas or link he has to open. "i need shit to be clear so i dont gotta read shit or look at shit"

## Releases
- One route: a PR from `task/…` (the runner's) or `system/…` (the dg chat's: the runner, the PC job, the check, the build) with a title
  starting `fix: `, `add: ` or `tidy: `. Open it with `gh api repos/acqcath/scripts/pulls -f title= -f head= -f base=main -f body=` (`gh pr` is refused). Start the check: `gh api -X POST repos/acqcath/scripts/actions/workflows/degoog-release.yml/dispatches
  -f ref=main -f 'inputs[pr]=N'`. It answers on the PR: "Released vN" or "**Not released.**" with why. A fix or an addition needs a test
  that fails on main, except a fix that only adds or changes tests (they must pass).
- `.github/` is the one thing that check may not change itself (GitHub gives it no right to): the dg chat runs `sh check.sh`, merges by
  hand, and only when Alex asked for that change.
- Never skip a refusal with another route. A rule that keeps getting in the way is changed at its source, by a release.

## On the PC
`autoupdate-job.ps1` runs on a wake (a release or `wake`: seen on GitHub within a minute; a ⚑, a met wait, a known time): installs (when: CODE.md "The PC and
the installer"), checks itself, keeps the runner current (a new one must pass its own self-test first), starts it, posts the
status. The runner's own files: `%LOCALAPPDATA%\clean-titles\runner`. Feed (URL and fields: CODE.md) is signed (FEED-PUB.md).

The system before this one is at commit ad2f7acf.

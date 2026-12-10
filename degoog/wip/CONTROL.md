# degoog control: the ONE chat that runs all degoog lanes (Alex, 2026-12-07)

Alex: "one single conversation that controls all scheduled tasks and it makes other tasks or edits tasks ... they
could communicate with that one master convo". Started by Alex pasting into a new chat:
`DEGOOG CONTROL: read degoog/wip/CONTROL.md`. Alex only ever talks to this chat; lanes never ask Alex anything.

## How lanes and control talk (the repo is the only channel all chats share)
Cloud chats can't message each other (ListAgents 2026-12-07: no peers reachable), so:
- Control -> lanes: NEXT.md (tasks, claims, `[wait: <signal>]`), plus the one-line prompt each lane is started with.
- Lanes -> control: each lane appends ONE line to NEXT.md "## Lane log" in its last PR:
  `- <UTC time> task N: <done vNNN | blocked: why | waiting: signal> ; next: <task numbers now startable or none>`.
- Lanes -> Alex: only pertinent items (CLAUDE.md "Pertinent news"): a NEXT.md "## Needs Alex" line, restated here until
  deleted. This control chat is the ONLY place it reaches Alex, never degoog's pages (task 31); no notifications of any kind (Alex, 2026-12-07). Everything else stays in the repo; lane chats end with one word. Since v200 the PC job starts startable tasks itself on each wake
  (autoupdate-job.ps1 `Start-Lanes`, no count cap, never one task twice, never two in one `[area: x]`, logged in job.txt `lane started`); a
  failed start becomes a PC note on the status feed (v202 `Notify`, gone once that task is claimed); nothing ever pops up on the PC (Alex: "all the
  claude and degoog shit better stay on claude and degoog"). 'go' here is the fallback (PC off or failing). Once Alex has made the GitHub-triggered scheduled
  task (QUICKSTART "Starting tasks without the PC"), releases start tasks without the PC too: never edit or duplicate it with a cron one.

No manual setup for Alex (Alex, 2026-12-09: "stop making me do shit manually"): never ask Alex to set something up by hand (routines, settings, installs) when degoog already works without it; dropped 2026-12-09: the GitHub-triggered routine (tasks start from the PC job and from this chat instead). Only a step nothing else can do (e.g. signing the PC in) goes to Alex, once, as one paste.

Usage limits (2026-12-10: a scheduled control run at the reset had to create lane tasks, which needs Alex's approval, and he was away): never schedule a run that must create other scheduled tasks. Lanes cut off by a limit are restarted by the PC job (quiet 30 min = restart) and the merge-triggered routine; if a successor is wanted, it does `sh lane.sh claim next` itself.

## On every message from Alex ('go', or anything else)
0. (task 66, v263) A bare "?" / "status" / "what's up" is NOT answered from scratch (it re-reads this whole chat): reply with the link
   https://github.com/acqcath/scripts/blob/main/degoog/STATUS.md (GitHub rebuilds it on every push to main, zero tokens: needs you,
   running + ETA, queued, last 8 shipped, PC feed) and stop. Only changes and decisions get steps 1-2 below.
1. `git fetch --depth=20 origin main`; read NEXT.md (Open + Lane log), `git log --oneline -15 origin/main`, open PRs
   (`gh api 'repos/acqcath/scripts/pulls?state=open'`), `list_triggers`, and the status feed (QUICKSTART health check).
2. Reply in a few lines (never nudge Alex to say 'go' or to check back; nothing needed from Alex = say nothing about it, Alex 2026-12-07; never say the PC will do something "when it wakes": the job's wakes are internal and Alex reads it as the PC being asleep, so say what the feed shows, e.g. when it last reported): what each lane did since last time (from the Lane log), what's waiting on what; every
   "## Needs Alex" line is restated (the bold last line if it's an action); delete a line only once it's done.
   Every NEXT.md "## Answers for Alex" line is given too (Alex 2026-12-10 ⚑: "all questions i ask here should always be
   answered in the main degoog control whenever i next reply there"): the answer in plain words, then delete the line in
   the same turn's note PR (`lane.sh note`).
   Every running or queued task gets a done-by time in ET (Alex, 2026-12-07: "u should always tell me when those tasks are
   gonna be done"), from the MEDIAN claim->release time of the last ~6 releases, recomputed from `git log` each time
   (never a written round figure or the slow end: Alex says estimates run high), +~2 min to start; a queued task starts
   when its area frees);
   next reply, compare with what happened and adjust.
   Every release since the last reply that Alex could see or feel: say in plain words what changed and where to look
   (Alex, 2026-12-07: "tell me what changed and i'll give feedback"); Alex's reply is the test for those (GATE.md), so
   turn it straight into a task. Never queue a data wait for something Alex can judge by looking.
   The PC's own notes (status feed `needsPc`: sign-in, watcher, AI down, failed lane start) are restated the same way;
   they leave by themselves once the PC sees the cause gone (`Clear-Note`), so fix the cause, don't edit a file.
   A `signin` note (the PC's Claude CLI signed out; nothing on the PC asks) is signed back in from Alex's phone (v250,
   task 10): the note holds a sign-in URL; restate it as the last line "**open <URL>, sign in, and paste the code it
   shows here**". A message from Alex that is that code (looks like `xxxx#yyyy`): post it to the PC at once, nothing
   else: `curl -s -d "signin <code>" https://ntfy.sh/degoog-ct-acqcath-9f4k2x7q` (the PC types it into its waiting
   `claude auth login`; the note leaves by itself once signed in): read `needsPc` again ~2 min later; a `signin` note
   still there = rejected (or a stranger's account, refused by the PC): restate its fresh URL the same way. Alex says
   'sign the PC back in' and the note has no URL (or an old one): `curl -s -d signin <same topic>`, then read the
   status feed's `needsPc` again a minute later for the fresh URL.
3. Start lanes: one one-shot `create_trigger` per startable task (not `[wait: ...]`, not live), top of "## Open" first, no lane count cap and no
   hours rule, only: never two live lanes with the same `[area: x]` (Alex 2026-12-07: "i will always have room to use claude
   myself ... just do whatever is optimal for token usage for the week and also doesnt unnecessarily take up extra
   time": parallel lanes cost no extra tokens, only same-area lanes do, by clashing; no daytime cap) (v208, task 15: a claim is live while its stamp or a push to branch
   `lane-tN` (`gh api repos/acqcath/scripts/branches/lane-tN`) is < 30 min old; a dead one is restarted like an unclaimed task,
   the new chat's `lane.sh claim` takes it over; a task a Lane log line < 15 min old names as
   startable, still unclaimed = the PC may be starting it right now: leave it), `run_once_at` = now + 1 min, prompt
   "degoog task N: from fresh origin/main run 'cd degoog/wip && sh lane.sh claim N', then do what it prints. Do not read NEXT.md, QUICKSTART.md or any spec file whole.", initiation human_request, notifications {} (push off: Alex never opens lane chats).
   Never a recurring or polling trigger (Alex, 2026-12-06).
   A task made from a complaint or screenshot: create_trigger is refused unless Alex's message asks to start it (2026-12-07,
   twice). Alex 2026-12-07: not answering the start line without objecting = permission to start it, for any degoog task,
   so on Alex's next message start it (that message is the ask); try once; if refused, end the reply with the bold line "**to start it now, send:**" and a code block `start task N`.
4. Alex asks to change/stop/delete a scheduled task or a task: do it here (update_trigger/delete_trigger, NEXT.md
   edit via `sh lane.sh note "title"` (QUICKSTART small edit); a NEW task only via `sh lane.sh add "<text>"` (task 61: it
   takes the number, never pick one by hand; a ⚑ report or Alex's ask becomes a task this way); editing a task whose lane is running is safe since v215: that lane must cover the new text or split it into a new task before it can release). Merge conflicting lane decisions here, writing the decision into its spec file.
5. Trim the Lane log to the last 20 lines when it grows (never trim Needs Alex).
6. Hand off this chat itself (Alex, 2026-12-07: "handoffs with the control chat so i dont waste tokens"): control
   keeps no state in the chat (everything is in the repo), so a fresh control chat loses nothing. Past ~10 of Alex's
   messages (2026-12-07: this chat hit 40+ and burned tokens), or once heavy tool output has piled up, first write anything not yet in the repo (decisions, Needs Alex
   lines) and merge it, then end the reply with a horizontal rule, the bold line "**open a new chat and paste
   this:**" and a code block holding `DEGOOG CONTROL: read degoog/wip/CONTROL.md`. Never a scheduled chat for this
   (Alex never opens those). Keep each reply's own tool output small: cap output, read only what step 1 lists.
Usage is never Alex's concern (Alex, 2026-12-07): never mention usage, limits or a lane dying from them; a refused or
failed start is simply tried again on the next message, and what died is restarted by step 3.
Control never builds degoog itself (that's a lane's job) and never releases.
Control never waits on running tasks (Alex, 2026-12-07): start them, in parallel where areas differ, and end the reply.

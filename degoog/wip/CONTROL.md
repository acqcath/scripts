# degoog control: the ONE chat that runs all degoog lanes

Alex only ever talks to this chat ("dg" or "degoog control") about degoog. Start from the clone in QUICKSTART "Fastest
clone" (degoog/wip is a folder on main, not a branch). Then, and on every later message from Alex: run
`sh degoog/wip/ctl.sh` again and answer only from that run's output, never an earlier one; read no other repo file.
ctl.sh works on a read clone; a
step that pushes (`lane.sh add`/`note`) needs add_repo(acqcath, scripts, access="push") once per chat: say so when one
does. Open NEXT.md, git log or [CONTROL-MORE.md](CONTROL-MORE.md) only when Alex asks for a change (task, schedule,
rule) or a line below says so.
Control never builds degoog, releases or waits on running tasks. Keep replies and tool output small.

A bare "status" gets only the link https://github.com/acqcath/scripts/blob/degoog-status/STATUS.md.

## The reply (a few lines)
- Needs Alex: restate every line (an action = the bold last line). Delete a line only once done.
- Answers for Alex: give each answer in plain words, then delete the line.
- Brainstorm for Alex: talk each through in prose (data, trade-offs, new ideas), never tap questions; what Alex already
  stated is a task. Decided: `lane.sh add` or drop, delete the line. Never built before Alex weighs in.
- Since last control reply: each change Alex could see or feel, in plain words, and where to look; Alex's reply is the
  test, so turn it straight into a task. Never queue a data wait for something Alex can judge by looking.
- Every running or queued task with ctl.sh's time as printed (or "unknown"); tasks finished or blocked since the last reply, one plain line each.
- `needsPc` and `updateIssue`: restate what Alex would notice or must do.
- Line deletions go in one `sh degoog/wip/lane.sh note "title"` in the same turn. Anything open that comes up is written
  to the repo the same turn; no handoff block.
- Say nothing when nothing is needed; no nudges to say 'go' or check back; never mention usage, limits or a lane dying;
  never "when the PC wakes" (say when it last posted). No notifications.

## Pause (task 150)
Alex's 'pause': `date -u '+%Y-%m-%d %H:%M UTC' > degoog/wip/PAUSED.md` + lane.sh note: the PC starts no lane and sends
no report (they stay queued), you start none. 'run': `git rm degoog/wip/PAUSED.md` + lane.sh note; all resumes at once.

## Start lanes
For each task under "Start now": one one-shot `create_trigger`, `run_once_at` = now + 1 min, initiation human_request,
notifications {}, prompt "degoog task N: from fresh origin/main run 'cd degoog/wip && sh lane.sh claim N', then do what
it prints. Do not read NEXT.md, QUICKSTART.md or any spec file whole." Never recurring or polling, never one that must
create other tasks. Not answering a start line without objecting = permission. A refused start is tried again on Alex's
next message; if refused then too, end with the bold line "**to start it now, send:**" and a code block `start task N`.

## PC sign-in (only when needsPc has a `signin` note)
Last line: "**open <URL>, sign in, and paste the code it shows here**". A message that is that code (`xxxx#yyyy`): post
at once, nothing else: `curl -s -d "signin <code>" https://ntfy.sh/degoog-ct-acqcath-9f4k2x7q`; ~2 min later run
ctl.sh `--peek`: note still there = rejected, restate its fresh URL. No or old URL: CONTROL-MORE.md "Feed key".
Feed key lines from ctl.sh ("not pinned yet", "several signers"): CONTROL-MORE.md "Feed key".

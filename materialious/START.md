# Materialious work: start here ("continue materialious")

The product is already good. This is UI polish and speed on top of stock Materialious, never a fork. Alex talks in one chat; everything happens there.
Lighter than degoog on purpose: no runner, no task chats, no release check. A change here is live the moment its file is saved.

## Every time
1. Read this, SPEC.md (his decisions) and NOTES.md (what works, dead ends, testing traps).
2. Order of tools: a built-in Materialious setting, then clean.css, then clean.js, then nginx. Check upstream first (github.com/Materialious/Materialious): it may already have it.
3. Edit and test here (NOTES.md "Testing without the PC"), PR, merge. The PC installs `clean-layer/` from main by itself within a few minutes: degoog's job does it (Sync-Materialious in degoog/autoupdate-job.ps1, no tokens, nothing for him to run). Check: the status feed's job.lanes says `materialious: installed` or why not.
   PC reachable: edit there with device tools: C:\Users\Alex\Materialious\clean-layer\assets\ (clean.css, clean.js) is served uncached, so it is live on reload. nginx\default.conf needs his reload command: `podman exec materialious-clean-layer nginx -s reload`.
4. Test in the PC app's browser pane on http://127.0.0.1:3011, video pages only through test-page.js (muted; he hears his PC), tab closed when done. Look at the result at 1280, 375 and as a 560x315 embed.
5. Same turn: PR, merge. Didn't help = undone before the next try.
6. Small undoable look changes: just do them and show one before/after picture. Big ones: picture first.
7. His complaints and ideas go into Tasks below the same turn, in his words; done = removed here, decision in SPEC.md.

## State (2026-12-29: 1.19.21 is still the newest upstream)
His PC runs 1.19.21 (seen 2026-12-27; it was already there, what updated it is not known) + clean layer. Newest on main: long channel names no longer push a video card's menu button off the edge. The card fix is seen working on his PC (20 cards). On trial: that the floating button is gone in his Zen.

## Tasks (best first)
1. DESIGN, moved to its own chat 2026-12-27 (he asked for a handoff; "/mt design" starts it): the watch page under the video.
   - Where it stands: shown 2026-12-26 and 2026-12-27 without an answer; shown again 2026-12-29 (/mt chat) with everything below tested. Not approved, not rejected. An open brainstorm in prose, no tapped questions.
   - The pick: no boxes; the first two lines of the description always visible, "more" opens the rest; long comments cut at four lines with "more"; plain icons instead of filled buttons; one centred column; clicking the title copies the YouTube link. The tension: an open description pushes the comments down, a closed one hides it.
   - Leftover ideas and what is out: SPEC.md "Old layout ideas". His words on the description box: SPEC.md "Description".
   - Draft code: branch `materialious-layout` (clean.css and clean.js only). Main merged in 2026-12-29. Picture: load test-page.js in the PC pane, open a real video at 1280 wide, screenshot, add the draft's css, screenshot again.
   - Checked 2026-12-29 on dQw4w9WgXcQ in the pane: no sideways overflow at 1280 or 375 (the 7 px did not come back), loading placeholder has no box, a click opens the description and a long comment, a title click hands over the YouTube link. Recommended cards keep their box (his 2026-12-27 decision on cards). Opening that description pushes the comments 1504 px down, closed it costs them nothing.
   - Trimmed after he asked for a YouTube comparison (2026-12-29, two pictures sent, waiting for his word; on the branch): 20 px title, likes as text in the views line, no sleep timer or share, sort beside the comment count, recommended videos with the picture on the left (9 on a 900 px screen instead of 3). Kept: left menu (Subscriptions stays one click). The likes line's script and the trim at 375, in theatre mode, with a playlist, chapters or transcript open are untested. The cards change goes past his 2026-12-27 "today looks fine", so only with his yes.
   - Left: his go. Not built: the Transcript tab (the app's own transcript button works).
2. (Recheck on 1.19.21 done 2026-12-27: comments, tab names, arrow keys, player row, cards at 1280 and 375, embed at 560x315. A seek bar drag moved to the right spot; that the picture follows was not seen, the target was past the first minute, see 4.)
3. UI: go through home, subscriptions, search, playlists, history and settings at 1280 and 375. PARKED by him 2026-12-27 after the first picture (search page, today next to the pick): "today loooks fine lets revise later". Nothing built; don't bring it up again until he does. The pick: no box around cards, rounded pictures, the eye button (mark as watched) only on hover where there is a mouse. Same on every page that lists videos. Its css:
   `article.item-select.border { border: 0 !important; background: none !important; box-shadow: none !important; } .item-select .thumbnail-image { border-radius: 10px; overflow: hidden; } .item-select .thumbnail-details { padding: .5rem 0 .75rem !important; } @media (hover: hover) { .item-select .thumbnail-image button.chip { opacity: 0; transition: opacity .15s; } .item-select:hover .thumbnail-image button.chip, .item-select .thumbnail-image button.chip:focus-visible { opacity: 1; } }`
   Not looked at yet: 375, settings, history, playlists with content. Seen: YouTube mixes in search have no picture.
4. (Waits for a Materialious update: a better token means getting past YouTube's bot check, which is not built here. Reload retries are dropped, NOTES.md "Hang recovery".) Videos stop after about a minute, he now sees it often ("any time i start a new video"). Cause known, 1.19.21 does not fix it (NOTES.md "Same hang"). With each new Materialious version: check whether its token or stream code changed, and retest. No workaround past YouTube's bot check, no YouTube player.
5. TikTok boxes on other sites say "Player error" in his Zen. That is TikTok's player, not ours. Only look if he brings it up.

## Model
Opus 5.6 for task 1 and player bugs; Sonnet 5.6 for 2 to 5, switching up only if it fails at something.

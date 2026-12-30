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
His PC runs 1.19.21 (seen 2026-12-27; it was already there, what updated it is not known) + clean layer. Newest on main: long channel names no longer push a video card's menu button off the edge. The card fix is seen working on his PC (20 cards). On trial: that the floating button is gone in his Zen; the speed slider in the player bar.

## Tasks (best first)
1. Watch page: LIVE since 2026-12-29 and kept by him the same day ("yup seems good"). Going back = revert that merge. Not built: a Transcript tab (the app's own transcript button works). Not tried: a real playlist and a video with chapters (only a copied playlist box).
   - DESIGN COMPLETE 2026-12-30, waits only for his yes to build: player bar (`design-demo.html`; its captions part is out, see the end of the design rounds in SPEC.md), likes and views as icons, comments, captions that size themselves, side column switch. The two OPEN entries below are history.
   - OPEN, design first (2026-12-29): his words: "likes hould be more prominent with icon (on vidoe no comments)", "i dont want the ... get rid of that shit. we need ti figure something else out for tose things.", "nah u dont gotta build those rn lets figure out designs first". Shown: A (pick) = theatre mode in the player bar, transcript and save on top of the opened description; B = all three in the player bar; C = all three beside the likes while pointed at. Likes in all: 24 px thumb and 16 px count at the end of the channel line. Nothing merged. Branch mt-likes holds the likes (first commit, tested at 1280 and 375) and A (second commit: .video-actions and .video-actions-row still need position: static, and the two buttons need checking at 375).
   - OPEN, design first, comments (2026-12-29): "maybe we dont need a thing saying replies,. it could be cleanly represented just like the likes icon and the whole comment layyerout can be made cleaner due to this". Shown: 1 = bubble icon and number after the likes, same place; 2 (pick) = likes and bubble beside the name and age, so a comment is two lines (44 px instead of about 64 for a one-line comment). Open replies: the bubble turns purple. Icon: chat_bubble, it is in the app's font. Css of 2: `.comment-info{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:14px}`, author 1/1, actions 1/2, text 2/1/3/3. Needs a wrap under the name on phones.
2. (Recheck on 1.19.21 done 2026-12-27: comments, tab names, arrow keys, player row, cards at 1280 and 375, embed at 560x315. A seek bar drag moved to the right spot; that the picture follows was not seen, the target was past the first minute, see 4.)
3. UI: go through home, subscriptions, search, playlists, history and settings at 1280 and 375. PARKED by him 2026-12-27 after the first picture (search page, today next to the pick): "today loooks fine lets revise later". Nothing built; don't bring it up again until he does. The pick: no box around cards, rounded pictures, the eye button (mark as watched) only on hover where there is a mouse. Same on every page that lists videos. Its css:
   `article.item-select.border { border: 0 !important; background: none !important; box-shadow: none !important; } .item-select .thumbnail-image { border-radius: 10px; overflow: hidden; } .item-select .thumbnail-details { padding: .5rem 0 .75rem !important; } @media (hover: hover) { .item-select .thumbnail-image button.chip { opacity: 0; transition: opacity .15s; } .item-select:hover .thumbnail-image button.chip, .item-select .thumbnail-image button.chip:focus-visible { opacity: 1; } }`
   Not looked at yet: 375, settings, history, playlists with content. Seen: YouTube mixes in search have no picture.
4. (Waits for a Materialious update: a better token means getting past YouTube's bot check, which is not built here. Reload retries are dropped, NOTES.md "Hang recovery".) Videos stop after about a minute, he now sees it often ("any time i start a new video"). Cause known, 1.19.21 does not fix it (NOTES.md "Same hang"). With each new Materialious version: check whether its token or stream code changed, and retest. No workaround past YouTube's bot check, no YouTube player.
5. TikTok boxes on other sites say "Player error" in his Zen. That is TikTok's player, not ours. Only look if he brings it up.

## Model
Opus 5.6 for task 1 and player bugs; Sonnet 5.6 for 2 to 5, switching up only if it fails at something.

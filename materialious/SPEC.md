# Materialious: Alex's decisions

- Route (2026-12-25): asked "YouTube refused every WARP address we tried. May Materialious reach YouTube from your home address instead?", he chose "Yes, home address". degoog stays on WARP.
- Design: dark, consistent with degoog (degoog/wip/SPEC.md), no layout shift while loading, lightweight, built-in Materialious settings before custom code, keep what already works well.
- Theme (2026-12-25): the app's built-in Catppuccin Mocha, degoog's theme, with #585b70 instead of its cyan for --secondary-container; Dark Reader off on this site. Only colours change. He saw the picture and answered: "idk why theres so much shit u need to ask. ur giving me room to make mistakes and i dont like that. esp since im never reading ts carefully tbh", so it was built without a separate go.
- Route settled the same day: home address, no option offered.
- Big looks change only after he sees one labeled picture (today next to the pick, plus one line) and says go.
- Player controls (2026-12-26), on a screenshot of an embedded player: "lowk wish this looked less fuckinga nnoying". Built: bare icons on a soft fade, a 4 px seek bar with a round handle, no filled boxes; the clock and the "hide controls" eye are gone. Same on the watch page, phone and embeds.
- Way of working (2026-12-26): "can we just  do a materialous handoff and start wokring on this like we're working ith degoog for a bit. the thing  is already quitre polished as a product so its mstly ui and performance improvements". See START.md.
- Comments (2026-12-26): "comments should not be only 12, thers clealrymore so numbers is inaccurate. also which the coments loaded only when uscrolled down olike youtube to save load time but also to keep comments instantly visible without having to click shit". Built: exact totals, K/M likes, fetched at the first scroll, more load on the way down, no inner scroll box, no button to press.
- Description (2026-12-26, open): "maybe the descritpin box could be cleaner so it makes more visual sense without being boxy. but wee have to thinik about that brainstorm". Nothing built until he picks.
- Tab names (2026-12-26): "make it show the name f the thing not just materialous like always". Built: channel, playlist, search and page names.
- Arrow keys (2026-12-26): "whenever i arrow key back it pauses twiceit has this weird rubbberband kinda lag. fix all bugs just in gneral make sure everythig runs somooth ly and as fast as posisble". Built: 5 s jumps like YouTube, no pause; the seek bar jumps once, on release.
- Way of working (2026-12-26): don't end on "say go": the next task just starts.
- Seek bar with arrow keys (2026-12-26): "works great. however progress on the thing should show while doing arrow keys. look at hwo youtube does it then do it better". Built: dot and clock move on the key press (before the video lands), the total of the run ("+15 s") sits above the dot, controls leave 1 s after the last key instead of 5.

## Old layout ideas (worked out with ChatGPT, its chats are gone; read from commit 705a722 on 2026-12-26)
He said: "i dont want tit like chat mde it but i want u to see the ideas we came up wwith and bring them back into the discussionf or layout and ui".
- In the pick shown 2026-12-26: description without a box; Description | Transcript tabs (replaces the transcript button); comments without boxes, long ones cut with "more"; plain icons instead of filled buttons; page centred, 1480 px at most; click the title to copy the YouTube link.
- Already there another way: no side menu while watching (the app's wide mode); bare player controls; comments without an inner scroll box.
- Still to talk about: "Up next" beside the video in wide mode; playback speed as a slider in the player bar; one player menu for quality, captions, picture in picture and loop; hiding sleep timer, share and save entirely.
- Out: click the channel name to subscribe and the like buttons (both were fake, saved only in the browser); hidden like counts on comments.

# Feed signing key (task 111)
The PC signs its ntfy posts (status, stats) with a private key that stays on the PC. The public key is pinned here;
degoog/runner.js (verifyPost) ignores every post not signed by it. To pin a new one: take the key of the feed's posts after
checking that the PC really made it.
feed-pub: MgxK2keYPkrJ1HSk6tkcWyFiBdBbtZbqxfxA7NsNYEI

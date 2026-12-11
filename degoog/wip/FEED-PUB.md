# Feed signing key (task 111)
The PC signs its ntfy posts (status, stats) with a private key that stays on the PC. The public key is pinned here;
ctl.py and status.py ignore every post not signed by it. Pinned by the control chat (ctl.sh prints the command) from the
only key seen on the feed; no key yet = the feed is untrusted and shows as such.
feed-pub: MgxK2keYPkrJ1HSk6tkcWyFiBdBbtZbqxfxA7NsNYEI

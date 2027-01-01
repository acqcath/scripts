title: talk: let the release check accept a fix that only changes a test
ask: Let the release check accept a fix that only changes a test, so the stuck Windows test fix can ship?
---
358.1 (PR #1426, work kept) makes a skipped Windows test run, so check.sh stops failing on the PC. The release check refused it: a "fix: " needs a test that fails on main, which a test-only change cannot have. The change to the check is in .github, so it needs Alex's yes.
Pick: yes, let the check accept a fix that changes only test files if they pass.
Done when: Alex has decided.

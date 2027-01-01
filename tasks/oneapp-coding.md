title: find: which coding helper does best with the 35B: the chat app's own, Qwen Code, Hermes or OpenCode
area: ai
min: 120
after: oneapp-wall
---
Alex wants one app for everything and OpenCode gone once something at least as good is in it (degoog/wip/ONEAPP.md, "Coding"). Test, don't guess: 6 past small fixes of this repo with their tests (the tree before the fix, the test that failed), three tries each per helper, all with the same 35B, same context and same time limit, one at a time. Each try runs in a throwaway container that sees only its own copy of the repo and reaches only the model: no internet, none of his files, no keys but the model's. Newest released version of each, its version and date named. Nothing is installed on Windows; containers, images and copies are removed at the end.
Done when: per helper the tries that passed the tests, the time per try, the failures in one line each, which can run inside Open WebUI, and one pick are in the result, and nothing of the test is left on the PC.

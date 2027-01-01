title: find: what really goes back and forth between the chat app and the 35B, and what of it is waste
area: chatapp
min: 60
after: oneapp-short
---
Idea from someone who tunes these setups: look at the traffic before changing anything. Run 10 made-up everyday asks (plain question, follow-up in a long chat, web search, reading a page, a chart, code, a picture, each in Qwen and, where it makes sense, Qwen Thinking) through a throwaway copy of the chat app with the same settings and a small relay in front of the 35B that keeps counts only. Never his own chats or account, nothing of them read or saved. Per ask: number of model calls, letters sent (rules, tool descriptions, chat, search results apart), how much the engine reused, thinking against answer, seconds to the first word and in all, wrong or needless tool calls.
Then the three biggest wastes, each with the simplest fix and its measured gain on the same asks; a fix that gains under 10% or loses right answers is only named. What clearly wins ships as a normal change with its test. Copy and relay are removed at the end.
Done when: the table per ask, the three wastes and the gain of each fix are in the result, and nothing of the test is left on the PC.

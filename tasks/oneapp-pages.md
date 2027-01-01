title: fix: pages the chat app opens start with menus and language lists, and long ones are cut before the useful part
area: chatapp
min: 30
---
Measured on the PC (found/1app.md): docs.python.org starts with "Navigation - index - modules", en.wikipedia.org/wiki/Hippocampus with its language list, plato.stanford.edu with the site's menu, and each is cut at 24,000 letters, so the menus push real text out. rtings.com gave 1,232 letters for a page with far more.
Fix it in `pageAll` (degoog/wip/files/server/04-pages.js) by one general rule (for example: a list or block that is nearly all short links is a menu), not by site. Lists, tables and code of the page itself stay. Also bring degoog/wip/ONEAPP.md from branch system/one-app-next into this change as it is there.
Done when: a test with made-up pages of these shapes (language list inside the main part, role="navigation" blocks, a sidebar table of contents) fails on main and passes, and a page's own link list next to text is kept.

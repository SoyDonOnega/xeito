---
name: open
description: Opens the xeito inbox in Naveta, next to the conversation, and keeps it in step with GitHub while it is open. Use when the user runs /xeito:open.
license: MIT
compatibility: Python 3.9+, git, Node 20+ and a local Naveta. For inboxes made of files.
disable-model-invocation: true
---

# Open

Shows the inbox in Naveta: an octopus at the top right says how many questions wait and opens and closes their page. The person answers there and each answer starts its project. Paths are relative to this skill folder. Answer in the person's language.

1. Find the two folders. The inbox is the clone that holds `xeito.json`; Naveta is the folder that holds `server.js`. The script remembers both after the first time. If it asks for one, look for it (`install.json` of the `naveta` skill gives Naveta's) and pass it. No Naveta: say so and link https://github.com/SoyDonOnega/naveta. No inbox: `/xeito:setup`.
2. Run `python3 scripts/open.py [--inbox <folder>] [--naveta <folder>]` as a background process. It starts Naveta and syncs the inbox until either stops. It prints the address when it is ready.
3. Open that address in the browser panel. With no panel, open it in the default browser.
4. Say in one line that it is open and that closing it leaves new answers waiting until the next time.

The first run adds `xeito.js` and one line in `custom/custom.js` of Naveta, which is the place for a person's own additions. It changes nothing else in Naveta.

If the panel says that an answer has not left the computer, read what the script printed. Never force a push and never answer for the person.

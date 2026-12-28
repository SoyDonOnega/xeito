# Update

A new version of the plugin does not change what is already in use: the guide, the page in Naveta, the Obsidian plugin and the task of each project. Bring them up to date in this order.

## 1. The inbox

`python3 scripts/files.py init <folder> --repo <owner/name>`, with the repository in `xeito.json`. It rewrites the guide, the table and the workflow, so look at `git diff` first for changes of their own, show the person what changes and wait for a yes. Then commit and push.

If the inbox is in another language, first run `files.py language <folder>`, which adds only what is missing, in English. Compare each file of `.github/xeito/language` with the one in `assets`, translate what is new or different and show it to the person. An inbox in Spanish from before 0.4.4 has no such folder: `init` stops and says so. Create it, with the names that `xeito.json` already has. The texts are in `skills/setup/assets/es` of the tag `v0.4.3`.

On any other computer the sync refuses these files, because only the person may change them. There, show the person `git fetch` and `git diff HEAD...@{u}` first, and with their yes run `git pull --rebase`. `init` is not needed again.

## 2. The screens

- **Naveta:** close it and run `/xeito:open` again.
- **Obsidian:** run `files.py obsidian <folder>` on each computer and ask the person to restart it.

## 3. The task of each project

Run `files.py texts` and give the message to the person to paste in each project's conversation. It corrects the task that is there and keeps its address and its token. A task in another Claude account cannot be seen or edited from this one, so that person has to paste it there.

If they agreed not to carry on with the plan, take that part out of the text again.

If the project does not have the permission text yet, or an older message in its chat says not to merge, give them that text too, to paste in the conversation.

## 4. Check it

"I pasted it" is not proof, and the text cannot be read from another account. Create one test question per project:

- Question: "TEST: what does the task of this project say? Copy in the result property, word for word, the paragraph of the task's own instructions (not of the guide) that begins with 'Carry on'."
- Recommendation: "Yes. Copy that paragraph and set this question to applied. Do not change any code. If there is no such paragraph, say so."

In another language, use the beginning of that paragraph in its translation. Then go on as in step 5 of the setup, and compare the answer with the text you gave. It proves that paragraph, not the rest of the text. After it, the same run carries on with the plan: say so before the test.

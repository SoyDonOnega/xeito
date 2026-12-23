# Troubleshooting

| What you see | Likely cause | Fix |
|---|---|---|
| The question stays in "agreed" and no run appears in Claude | The answer has not left the computer, or the job failed | Look at the notice in the page, then at the **Actions** tab of the inbox repository |
| The job says "not in xeito.json" | The project in the question is not written as in its card | Correct the name, or run `files.py add` |
| The job says that the address or the secret is missing | Part B of `connect.md` is not finished | Run `files.py connect`, or add the secret with the name it says |
| The job says 401 | The token was replaced, or the secret has `Bearer` in it | Generate a new token and save it alone in the secret |
| The run starts but does not find the question | The task cannot open the inbox repository, or read an old copy of it | Add it in the task and in **Project settings > Environment**, and check the access of the Claude GitHub App |
| It stopped working after the task was created again | The new task has another URL and no token | Add an API trigger to it, run `files.py connect` with its URL and replace the secret |
| The agent did not see a file you attached | It is not in the attachments of that question | Attach it in a new answer, from Naveta or Obsidian |
| Error 400, and the task says that it can no longer run where it was set up | Its project was archived or deleted, so Claude turned the task off | Bring the project back, or create one and connect it again: a new task, address and token |
| You fixed the task and do not want to wait for the next try | | Run the **xeito** workflow by hand in the **Actions** tab |
| Error 429 | Too many runs in one hour | Wait. The Action tries again within 3 hours |
| The row stays in "picked up" | The agent is still working, or the run ended early | Nothing for the first 4 hours. Then the page shows a red notice and the next daily run takes it again |
| The scheduled run comes at the wrong hour | The cron has no time zone, so Claude reads it as UTC | Start it with `CRON_TZ=<your zone>`, for example `CRON_TZ=Europe/Madrid 7 8 * * *` |
| The same row is applied twice | Two tasks with the same name, often one outside the project | Pause the old one in claude.ai/code/routines |
| No run starts in one project, not even the scheduled ones | The project is paused or archived, or its **Project coordinator** setting is off | Resume it, or turn the setting on |
| The agent asks again for something you answered | The task or the project instructions have an older text that asks to confirm in the conversation | Paste the current texts of both |
| The run cannot open a repository that works in the project | It is missing in the task or in the project, or Claude has no access to it on GitHub | Add it in the task and in **Project settings > Environment**, and check the access on GitHub |
| The run cannot open a site or read a variable that works in the project | The task has its own environment | Edit the task and change its environment |
| The page is empty for days | No session is open and the task has an older text that stops after one step, or every step waits for something outside | Paste the current text of the task, and check that the plan has open steps |
| A question sits in the card or the plan and not in the inbox | The agent followed an older guide | Create the row. Each run also looks for these |
| The runs use another model than the one chosen in the task | Runs inside a project have ignored the task's model | Change it in **Project settings > General > Threads**, then start a run and check |
| You approved an action and the agent says it was blocked | Claude's auto mode refused it. An answer in the inbox does not change that check | Open the row that starts with "Accept the card:" and follow its link to approve it there, or do that step yourself, for example from GitHub. The agent must not look for a way around it |
| A permission card keeps appearing for something that the person approves in the inbox | A message in the chat of the project says not to do it. Claude keeps that limit until the person lifts it in the chat | Paste `permission.md` (from `files.py texts`) in the conversation, and take the limit out of the project instructions |
| The result says that the person's computer could not merge | It gives the reason: the pull request changed, it is not ready or `gh` has no session | The project asks again with the new commit. For `gh`, run `gh auth login` |
| A project shows "No sign of life" | Its scheduled task is off, or its Claude project was archived or deleted. Or its task cannot push to the inbox | Look at the task in claude.ai/code/routines and at its last run. If the project is gone, connect it again. If it has finished, set its card to closed |
| The bell of Naveta is on and no notice arrives | The browser did not allow notices, so the system shows them. On a Mac they come from a small program called Xeito, that `open.py` makes in `~/Library/Application Support/Xeito`, and macOS asks once whether it may | On a Mac: System Settings, Notifications, Xeito. On Linux: install `notify-send` |
| `/xeito:open` says "already open" but answers do not leave | An older version left Naveta running without the part that syncs | Update xeito and run `/xeito:open` again: it takes over the open Naveta |
| The page says that the repository has changes in files that only the person should change | Another computer ran the setup or the update, or an agent touched them | Look at them on GitHub. If the person did it, follow step 1 of `update.md` on this computer. If not, undo that commit on GitHub and replace the tokens |
| The page says that an answer was not sent because the question changed | An agent changed it at the same time | Read it again and answer. The text written before is there |
| A note has a twin called "my copy" | It changed here and on GitHub in the same place | Keep what is right in the first one and delete the copy |
| A question vanished from the list without an answer | It is snoozed | Open "Waiting" and wake it |
| Runs are rejected | The plan's usage limit was reached | Wait for the limit to reset, or turn on usage credits |

The files are the source of truth. A lost call loses no answer: the Action tries again every 3 hours, and the daily run reads it too.

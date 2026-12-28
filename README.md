<h1><img src="docs/logo.png" alt="" width="40" height="40" align="top"> Xeito</h1>

> **Beta.** It works and it is tested with a trial project, but it is new. Do not connect a project that can send messages, spend money or delete yet. [Why](SECURITY.md).

▶ The 67-second tour. It starts muted: turn the sound on in the player.

https://github.com/user-attachments/assets/d6dfb492-4257-4ced-8be1-8802a9b98ba3

*Xeito* (say *SHAY-toh*) is Galician for a way of doing things, a knack.

One inbox for the questions of all your Claude Code projects, in Naveta or Obsidian. An agent asks, with a recommendation. You answer there, and the answer reaches the right project on its own.

It is for people who run several Claude Code cloud projects at once, also across two Claude accounts, and do not want to open each conversation to see who is waiting.

## What you get

- **An inbox** in sections that fold: To Do (what waits for you, by urgency), Doing (your answer is on its way), Waiting (snoozed), Done and Projects (how each one is). A question with a mistake shows first, in Broken, until its project corrects it.
- **A card per project** with its plan, how it is going and its next step.
- **A guide** that every agent reads: how to ask, how to receive an answer and what needs your yes.
- **A log of decisions.**

## Where you answer

In Naveta, in Obsidian or in both. The questions are Markdown files in a private GitHub repository of yours, so both show the same.

| Screen | What it is | How you open it |
|---|---|---|
| [Naveta](https://github.com/SoyDonOnega/naveta) | A page beside the chat | `/xeito:open`, next to Claude Code |
| Obsidian, on a computer | A page in your vault | Its own plugin, which the setup installs |

Naveta and Obsidian send your answer while they are open. In both, an octopus at the top right shows how many questions wait or have stopped, and takes you to them from any note. Cmd+Enter (Ctrl+Enter) sends the answer you are writing. You can attach files to it, up to 25 MB each.

If a question has a few possible answers, each one is a button. At the end of the page, **Projects** says how each one is: waiting for you, working, with nothing to do or, in red, without a sign of life for 30 hours.

Press the bell at the top in one of the two and the system tells you, once, when a question stops a whole project, an answer gets stuck or a project gives no sign of life. Nothing else sends a notice. When a project has finished, it proposes closing itself with one more question, and only your answer closes it.

## Snooze

Not now? Snooze a question and it leaves the list and the count until its time: in 3 hours, tomorrow at 9:00, on Monday at 9:00 or on a date you pick. It works like the threads of T3 Code:

- The project carries on with everything else. A snoozed question is not an answer.
- It comes back on its own at its time, or before if you wake it or something new makes it urgent.
- Snoozed questions go to Waiting, with the time they come back.

Use the clock at the top right of the question. You have 5 seconds to undo it.

## Colours

Four colours, always next to a word: red (blocks, overdue or stuck), orange (due in 3 days or less), blue (your answer is on its way) and green (applied).

## How an answer travels

1. The agent adds a question, with a recommendation and a due date. If it is a message, the question shows the exact text and who gets it. It carries on with something else.
2. You press **Agreed**, or write an answer and send it. Once is enough: the question does not come back.
3. A GitHub Action starts a scheduled task in that Claude project.
4. The task picks it up, applies the answer, writes the result with a link and sets it to "Applied".
5. The same run carries on with the plan until it needs you again, and asks in the inbox. You answer, it moves, it asks.
6. To merge a pull request you only press **Agreed**: your computer merges that exact commit with your GitHub account.
7. If something stops elsewhere, such as a permission card or a person who has not replied, that also becomes a question.
8. If nobody picks up an answer, the Action tries again every 3 hours, and once a day the task looks by itself.

## Requirements

- Claude Code with access to cloud projects and scheduled tasks.
- A private GitHub repository, and git with access to it on your computer.
- Python 3.9 or later on your computer. For Naveta, also Node 20 or later and [Naveta](https://github.com/SoyDonOnega/naveta) itself.
- To merge from the inbox, GitHub's [`gh`](https://cli.github.com) with a session on your computer.
- A Mac or Linux. It has been tested on a Mac only.

## Install

```
claude plugin install xeito --marketplace SoyDonOnega/xeito
```

Then, in Claude Code:

```
/xeito:setup
```

Claude asks which screens you want, your projects and the language of your inbox (English, or any other you prefer), and creates everything in your private repository. It then guides you through the connection of each project: a permission and a message that you paste in the project, so that Claude creates its scheduled task, and the token of that task, which you save as a GitHub secret. At the end it tests that an answer arrives. Start with one project.

| Command | What it does |
|---|---|
| `/xeito:setup` | Full setup |
| `/xeito:setup add <project>` | Add a project |
| `/xeito:setup check` | Test every project |
| `/xeito:setup update` | Bring the guide and the task texts up to date |
| `/xeito:setup remove` | Take it out |
| `/xeito:open` | Open the inbox in Naveta |

## Limits

- Each answer starts a cloud run and uses your Claude plan. The scheduled runs do too, even when there is nothing to do. Carrying on with the plan uses the most: a run with code can take hours.
- Claude decides its own permissions, and a permission card can only be answered in its conversation. Xeito avoids most of them: you paste a permission once in each project, merging is done by your own computer and the agent stops at the first block. If a card appears anyway, a question takes you to it.
- The API trigger is experimental: Anthropic can change it. It has hourly limits per task and per account. See the [scheduled tasks docs](https://code.claude.com/docs/en/routines.md).
- The token and its secret are set up by hand, once per project. Count about five minutes each.
- An answer takes about a minute to be applied. Delivery is not guaranteed. If a run stops halfway, the next one takes it again after 4 hours. A red notice shows answers that nobody picked up in 30 minutes and work that has not moved for 4 hours.
- Your answer also approves sending, spending and deleting, when the question shows it. Anyone who can edit the inbox can give that approval.

Read [SECURITY.md](SECURITY.md) before you share the inbox with anyone.

## Change it

Xeito comes in English. Your inbox can be in any language: say which one in the setup and Claude translates the names and the texts. They stay in your own repository, in `.github/xeito/language`, so an update keeps them. You can change the wording there too.

The names of the properties, statuses and folders are inside your notes, so choose them before you start.

## What comes next

See [ROADMAP.md](ROADMAP.md). It also has what somebody needs to go on with the work: how it is built, what was tested and how to release.

## Develop

```
python3 tests/all.py
claude plugin validate .
node tests/page.mjs <folder of Naveta>
```

The last one opens the page in a real browser, with a copy of Naveta and an inbox that it throws away. It needs `npm install` in Naveta.

## License

MIT

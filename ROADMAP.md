# Roadmap and handoff

Everything that somebody needs to go on with Xeito from zero: what it is, how it is built, what is proven, what is missing and what to do next. Checked against the code on 2026-12-28, at version 0.4.5.

## Start here

1. Read this page, then [README.md](README.md) and [SECURITY.md](SECURITY.md). The rules that the agents follow are in `skills/setup/assets/texts/guide.md`.
2. Clone the repository and run the three checks of [Work on it](#work-on-it). All three pass at this version.
3. The next thing to do is the first item of [Now](#now).

## The bet

Xeito is the proof that every project is alive, not a prettier list of questions. If nothing waits for you, you can close every conversation and trust the silence. What does not help with that goes later or does not go in.

The person never has to leave the inbox. If something can only be done outside, the question has the exact link.

## How it works

A Claude Code plugin with two skills. `/xeito:setup` creates the inbox and connects the projects. `/xeito:open` shows it in Naveta. Obsidian shows the same page with its own plugin. There is no server: the inbox is a private GitHub repository of the person, with one Markdown file per question.

1. An agent writes a question in the questions folder and pushes.
2. The screen that is open brings it, at most 10 seconds later.
3. The person answers. The page changes the status in the file, and the sync commits and pushes.
4. The push starts a GitHub Action, which calls the scheduled task of that project (`fire.py`). It takes about a minute.
5. The task reads the guide, takes the question, applies the answer, goes on with the plan and asks again.
6. If the call is lost, the Action tries every 3 hours. The task also runs once a day by itself.

### The files

| File | What it does |
|---|---|
| `skills/open/assets/panel.js` | The page: sections, answers, snooze, notices and `pulse()`, which decides how each project is and the count |
| `skills/open/assets/notes.js` | Reads and changes the properties of a note, without touching the rest |
| `skills/open/assets/sync.js` | Commits, checks what comes from GitHub, joins and pushes. Also merges pull requests with `gh` |
| `skills/open/assets/xeito.js`, `obsidian.js` | What each screen gives to the page: files, notices, opening a note |
| `skills/open/scripts/open.py` | Starts Naveta, runs the sync, receives attached files and shows the notices of the system |
| `skills/setup/scripts/files.py` | `language`, `init`, `add`, `connect`, `texts` and `obsidian`: creates and updates everything in the inbox |
| `skills/setup/assets/names.json` | Every visible name, in English. An inbox in another language has its own in `.github/xeito/language`. The names are also the names of the properties |
| `skills/setup/assets/texts` | The guide for the agents, the card and the texts that the person pastes |
| `skills/setup/assets/files` | The question template, the table, the workflow and `fire.py` |
| `skills/setup/references` | Connect, update, remove and troubleshooting |

There is no build. `open.py` copies `notes.js` and `panel.js` to `custom/` in Naveta each time it starts. `files.py obsidian` joins `notes.js`, `panel.js`, `sync.js` and `obsidian.js` in one `main.js`.

### The rules of the data

- **Status of a question:** Pending, then Agreed or Answered (only the person), then Picked up and Applied (only the agent).
- **Stopped:** nobody took the answer in 30 minutes, or it has been picked up for 4 hours without moving.
- **Snoozed:** a pending question with a date in "Snoozed until". It is not an answer.
- **Action:** only `merge <pull request> <full commit>`. It runs only if the person pressed Agreed on this computer.
- **Options:** 2 to 5 short answers, the recommended one first. Ignored if there is an action.
- **Broken:** no valid status, question, recommendation or project.
- **How a project is**, from the first that is true: no sign for 30 hours, an answer stopped, waits for the person, working, nothing to do. A card with no sign yet is not connected.
- **The number of the octopus:** questions that wait, answers that stopped, broken questions and silent projects.

### What must not break

- Only the person approves. No agent, rule or screen sets Agreed or Answered.
- A yes counts for the text that the person saw. If it changed, the answer does not go.
- Agents can push to the inbox, so nothing that comes from there may run or give orders. The sync refuses hidden files, `xeito.json`, the guide and links to other places.
- Tokens live only in the secrets of the inbox repository. Never in a file, a page or a chat.
- The sync never forces a push and never joins two versions of a question.
- A new property has to work in an inbox that does not have it yet.
- This repository is public: no names, addresses or data of real projects.

## What is proven

"Tests" run on every push, on Linux and on a Mac (`.github/workflows/tests.yml`), and on every machine with the commands below. "Agent" is a real Claude agent. The rest was done by hand.

| What | Proof | When |
|---|---|---|
| Sync: both ways, clashes, refused files, no connection, two screens | Tests | 0.4.1 |
| Which answers start a project, and calls that are tried again | Tests | 0.4.1 |
| Merging: exact commit, pull request that moved, no `gh` | Tests with a stand-in for GitHub. One real pull request, merged with a click in Naveta | 0.2.0 |
| How each project is, broken questions, the count | Tests, and by hand in a browser | 0.4.1 |
| Options, written answers and the title of the page | `tests/page.mjs` in Chromium | 0.4.1 |
| A project with no sign turns red and sends one notice | By hand in a browser | 0.4.0 |
| Signs of life, asking with options, correcting a broken question | Agent on a computer (Sonnet), with a throwaway inbox. Not in the cloud | 0.4.0 |
| Answer, apply and ask again, in about a minute | Agent in the cloud, trial project | 0.1.0 |
| Text that changed after the yes, a run cut halfway, an answer with no sense | Agent in the cloud | 0.1.0 |
| A project that proposes closing and closes | Agent in the cloud | 0.3.0 |
| Notices on a Mac, with the logo | Seen by a person | 0.3.4 |
| Install from this repository with an empty profile | By hand | 0.1.0 |

### Not proven yet

- A real project. Everything was done with trial ones.
- The signs of life and the options from a cloud task.
- The merge button with a real merge queue.
- In Obsidian, everything since 0.2.0: links, merge button, notices, projects and options. It is only known that the plugin loads.
- That pressing a notice opens the inbox.
- Notices and daily use on Linux. The tests pass there. Windows is not supported.
- That the permission text avoids every card in a project connected from zero.

### Known gaps

- **A question with the name of no project has no owner.** It shows as broken, but no agent sees it as its own. The person has to correct the name in the note.
- **A step of more than 3 hours looks idle.** The page trusts "Doing now" for 3 hours. The guide asks the agent to renew it between steps, not during one.
- **Nothing is watched with every screen closed.** Notices, the count, silence and merging need Naveta or Obsidian open.
- **Two runs at once are possible.** There is no lock, only "Taken by" and a second reading.
- **The guide is instructions, not a barrier.** See [SECURITY.md](SECURITY.md).
- **The API that starts a task is experimental.** If it changes, look at the headers in `fire.py` first.
- **The tests use the latest Naveta.** A change there can turn a push red here.

## To do

In order. No dates: each item is done when its last line is true.

### Now

1. **Look at all of it in Obsidian.** Answer, press an option, open a link, merge, turn the notices on and look at the projects.
   Done when each line of "Not proven yet" about Obsidian has its proof or its fix.
2. **One real project for a week.** Start with one that cannot send messages, spend or delete. Connect it with `/xeito:setup add`. The daily sign and the first question with options come with it.
   Done when seven days go by with no answer lost, repeated or repaired by hand.

### Next

1. **Every project, in both accounts.** `/xeito:setup check` exists, but it is a list of steps that an agent follows with one test question per project.
   Done when it gives one line for each project, right or wrong: it starts, it picks up the answer and it can ask.
2. **An owner for every broken question.** The commit says who wrote it.
   Done when a wrong project name corrects itself.

### Later

1. **Obsidian on the phone.** The plugin needs git on a computer today. On the phone it would use the GitHub API.
   Done when an answer from the phone starts its project with the computer asleep.
2. **No runs with nothing to do.** Each project starts once a day even if there is no work. That run is also its sign of life, so it needs another one first.
   Done when a day with no answers and no possible steps starts no Claude run.
3. **Fewer shared files and fewer steps by hand.** Build the list of decisions from the questions that are done, instead of a file where every project writes. Take each manual step out of the setup as soon as Claude lets a program do it. Move the video to a GitHub release.
   Done when no two projects write in the same file.
4. **Barriers instead of instructions.** Today a tricked agent could mark a question as agreed, or change the workflow of the inbox repository and read the tokens of the tasks. A token only starts its own task, so the damage is small. Signed answers and tokens kept on the computer would close both, at the cost of a key on each computer. That cost was turned down for the beta.
   Done when nothing that an agent can push is able to approve or to read a token.
5. **One run for several quick answers.** Five answers in a minute start up to five runs today.
   Done when they start one for each project.

### Set aside

- **Notion.** Xeito began there. If it comes back, it should be the same page as here, with Notion's [custom blocks](https://developers.notion.com/custom-blocks/overview) (beta, December 2026). They need a Business or Enterprise plan.

### Not planned

- **An app of its own.** Xeito lives in the tools you already have open.
- **A separate program that syncs.** Naveta and Obsidian do it while they are open.
- **Other coding agents.** Claude Code only, for now.
- **Agents or rules that approve for you.** Only the person answers.
- **Undoing an answer, or answering many from the keyboard.** The answer leaves at once and the project starts.
- **A chat inside the inbox.** One question, one answer.
- **Snooze times of your own and search in what is done.** They add controls, not trust.

## Work on it

```
python3 tests/all.py
claude plugin validate .
node tests/page.mjs <folder of Naveta>
```

The last one needs [Naveta](https://github.com/SoyDonOnega/naveta) with `npm install` and Playwright's Chromium (`npx playwright install chromium`). It works on a copy and touches no inbox that is in use.

`tests/all.py` runs `tests/test_kit.py` in parts, several at once. For one test: `cd tests && python3 -m unittest test_kit.Sync`. GitHub runs the first and the last command, and there a skipped test is a failure. The second one is only run by hand.

To try a change by hand, use an inbox made for it: `git init` in an empty folder, `files.py init` and `files.py add`. To try the guide, run `claude -p` there with the text of the task that `files.py texts` prints.

### Release

1. Raise the version in `.claude-plugin/plugin.json`, and the version and date at the top of this page. Without a new version, nobody gets the change.
2. Run the three checks. Read the diff for anything private.
3. Push to `main` and create the release: `gh release create v<version> --prerelease`.
4. `claude plugin marketplace update xeito` and `claude plugin update xeito@xeito`.
5. In each inbox, follow `skills/setup/references/update.md`. If the text of the task changed, say in the release that it has to be pasted again.

### Traps

- **An open screen pushes every change in the inbox within seconds.** Close it before you run `files.py` there.
- **`open.py` runs from the installed plugin,** not from your clone. Check that both are the same version.
- **Only English comes with Xeito.** A translation lives in the inbox of each person. A new name or text shows in English there until the update translates it.
- **An inbox in Spanish from before 0.4.4 needs its translation before an update.** See `skills/setup/references/update.md`. Until then it opens and takes answers.
- **A name with quotes, apostrophes or backslashes breaks the table** of `names.json`. The tests look for it.
- **In Obsidian, `aria-label` shows as a floating sign.** Use hidden text (`xeito-hid`).
- **On a Mac, a notice that was delivered may not have been shown.** The setting is in System Settings, Notifications, Xeito. `/usr/bin/log show` on `usernoted` says which of the two.
- **If a Claude project is deleted, its task turns off** (error 400). It needs a new task, address and token.
- **The source of the video is not here.** Only the result, `docs/xeito.mp4`.

---
name: setup
description: Creates, extends or updates the xeito inbox of several coding projects as files in a private GitHub repository, guides the connection of each project and tests that an answer arrives. Use when the user runs /xeito:setup, optionally with add, check, update or remove.
license: MIT
compatibility: Python 3.9+, git and gh.
argument-hint: "[add <project> | check | update | remove]"
disable-model-invocation: true
---

# Setup

Builds one inbox for the questions of every project, as Markdown files in a private GitHub repository, and connects each project so that an answer reaches it. The person answers in Naveta, in Obsidian or in both. It does not create the Claude projects or the tokens: those are made on the web, by the person, with your guidance. The scheduled task of each project is created by Claude inside that project, with a message you prepare.

Paths are relative to this skill folder. Answer in the person's language. Argument: $ARGUMENTS

- Empty: full setup.
- `add <project>`: from the `add` command of step 2 on, for one more project.
- `check`: step 5 for every project, then the table in `references/troubleshooting.md` for what fails.
- `update`: follow `references/update.md`, after a new version of xeito.
- `remove`: follow `references/remove.md`.

## 1. Agree on the plan

Ask in one message, with a suggestion for each:

1. Which screens they want: Naveta, Obsidian or both. They show the same files and can be open at once.
2. Projects: name and one line for each. Suggest starting with one and adding the rest later.
3. The language of the inbox. It comes in English, and it can be in any other if they prefer. The names of the properties, statuses and folders stay as they are once it is in use, so it is better to choose now.
4. The name of the private repository, and the folder of its clone. Keep it outside any synced folder (Google Drive, iCloud, OneDrive, Dropbox).
5. Their time zone, for example `Europe/Madrid`. Without it the runs come at UTC hours.
6. Whether each project should carry on with its plan after each answer until it needs them again (suggested). Without it, a run ends when it has applied the answers. It uses more of their Claude plan. If they say no, take the "Carry on" part out of the task text and the guide, and end the first paragraph of the task with "If there are none, stop without writing anything."

Say what you will create (one private repository with the guide, the log of decisions and one card per project) and wait for a yes.

## 2. Create the inbox

1. Create the private repository and clone it.
2. Only for another language: `python3 scripts/files.py language <folder>` copies the names and the texts to `.github/xeito/language` in the clone. Translate them there: only the values of `names.json`, with no quotes, apostrophes or backslashes, with the numbers of `u_` and the `.md` of `f_` as they are and the code of the language in `t_lang`. In the texts, leave what is between `{{ }}` as it is. Show the person the names before you go on.
3. `python3 scripts/files.py init <folder> --repo <owner/name>`.
4. `python3 scripts/files.py add <folder> <project>` for each project. Write the line about the project and the first steps of its plan in its card.
5. Commit and push.

## 3. Open the screens

- **Naveta:** the person runs `/xeito:open`.
- **Obsidian, on a computer:** run `python3 scripts/files.py obsidian <folder>`. It installs the plugin in the clone. Then the person opens that folder as a vault and accepts its plugins. The plugin is not in the repository, so run it again on each computer and after each update of xeito.

## 4. Guide the connection

Before they paste anything, say plainly that an answer in the inbox also approves sending, spending and deleting when the question shows it, and that anyone who can edit the inbox can give it (`SECURITY.md`).

Follow `references/connect.md` with the person, one project at a time and one step per message. Wait for them to confirm each step. Never ask for the token, and if it appears in the chat tell them to generate a new one.

## 5. Test

1. Create a question file for the project: "TEST: does the answer arrive? Do not change any code." with the recommendation "Yes. Fill in the taken and result properties, create one new pending question for this project titled 'TEST: did this question reach you?' and set this one to applied. Nothing else.", in the language of the inbox. Give it today's date as the due date, so it shows at the top. Commit and push.
2. Ask the person to agree to it in Naveta or Obsidian, or offer to set the "agreed" status yourself and push. Do this only on test questions. On real ones the status belongs to the person.
3. Pull every 10 seconds, for up to five minutes. It usually takes about a minute. It must reach the "applied" status with both properties filled, and the new question must show in the page. That proves both directions. If the plan already has steps, the same run then goes on with the plan until it needs the person: say so before the test.
4. Check the time: a run that starts at the scheduled hour does not prove that the push started it. The **Actions** tab of the repository shows the call.
5. If it does not arrive, use `references/troubleshooting.md`. Report what you saw, not what should have happened.

## Rules

- Create only what the person agreed to. Delete nothing.
- Never delete or recreate a task that already has an API trigger. Edit it.
- Never force a push.
- Write no tokens, emails or customer data in the inbox.
- Say plainly what was tested and what was not.

## Resources

- `scripts/files.py`: creates the inbox, adds and connects projects, prints their texts and installs the Obsidian plugin.
- `assets/names.json`: every visible name, in English.
- `assets/texts/`: in English, guide, project card, project instructions, answer task and the message that creates it.
- `assets/files/`: question template, table for Obsidian, and the GitHub Action that starts the tasks.

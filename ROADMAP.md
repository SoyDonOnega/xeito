# Roadmap

What is left to do in Xeito, in order. Updated on 2026-12-23, at version 0.3.0. No dates: each item is done when its last line is true.

## The bet

Xeito is the proof that every project is alive, not a prettier list of questions. If nothing waits for you, you can close every conversation and trust the silence. What does not help with that goes later or does not go in.

## Today

You can answer, approve, attach files and snooze, with the same page in Naveta and in Obsidian. An answer starts its project in about a minute, while one of the two is open. If nobody picks it up, the call is tried again and the octopus counts it. The sync refuses files that run code or give orders, and a clash delays only its own question. Merging a pull request is done by your computer when you agree, so it needs no permission card. A run checks that the text has not changed since your answer, and writes what it is about to do before anything that cannot be undone. The system tells you when a question stops a project or an answer gets stuck, if you turn it on. A project that has finished proposes closing itself. It has been tested with a trial project, not with a real one.

## Now

1. **One real project for a week.** With the tests of the page and of the sync in `tests/`, on every push.
   Done when seven days go by with no answer lost, repeated or repaired by hand.

## Next

1. **The health of each project, in the page.** Working, waiting for you, idle or broken, with its last sign of life. Today only an answer that has stopped shows, not a project that is turned off and has none.
   Done when a scheduled task that is turned off shows in red and counts.
2. **Better questions.** The options are buttons. A question with a mistake shows as broken instead of getting lost.
   Done when a question with three options is answered with one click, and one without a status can be seen in both apps.
3. **Many answers without the mouse, with undo.** Next question, agree, answer and snooze from the keyboard. Every answer can be undone for a few seconds, as snooze can.
   Done when ten questions are cleared with the keyboard alone, and an approval that was undone never leaves the computer.
4. **Every project, in both accounts.**
   Done when `/xeito:setup check` gives one line for each project, right or wrong: it starts, it picks up the answer and it can ask.

## Later

1. **Notices of a project that is turned off.** Today they cover questions that stop a project and answers that get stuck. It needs the health of each project first.
   Done when turning off a task sends one notice within a day.
2. **Obsidian on the phone.** The plugin needs git on a computer today. On the phone it would use the GitHub API.
   Done when an answer from the phone starts its project with the computer asleep.
3. **No runs with nothing to do.** Each project starts once a day even if there is no work.
   Done when a day with no answers and no possible steps starts no Claude run.
4. **Fewer shared files and fewer steps by hand.** Build the list of decisions from the questions that are done, instead of a file where every project writes. Take each manual step out of the setup as soon as Claude lets a program do it. Move the video to a GitHub release.
   Done when no two projects write in the same file.
5. **Barriers instead of instructions.** Today a tricked agent could mark a question as agreed, or change the workflow of the inbox repository and read the tokens of the tasks. A token only starts its own task, so the damage is small. Signed answers and tokens kept on the computer would close both, at the cost of a key on each computer.
   Done when nothing that an agent can push is able to approve or to read a token.
6. **One run for several quick answers.** Five answers in a minute start up to five runs today.
   Done when they start one for each project.

## Set aside

- **Notion.** Xeito began there. If it comes back, it should be the same page as here, with Notion's [custom blocks](https://developers.notion.com/custom-blocks/overview) (beta, December 2026). They need a Business or Enterprise plan.

## Not planned

- **An app of its own.** Xeito lives in the tools you already have open.
- **A separate program that syncs.** Naveta and Obsidian do it while they are open.
- **Other coding agents.** Claude Code only, for now.
- **Agents or rules that approve for you.** Only the person answers.
- **A chat inside the inbox.** One question, one answer.
- **Snooze times of your own, search in what is done and more languages.** They add controls, not trust.

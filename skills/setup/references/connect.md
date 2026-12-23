# Connect a project

About five minutes per project. The person does it in the browser. Names of buttons can change; look for the closest one.

## A. In Claude, in the account that owns the project

1. Create the project at claude.ai/code, or open it. Add the inbox repository in **Project settings > Environment**, next to the repositories it already has. The Claude GitHub App needs access to it.
2. Run `scripts/files.py texts <folder> <project> --timezone <zone>` and give the person the three texts, each in its own code block. They paste the project instructions. Then, in the conversation, the permission and the message that creates the task, as two messages. The permission has to be written by them in the chat: Claude does not take an answer in a file, or the text of a task, as their word, and it would stop with a permission card. Read it to them in plain words first: it lets their answers in the inbox approve merging pull requests. Claude creates the scheduled task inside the project, with one run a day. That run is the safety net if a call is lost, and it picks up work that stopped halfway.
3. Open the task on the web (the project's **Scheduled tasks** view, or claude.ai/code/routines) and edit it:
   - **Trigger:** add **API**. Copy the **Fire URL**: it is not a secret, so the person can give it to you. Generate the token and leave it on screen: it is shown once and never goes in a chat.
   - **Connectors:** remove the ones the task does not need.
   - **Repositories:** a run of the task must be able to open the inbox repository and every repository the work needs. Check it with a test question.
   - **Model:** the task has a selector, but runs inside a project have ignored it. Set it in **Project settings > General > Threads**. It applies to every new thread of the project.
   - **Environment:** the task has its own, apart from the project's. Change it only if the answers need a domain or a variable that the default one does not have.

From now on, correct this task by editing it. If it is deleted and created again, its URL and token are lost and part B must be repeated.

## Merging from the inbox

To merge a pull request, the question carries its address and its commit. When the person agrees, their computer merges it with `gh`, so check that `gh auth status` shows a session with access to the project's repository. It only happens where Naveta or the Obsidian plugin is open. Without `gh`, the project merges it with the permission above.

## B. In the inbox repository on GitHub

1. Run `scripts/files.py connect <folder> <project> <Fire URL>`, then commit and push.
2. The person opens **Settings > Secrets and variables > Actions > New repository secret**. Name: the one that `files.py add` printed. Value: the token alone, without `Bearer`.

Finish and test one project before you start the next: it is easy to mix up two tokens.

## What starts a run

A push to `main` that moves a question to "agreed" or "answered" starts that project's task, once per push. "Picked up" and "applied" do not. If the call fails, the job turns red in the **Actions** tab and says why, and the Action tries again every 3 hours while nobody has picked the answer up. The daily run reads it too.

## Two Claude accounts

Repeat part A in each account, for its own projects. The Claude GitHub App of both needs access to the inbox repository. The inbox does not change.

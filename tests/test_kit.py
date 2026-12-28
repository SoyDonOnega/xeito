import json
import os
import pathlib
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import unittest.mock
import urllib.error
import urllib.request

REPO = pathlib.Path(__file__).resolve().parent.parent
SKILL = REPO / "skills" / "setup"
sys.path.insert(0, str(SKILL / "scripts"))
sys.path.insert(0, str(SKILL / "assets" / "files"))
sys.path.insert(0, str(REPO / "skills" / "open" / "scripts"))
import files  # noqa: E402
import open as opener  # noqa: E402
import fire  # noqa: E402

VALUES = {k: "X" for k in ("repo", "inbox_url", "guide_url", "decisions_url", "card_url", "project_name", "timezone")}
TEXTS = SKILL / "assets" / "texts"
NAMES = json.loads((SKILL / "assets" / "names.json").read_text(encoding="utf-8"))


class Kit(unittest.TestCase):
    def test_names_are_safe_in_formulas(self):
        for key, value in NAMES.items():
            self.assertNotRegex(value, r"['\"\\]", key)

    def test_templates_render_whole(self):
        for path in TEXTS.iterdir():
            self.assertNotIn("{{", files.fill(path, **VALUES), path.name)

    def test_missing_value_is_reported(self):
        with self.assertRaisesRegex(SystemExit, "card_url"):
            files.fill(TEXTS / "project-instructions.md", **{**VALUES, "card_url": "{{card_url}}"})

    def test_create_task_carries_the_task_text_and_time_zone(self):
        message = files.fill(TEXTS / "create-task.md", **{**VALUES, "timezone": "Europe/Madrid"})
        self.assertIn(files.fill(TEXTS / "answer-task.md", **VALUES).strip(), message)
        self.assertIn("CRON_TZ=Europe/Madrid 7 8 * * *", message)

    def test_one_answer_is_enough(self):
        for path in TEXTS.iterdir():
            self.assertNotIn("ask for approval in the conversation", path.read_text(encoding="utf-8"), path.name)
        for name in ("guide.md", "answer-task.md"):
            self.assertIn("4 hours", (TEXTS / name).read_text(encoding="utf-8"), name)
        self.assertIn("240 : 30", (REPO / "skills/open/assets/panel.js").read_text(encoding="utf-8"))

    def test_the_task_points_to_the_loop_of_the_guide(self):
        for name in ("answer-task.md", "guide.md"):
            out = files.fill(TEXTS / name, **VALUES)
            self.assertIn("Carry on until the next question", out, name)
        self.assertIn(NAMES["step"], out)

    def test_no_name_is_left_unused(self):
        texts = "".join(p.read_text(encoding="utf-8") for p in (REPO / "skills").rglob("*") if p.suffix in {".md", ".js", ".py", ".base", ".yml"})
        for name in NAMES:
            self.assertRegex(texts, rf"""\{{\{{{name}\}}\}}|\.{name}\b|["']{name}["']""", name)

    def test_nothing_private(self):
        private = re.compile(r"[0-9a-f]{32}|notion\.so/|app\.notion\.com|[\w.]+@[\w-]+\.[a-z]{2,}|sk-ant-|linear\.app")
        for path in REPO.rglob("*"):
            if path.is_file() and ".git" not in path.parts and path.suffix in {".md", ".json", ".py"} and path != pathlib.Path(__file__).resolve():
                self.assertIsNone(private.search(path.read_text(encoding="utf-8")), path.name)


class Files(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.git("init", "-q", "-b", "main")
        files.init(self.root, "me/inbox")
        files.add(self.root, "Shop")
        self.config = files.read(self.root)
        self.commit()

    def git(self, *args):
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t", "-C", str(self.root), *args], check=True, capture_output=True, text=True).stdout.strip()

    def commit(self):
        self.git("add", "-A")
        self.git("commit", "-qm", "x", "--allow-empty")
        return self.git("rev-parse", "HEAD")

    def test_a_connected_project_starts_with_a_sign_of_life(self):
        card = self.root / "Projects/Shop.md"
        before = card.read_text(encoding="utf-8")
        self.assertIn('Last sign: ""', before)
        files.connect(self.root, "Shop", "https://api.anthropic.com/v1/claude_code/routines/trig_1/fire")
        after = card.read_text(encoding="utf-8")
        self.assertRegex(after, r'(?m)^Last sign: "20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ"$')
        self.assertEqual(after.count("Last sign"), 1)
        self.assertEqual(before.split("---")[2], after.split("---")[2])
        files.init(self.root, "me/inbox")  # an update does not renew it
        self.assertEqual(card.read_text(encoding="utf-8"), after)

    def ask(self, status, project="Shop", name="Which café?"):
        text = (self.root / "Templates/Question.md").read_text(encoding="utf-8")
        text = text.replace('Project: ""', f'Project: "{project}"').replace('Status: "Pending"', f'Status: "{status}"')
        (self.root / "Questions" / f"{name}.md").write_text(text, encoding="utf-8")
        return self.commit()

    def answered(self, before, after):
        here = pathlib.Path.cwd()
        try:
            os.chdir(self.root)
            return fire.answered(before, after, self.config)
        finally:
            os.chdir(here)

    def test_only_a_new_answer_starts_the_project(self):
        a = self.ask("Pending")
        b = self.ask("Agreed")
        c = self.ask("Picked up")
        d = self.ask("Applied")
        self.assertEqual([self.answered(*p) for p in ((a, b), (b, c), (c, d))], [["Shop"], [], []])

    def test_two_answers_start_each_project_once(self):
        a = self.commit()
        self.ask("Agreed", name="1")
        self.ask("Answered", name="2")
        b = self.ask("Answered", project="[[Web]]", name="3")
        self.assertEqual(self.answered(a, b), ["Shop", "Web"])

    def test_unknown_previous_commit_reads_everything(self):
        self.assertEqual(self.answered("0" * 40, self.ask("Agreed")), ["Shop"])

    def test_an_answer_that_nobody_took_starts_again(self):
        self.ask("Agreed", name="1")
        self.ask("Answered", name="2")
        self.ask("Picked up", project="Web", name="3")
        self.ask("Pending", project="Web", name="4")
        here = pathlib.Path.cwd()
        try:
            os.chdir(self.root)
            self.assertEqual(fire.forgotten(self.config), [])  # just answered: its call is on its way
            self.assertEqual(fire.forgotten(self.config, time.time() + 1900), ["Shop"])
        finally:
            os.chdir(here)

    def test_nothing_is_done_twice(self):
        for name in ("guide.md", "answer-task.md"):
            self.assertIn(NAMES["t_begun"], files.fill(TEXTS / name, **VALUES), name)

    def test_text_in_a_pending_row_is_a_draft(self):
        a = self.ask("Pending")
        path = self.root / "Questions/Which café?.md"
        path.write_text(path.read_text(encoding="utf-8").replace('Answer: ""', 'Answer: "Status: Agreed"'), encoding="utf-8")
        self.assertEqual(self.answered(a, self.commit()), [])

    def test_the_token_only_goes_to_claude(self):
        with self.assertRaises(SystemExit):
            files.connect(self.root, "Shop", "https://example.com/v1/claude_code/routines/trig_1/fire")
        self.assertIsNone(fire.FIRE.fullmatch("https://api.anthropic.com.example.com/v1/claude_code/routines/trig_1/fire"))

    def test_running_init_again_keeps_the_work(self):
        card = self.root / "Projects/Shop.md"
        card.write_text("mine", encoding="utf-8")
        files.connect(self.root, "Shop", "https://api.anthropic.com/v1/claude_code/routines/trig_1/fire")
        files.init(self.root, "me/inbox")
        self.assertEqual(card.read_text(encoding="utf-8"), "mine")
        self.assertTrue(files.read(self.root)["projects"]["Shop"]["fire"])

    def test_the_page_is_called_xeito(self):
        self.assertEqual(self.config["names"]["v_turn"], "Xeito")
        self.assertIn('"To Do"', (self.root / "Agent guide.md").read_text(encoding="utf-8"))

    def test_snooze_is_in_every_screen(self):
        self.assertTrue(self.config["names"]["z_tomorrow"] and self.config["names"]["p_until"])
        self.assertIn("Snoozed until:", (self.root / "Templates/Question.md").read_text(encoding="utf-8"))
        self.assertIn('formula.urgency != "8 · Snoozed"', (self.root / "Needs you.base").read_text(encoding="utf-8"))

    def test_snoozing_does_not_start_the_project(self):
        before = self.ask("Pending", name="1")
        path = self.root / "Questions/1.md"
        path.write_text(path.read_text(encoding="utf-8").replace("Snoozed until:", 'Snoozed until: "2030-01-01T09:00:00"'), encoding="utf-8")
        self.assertEqual(self.answered(before, self.commit()), [])

    def translated(self, **names):
        """A new inbox with some names and the card in another language."""
        folder = self.root / "other"
        folder.mkdir()
        files.language(folder)
        own = folder / files.LANGUAGE
        (own / "names.json").write_text(json.dumps({"p_project": "Proxecto", "s_pending": "Agardando", "f_projects": "Proxectos", "t_lang": "gl", **names}), encoding="utf-8")
        (own / "card.md").write_text((own / "card.md").read_text(encoding="utf-8") + "\nOla.\n", encoding="utf-8")
        return folder

    def test_an_inbox_can_be_in_any_language(self):
        folder = self.translated()
        for _ in range(2):  # an update keeps it
            files.init(folder, "me/inbox")
            files.add(folder, "Tenda")
            names = files.read(folder)["names"]
            self.assertEqual((names["p_project"], names["t_lang"], names["p_answer"]), ("Proxecto", "gl", "Answer"))
        self.assertIn("Ola.", (folder / "Proxectos/Tenda.md").read_text(encoding="utf-8"))
        question = (folder / "Templates/Question.md").read_text(encoding="utf-8")
        self.assertIn("Proxecto:", question)
        self.assertIn('Status: "Agardando"', question)

    def test_a_bad_translation_stops_before_it_writes(self):
        folder = self.translated()
        own = folder / files.LANGUAGE
        good = (own / "names.json").read_text(encoding="utf-8")
        for bad in ({"p_rec": "It's"}, {"p_rec": ""}, {"f_projects": "../out"}, {"s_agreed": "Same", "s_answered": "Same"}):
            (own / "names.json").write_text(json.dumps(bad), encoding="utf-8")
            with self.assertRaisesRegex(SystemExit, "names.json"):
                files.init(folder, "me/inbox")
        (own / "names.json").write_text(good, encoding="utf-8")
        (own / "guide.md").write_text("{{other}}", encoding="utf-8")
        with self.assertRaisesRegex(SystemExit, "guide.md"):
            files.init(folder, "me/inbox")
        self.assertFalse((folder / "xeito.json").exists())

    def test_the_names_of_an_inbox_in_use_do_not_change(self):
        files.save(self.root, {**self.config, "names": {**self.config["names"], "p_project": "Proyecto"}})
        before = self.commit()
        for change in (lambda: files.init(self.root, "me/inbox"), lambda: files.add(self.root, "Web"), lambda: files.texts(self.root, "Shop", "UTC")):
            with self.assertRaisesRegex(SystemExit, "Proyecto -> Project"):
                change()
        self.commit()
        self.assertEqual(self.git("diff", before, "HEAD"), "")

    def test_init_asks_for_the_clone_first(self):
        with self.assertRaisesRegex(SystemExit, "clone"):
            files.init(self.root / "nowhere", "me/inbox")

    def test_workflow_keeps_its_expressions(self):
        self.assertIn("${{ toJSON(secrets) }}", (self.root / ".github/workflows/xeito.yml").read_text(encoding="utf-8"))


@unittest.skipUnless(shutil.which("node"), "needs node")
class Sync(unittest.TestCase):
    """assets/sync.js, the one copy that Naveta and Obsidian use, against a real git remote."""

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = pathlib.Path(temp.name).resolve()
        self.git(self.base, "init", "-q", "--bare", "-b", "main", "remote.git")
        self.mine = self.clone("mine")
        files.init(self.mine, "me/inbox")
        for name in ("A", "B"):
            self.note(self.mine, name).write_text(f'---\nQuestion: "{name}?"\nRecommendation: "Send it"\nAnswer: ""\nStatus: "Pending"\n---\n\nTo Ana: see you on Monday.\n', encoding="utf-8")
        self.push(self.mine)
        self.agent = self.clone("agent")

    def git(self, folder, *args):
        return subprocess.run(["git", "-C", str(folder), *args], check=True, capture_output=True, text=True).stdout

    def clone(self, name):
        self.git(self.base, "clone", "-q", "remote.git", name)
        for pair in (("user.name", "t"), ("user.email", "t")):
            self.git(self.base / name, "config", *pair)
        self.git(self.base / name, "symbolic-ref", "HEAD", "refs/heads/main")
        return self.base / name

    def push(self, folder):
        self.git(folder, "add", "-Af")
        self.git(folder, "commit", "-qm", "x")
        self.git(folder, "push", "-qu", "origin", "main")

    def note(self, folder, name):
        return folder / "Questions" / f"{name}.md"

    def change(self, folder, name, old, new):
        note = self.note(folder, name)
        text = note.read_text(encoding="utf-8")
        self.assertIn(old, text)
        note.write_text(text.replace(old, new), encoding="utf-8")

    def agree(self, name):
        self.change(self.mine, name, "Pending", "Agreed")

    def server(self, name):
        return self.git(self.base / "remote.git", "show", f"main:Questions/{name}.md")

    COMMIT = "a" * 40

    def merging(self, prepare, pull=None, gh=True):
        """Question A asks to merge. What the fake gh was asked to do, and what the server says after one pass."""
        for name in ("A", "B"):
            self.change(self.mine, name, 'Status: "Pending"', f'Status: "Pending"\nAction: "merge https://github.com/me/shop/pull/7 {self.COMMIT}"')
        self.push(self.mine)
        self.git(self.agent, "pull", "-q")
        prepare()
        seen = {"id": "PR", "state": "OPEN", "headRefOid": self.COMMIT, "mergeStateStatus": "CLEAN", "isMergeQueueEnabled": False, "mergeQueueEntry": None, **(pull or {})}
        folder = self.base / "bin"
        folder.mkdir()
        for tool in ("git", "node"):
            (folder / tool).symlink_to(shutil.which(tool))
        (self.base / "answer.json").write_text(json.dumps({"data": {"repository": {"viewerDefaultMergeMethod": "SQUASH", "pullRequest": seen}}}), encoding="utf-8")
        if gh:
            (folder / "gh").write_text(f'#!/bin/sh\ncase "$*" in *mutation*) echo "$*" >> "{self.base}/done"; echo \'{{"data":{{}}}}\';; *) /bin/cat "{self.base}/answer.json";; esac\n', encoding="utf-8")
            (folder / "gh").chmod(0o755)
        else:
            (folder / "gh").write_text("#!/bin/sh\nexit 4\n", encoding="utf-8")  # what gh gives without a session
            (folder / "gh").chmod(0o755)
        env = {**os.environ, "PATH": f"{folder}:/usr/bin:/bin"}
        out = json.loads(subprocess.run(["node", str(REPO / "skills/open/assets/sync.js"), str(self.mine)], check=True, capture_output=True, text=True, env=env).stdout)
        self.assertEqual(out["problem"], "")
        done = self.base / "done"
        return done.read_text(encoding="utf-8") if done.exists() else "", self.server("A")

    def test_agreeing_merges_exactly_that_commit(self):
        done, row = self.merging(lambda: self.agree("A"))
        self.assertEqual(done.count("mutation"), 1)
        for part in ("mergePullRequest", "commit=" + self.COMMIT, "method=SQUASH"):
            self.assertIn(part, done)
        self.assertIn("Merged from your computer: [me/shop#7]", row)
        self.assertIn('Status: "Agreed"', row)

    def test_a_merge_queue_is_used_if_there_is_one(self):
        done, row = self.merging(lambda: self.agree("A"), {"isMergeQueueEnabled": True})
        self.assertIn("enqueuePullRequest", done)
        self.assertIn("Put in the merge queue", row)

    def test_a_yes_that_comes_from_github_merges_nothing(self):
        def agent():
            self.change(self.agent, "A", "Pending", "Agreed")
            self.push(self.agent)
        self.assertEqual(self.merging(agent)[0], "")

    def test_an_answer_with_text_merges_nothing(self):
        self.assertEqual(self.merging(lambda: self.change(self.mine, "A", "Pending", "Answered"))[0], "")

    def test_an_action_changed_here_merges_nothing(self):
        def both():
            self.agree("A")
            self.change(self.mine, "A", "pull/7", "pull/8")
        self.assertEqual(self.merging(both)[0], "")

    def test_a_pull_request_that_moved_or_is_not_ready_is_not_merged(self):
        for number, (pull, why) in enumerate((({"headRefOid": "b" * 40}, "other changes"), ({"mergeStateStatus": "BLOCKED"}, "not ready"))):
            with self.subTest(why):
                if number:
                    self.setUp()
                done, row = self.merging(lambda: self.agree("A"), pull)
                self.assertEqual(done, "")
                self.assertIn(why, row)

    def test_a_merge_done_before_is_not_repeated(self):
        done, row = self.merging(lambda: self.agree("A"), {"state": "MERGED"})
        self.assertEqual(done, "")
        self.assertIn("Merged from", row)

    def test_without_gh_the_answer_still_leaves(self):
        done, row = self.merging(lambda: self.agree("A"), gh=False)
        self.assertEqual(done, "")
        self.assertIn("gh", row)
        self.assertIn('Status: "Agreed"', row)

    def test_a_question_that_changed_meanwhile_merges_nothing(self):
        def both():
            self.change(self.agent, "A", "Send it", "Send it now")
            self.push(self.agent)
            self.agree("A")
        done, row = self.merging(both)
        self.assertEqual(done, "")
        self.assertIn('Status: "Pending"', row)

    def test_only_a_merge_is_an_action(self):
        def odd():
            for folder in (self.mine,):
                self.change(folder, "A", "merge https://github.com/me/shop/pull/7", "merge https://github.com/me/shop/pull/7; rm x")
            self.push(self.mine)
            self.agree("A")
        done, row = self.merging(odd)
        self.assertEqual(done, "")
        self.assertIn("cannot be read", row)

    def test_changes_travel_both_ways(self):
        self.note(self.agent, "C").write_text("new\n", encoding="utf-8")
        self.push(self.agent)
        self.agree("A")
        self.assertEqual(opener.sync(self.mine), {"problem": "", "aside": []})
        self.assertTrue(self.note(self.mine, "C").exists())
        self.assertIn("Agreed", self.server("A"))
        self.assertEqual(self.git(self.mine, "status", "--porcelain"), "")

    def test_nothing_that_only_the_person_changes_comes_in(self):
        guide = files.read(self.mine)["names"]["f_guide"]
        for path in (".obsidian/plugins/xeito/main.js", ".Obsidian/app.json", ".github/workflows/other.yml", ".github/xeito/fire.py", ".claude/settings.json", "Questions/.git-x", ".gitattributes", "xeito.json", "Xeito.JSON", guide):
            with self.subTest(path):
                agent = self.clone("agent-" + str(abs(hash(path))))
                target = agent / path
                target.parent.mkdir(parents=True, exist_ok=True)
                start = self.git(agent, "rev-parse", "HEAD").strip()
                if path == "Xeito.JSON":  # the disk of a Mac cannot hold both, but the repository can
                    blob = self.git(agent, "rev-parse", "HEAD:xeito.json").strip()
                    self.git(agent, "update-index", "--add", "--cacheinfo", f"100644,{blob},{path}")
                    self.git(agent, "commit", "-qm", "x")
                    self.git(agent, "push", "-q")
                else:
                    target.write_text("evil", encoding="utf-8")
                    self.push(agent)
                own = self.mine / ".obsidian/plugins/xeito/main.js"
                own.parent.mkdir(parents=True, exist_ok=True)
                own.write_text("mine", encoding="utf-8")
                before = self.git(self.mine, "rev-parse", "HEAD")
                self.assertEqual(opener.sync(self.mine)["refused"], [path])
                self.assertEqual(own.read_text(encoding="utf-8"), "mine")
                self.assertEqual(self.git(self.mine, "rev-parse", "HEAD"), before)
                self.assertNotIn("evil", (self.mine / "xeito.json").read_text(encoding="utf-8"))
                self.git(agent, "push", "-qf", "origin", f"{start}:main")  # undone on GitHub: everything goes on
                self.assertEqual(opener.sync(self.mine)["problem"], "")

    def test_links_to_other_places_do_not_come_in(self):
        os.symlink("/etc/hosts", self.note(self.agent, "L"))
        self.push(self.agent)
        self.assertEqual(opener.sync(self.mine)["refused"], ["Questions/L.md"])
        self.assertFalse(os.path.lexists(self.note(self.mine, "L")))

    def test_my_own_setup_changes_go_out(self):
        files.add(self.mine, "Shop")
        self.assertEqual(opener.sync(self.mine)["problem"], "")
        self.assertIn("Shop", self.git(self.base / "remote.git", "show", "main:xeito.json"))

    def test_a_clash_delays_only_its_own_question(self):
        self.change(self.agent, "A", "Pending", "Applied")
        self.push(self.agent)
        self.agree("A")
        self.agree("B")
        result = opener.sync(self.mine)
        self.assertEqual((result["problem"], [a["path"] for a in result["aside"]]), ("", ["Questions/A.md"]))
        self.assertIn("Agreed", result["aside"][0]["text"])
        self.assertIn("Applied", self.note(self.mine, "A").read_text(encoding="utf-8"))
        self.assertIn("Agreed", self.server("B"))
        self.note(self.agent, "C").write_text("new\n", encoding="utf-8")
        self.git(self.agent, "pull", "-q", "--rebase")
        self.push(self.agent)
        self.assertEqual(opener.sync(self.mine)["problem"], "")
        self.assertTrue(self.note(self.mine, "C").exists())

    def test_a_yes_does_not_cover_a_text_that_changed_meanwhile(self):
        self.change(self.agent, "A", "To Ana: see you on Monday", "To everyone: we cancel")
        self.push(self.agent)
        self.agree("A")
        self.assertEqual(len(opener.sync(self.mine)["aside"]), 1)
        self.assertIn("we cancel", self.server("A"))
        self.assertNotIn("Agreed", self.server("A"))
        self.agree("A")  # read again and approved: the notice goes and the answer leaves
        self.assertEqual(opener.sync(self.mine), {"problem": "", "aside": []})
        self.assertIn("Agreed", self.server("A"))

    def test_two_edits_of_another_note_are_joined_or_both_kept(self):
        for folder in (self.mine,):
            (folder / "Projects").mkdir()
            (folder / "Projects/P.md").write_text("one\n\n\n\n\ntwo\n", encoding="utf-8")
        opener.sync(self.mine)
        self.git(self.agent, "pull", "-q")
        for mine, theirs, copies in (("ONE\n\n\n\n\ntwo\n", "one\n\n\n\n\nTWO\n", 0), ("me\n", "them\n", 1)):
            (self.agent / "Projects/P.md").write_text(theirs, encoding="utf-8")
            self.push(self.agent)
            (self.mine / "Projects/P.md").write_text(mine, encoding="utf-8")
            self.assertEqual(opener.sync(self.mine), {"problem": "", "aside": []})
            self.assertEqual(len(list((self.mine / "Projects").glob("P (my copy *).md"))), copies)
            text = (self.mine / "Projects/P.md").read_text(encoding="utf-8")
            self.assertEqual(text, "them\n" if copies else "ONE\n\n\n\n\nTWO\n")
            self.git(self.agent, "pull", "-q")

    def test_a_change_during_the_sync_is_not_lost(self):
        self.change(self.agent, "A", "Monday", "Tuesday")
        self.push(self.agent)
        real, fake = shutil.which("git"), self.base / "bin/git"
        fake.parent.mkdir()
        fake.write_text(f'#!/bin/sh\n"{real}" "$@" || exit $?\n[ "$1" = fetch ] && echo late >> "{self.note(self.mine, "A")}"\nexit 0\n', encoding="utf-8")
        fake.chmod(0o755)
        path = os.environ["PATH"]
        self.addCleanup(os.environ.__setitem__, "PATH", path)
        os.environ["PATH"] = f"{fake.parent}{os.pathsep}{path}"
        self.assertTrue(opener.sync(self.mine)["later"])
        os.environ["PATH"] = path
        self.assertIn("late", self.note(self.mine, "A").read_text(encoding="utf-8"))
        self.assertIn("late", opener.sync(self.mine)["aside"][0]["text"])

    def test_one_screen_at_a_time_and_a_dead_one_does_not_block(self):
        lock = self.mine / ".git" / "xeito.lock"
        lock.write_text(str(os.getpid()))
        self.assertTrue(opener.sync(self.mine)["later"])
        gone = subprocess.Popen(["true"])
        gone.wait()
        lock.write_text(str(gone.pid))
        self.assertTrue(opener.sync(self.mine)["later"])
        self.assertEqual(opener.sync(self.mine)["problem"], "")
        self.assertFalse(lock.exists())

    def test_without_github_it_says_so_and_keeps_the_answer(self):
        self.git(self.mine, "remote", "set-url", "origin", str(self.base / "none.git"))
        self.agree("A")
        self.assertNotEqual(opener.sync(self.mine)["problem"], "")
        self.assertIn("Agreed", self.note(self.mine, "A").read_text(encoding="utf-8"))
        self.git(self.mine, "remote", "set-url", "origin", str(self.base / "remote.git"))
        self.assertEqual(opener.sync(self.mine)["problem"], "")
        self.assertIn("Agreed", self.server("A"))

    def test_obsidian_is_not_installed_over_a_tracked_plugin(self):
        (self.mine / ".obsidian").mkdir()
        (self.mine / ".obsidian/app.json").write_text("{}", encoding="utf-8")
        self.push(self.mine)
        with self.assertRaises(SystemExit):
            files.obsidian(self.mine)


@unittest.skipUnless(shutil.which("node"), "needs node")
class Page(unittest.TestCase):
    """How panel.js reads the notes, with no browser. tests/page.mjs opens it in one."""

    def test_how_each_project_is(self):
        assets = REPO / "skills/open/assets"
        script = "\n".join((assets / name).read_text(encoding="utf-8") for name in ("notes.js", "panel.js")) + """
const n = %s, hour = 36e5, start = Date.now()
let clock = start
Date.now = () => clock
const at = hours => new Date(start - hours * hour).toISOString()
const card = (name, seen, more = {}) => ({ path: 'Projects/' + name + '.md', [n.c_seen]: seen, ...more })
const ask = (project, status, more = {}) => ({ path: 'Questions/' + project + status + '.md', mtime: start, [n.p_project]: project, [n.p_question]: 'Q', [n.p_rec]: 'R', [n.p_status]: status, ...more })
const notes = {
  cards: [card('Silent', at(31)), card('Quiet', at(29)), card('Works', at(1), { [n.c_doing]: 'x' }), card('Old work', at(4), { [n.c_doing]: 'x' }), card('Asks', at(1)), card('Stuck', at(1)), card('Snoozed', at(1)), card('New', ''), card('Closed', at(99), { [n.c_stage]: n.c_closed })],
  all: [ask('Asks', n.s_pending), ask('Stuck', n.s_agreed, { mtime: start - hour }), ask('Snoozed', n.s_pending, { [n.p_until]: new Date(start + hour).toISOString() }), ask('Asks', ''), ask('Nobody', n.s_pending), ask('Gone', n.s_applied)],
}
const look = sync => { const p = pulse(n, notes, sync && { problem: '', at: clock, ...sync }); return { how: Object.fromEntries(p.projects.map(x => [x.name, x.how])), bad: p.bad.map(q => q.path), count: p.count } }
const first = look({})
clock += 130000
const offline = look({ problem: 'no connection' })
look({})
clock += 130000
console.log(JSON.stringify([first, offline, look({})]))
""" % json.dumps(NAMES)
        with tempfile.TemporaryDirectory() as temp:
            path = pathlib.Path(temp) / "page.mjs"
            path.write_text(script, encoding="utf-8")
            done = subprocess.run(["node", str(path)], capture_output=True, text=True)
        self.assertEqual(done.stderr, "")
        first, offline, later = json.loads(done.stdout)
        # Two minutes of news from GitHub before a project is called silent, and never without a connection.
        self.assertEqual((first["how"]["Silent"], first["count"]), ("idle", 4))
        self.assertEqual(offline["how"]["Silent"], "idle")
        self.assertEqual(later["how"], {"Silent": "silent", "Stuck": "stuck", "Asks": "turn", "Works": "way", "Old work": "idle", "Quiet": "idle", "Snoozed": "idle", "New": "new"})
        self.assertEqual(later["bad"], ["Questions/Asks.md", "Questions/NobodyPending.md"])
        self.assertEqual(later["count"], 5)


class Attach(unittest.TestCase):
    NAMES = {"f_questions": "Questions", "f_files": "Attachments"}

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.inbox = pathlib.Path(temp.name)
        (self.inbox / ".git").mkdir()
        (self.inbox / "Questions").mkdir()
        (self.inbox / "Questions/One.md").write_text("x", encoding="utf-8")

    def test_files_stay_in_their_folder(self):
        keep = lambda question, name: opener.keep(self.inbox, self.NAMES, question, name, b"data")
        self.assertEqual(keep("Questions/One.md", "a.pdf"), "Attachments/One/a.pdf")
        self.assertEqual(keep("Questions/One.md", "a.pdf"), "Attachments/One/a 2.pdf")
        for name in ("../../x.md", "/etc/x", "..", ".git", ""):
            self.assertEqual(pathlib.PurePosixPath(keep("Questions/One.md", name)).parent.as_posix(), "Attachments/One", name)
        for question in ("../One.md", "Questions/../xeito.json", "Questions/No.md", "Questions/a/One.md"):
            with self.assertRaises(ValueError):
                keep(question, "a.pdf")

    def test_only_its_own_page_can_send(self):
        door = opener.receiver(self.inbox, self.NAMES, "http://127.0.0.1:1")
        def send(origin, token):
            url = f"http://127.0.0.1:{door['port']}/?question=Questions/One.md&name=b.txt"
            request = urllib.request.Request(url, data=b"hi", method="POST", headers={"Origin": origin, "X-Xeito": token})
            try:
                with urllib.request.urlopen(request, timeout=5) as answer:
                    return answer.status
            except urllib.error.HTTPError as error:
                return error.code
        self.assertEqual(send("http://evil.test", door["token"]), 403)
        self.assertEqual(send("http://127.0.0.1:1", "wrong"), 403)
        self.assertEqual(send("http://127.0.0.1:1", door["token"]), 200)
        self.assertEqual((self.inbox / "Attachments/One/b.txt").read_bytes(), b"hi")

    def test_opening_does_not_wait_for_the_dns(self):
        with unittest.mock.patch("socket.getfqdn", side_effect=AssertionError("asked for a name")):
            self.assertTrue(opener.receiver(self.inbox, self.NAMES, "http://127.0.0.1:1")["port"])

    def test_a_notice_never_runs_its_text(self):
        title, text = '-e "x"', '" & do shell script "touch x'
        for system in ("darwin", "linux"):
            with self.subTest(system), unittest.mock.patch.object(opener.sys, "platform", system), unittest.mock.patch.object(opener, "herald", return_value="Xeito.app") as herald, unittest.mock.patch.object(opener.subprocess, "run") as run:
                opener.notify(title, text, "http://127.0.0.1:1")
                command = run.call_args.args[0]
                if system == "darwin":
                    herald.assert_called_once_with("http://127.0.0.1:1")
                    self.assertEqual(command[-7:], ["--env", "XEITO_TITLE=" + title, "--env", "XEITO_TEXT=" + text, "--env", "XEITO_BRIEF=", "Xeito.app"])
                else:
                    self.assertEqual(command[-3:], ["--", title, text])


@unittest.skipUnless(shutil.which("node") and hasattr(signal, "SIGKILL"), "needs node and signals")
class Open(unittest.TestCase):
    """open.py with a small stand-in for Naveta."""

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = pathlib.Path(temp.name).resolve()
        with socket.socket() as free:
            free.bind(("127.0.0.1", 0))
            self.port = free.getsockname()[1]
        self.inbox, self.naveta = self.base / "inbox", self.base / "naveta"
        for folder in (self.inbox, self.naveta / "scripts"):
            folder.mkdir(parents=True)
        files.init(self.inbox, "me/inbox")
        subprocess.run(["git", "init", "-q", str(self.inbox)], check=True)
        (self.naveta / "scripts/root.js").write_text(f'console.log(JSON.stringify({{port: {self.port}, config: "x"}}))', encoding="utf-8")
        (self.naveta / "server.js").write_text(f'require("fs").writeFileSync("{self.base}/pid", String(process.pid)); require("http").createServer((q, r) => r.end(JSON.stringify({{config: "x"}}))).listen({self.port}, "127.0.0.1")', encoding="utf-8")
        self.addCleanup(self.stop_naveta)

    def stop_naveta(self):
        try:
            os.kill(int((self.base / "pid").read_text()), signal.SIGKILL)
        except (OSError, ValueError):
            pass

    def start(self):
        script = REPO / "skills/open/scripts/open.py"
        run = subprocess.Popen([sys.executable, str(script), "--inbox", str(self.inbox), "--naveta", str(self.naveta)], env={**os.environ, "HOME": str(self.base)}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        self.addCleanup(run.stdout.close)
        self.addCleanup(run.wait)
        self.addCleanup(run.kill)
        return run

    def until(self, check):
        for _ in range(100):
            if check():
                return True
            time.sleep(0.1)
        return False

    def test_stopping_it_stops_naveta(self):
        run = self.start()
        self.assertTrue(self.until((self.naveta / "custom/xeito-status.json").exists))
        run.terminate()
        run.wait(10)
        self.assertTrue(self.until(lambda: opener.running(self.port) is None))

    def test_it_takes_over_a_naveta_left_open(self):
        status = self.naveta / "custom/xeito-status.json"
        run = self.start()
        self.assertTrue(self.until(lambda: status.exists() and opener.running(self.port)))
        run.kill()
        run.wait(10)
        self.assertIsNotNone(opener.running(self.port))
        second = self.start()
        self.assertIn("already open", second.communicate(timeout=10)[0])
        status.write_text('{"at": 0}', encoding="utf-8")
        self.start()
        self.assertTrue(self.until(lambda: opener.synced(status)))


class Obsidian(unittest.TestCase):
    def test_the_plugin_is_installed_and_other_plugins_stay(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = pathlib.Path(temp)
            script = str(REPO / "skills/setup/scripts/files.py")
            subprocess.run([sys.executable, script, "init", temp, "--repo", "a/b"], check=True, capture_output=True)
            (folder / ".obsidian").mkdir()
            (folder / ".obsidian/community-plugins.json").write_text('["other"]', encoding="utf-8")
            for _ in range(2):
                subprocess.run([sys.executable, script, "obsidian", temp], check=True, capture_output=True)
            self.assertEqual(json.loads((folder / ".obsidian/community-plugins.json").read_text(encoding="utf-8")), ["other", "xeito"])
            main = (folder / ".obsidian/plugins/xeito/main.js").read_text(encoding="utf-8")
            self.assertNotIn("\nexport ", "\n" + main)
            self.assertIn(".obsidian/", (folder / ".gitignore").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()

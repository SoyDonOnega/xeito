#!/usr/bin/env python3
"""Create or extend an inbox, inside a clone of its private repository.

  files.py init <folder> --repo owner/name
  files.py add <folder> <project>
  files.py connect <folder> <project> <fire URL>
  files.py texts <folder> <project> --timezone Europe/Madrid
  files.py obsidian <folder>

init also refreshes the guide, the views and the workflow. It never touches questions, cards or decisions.
The token is not an argument on purpose: it goes in the secrets of the repository, on the web.
"""
import argparse
import datetime
import json
import pathlib
import re
import subprocess
import sys
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
INCLUDE = re.compile(r"\{\{>([a-z-]+\.md)\}\}")
TOKEN = re.compile(r"\{\{([a-z_]+)\}\}")
FIRE = re.compile(r"https://api\.anthropic\.com/v1/claude_code/routines/trig_[A-Za-z0-9]+/fire")
KEEP = ("p_", "s_", "r_", "u_", "v_", "c_", "f_", "b_", "t_", "z_", "h_", "inbox")


def load(path):
    """A template with the ones it includes: {{>file.md}} is another one of the same folder."""
    text = path.read_text(encoding="utf-8")
    for _ in range(3):  # an included file can include another one
        text = INCLUDE.sub(lambda m: (path.parent / m.group(1)).read_text(encoding="utf-8").strip(), text)
    return text


def fill(path, **values):
    table = {**json.loads((ASSETS / "names.json").read_text(encoding="utf-8")), **values}
    text = TOKEN.sub(lambda m: table.get(m.group(1), m.group(0)), load(path))
    left = sorted(set(TOKEN.findall(text)))
    if left:
        sys.exit("missing values: " + ", ".join(left))
    return text


def put(path, text, replace=False):
    if path.exists() and not replace:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    print(path.name)


def read(folder):
    path = folder / "xeito.json"
    if not path.exists():
        sys.exit("this folder has no xeito.json: run init first")
    return json.loads(path.read_text(encoding="utf-8"))


def english(config):
    """The texts are only in English since 0.4.4. An older inbox in Spanish still opens and takes answers, but nothing new can be written in it."""
    if config.get("lang", "en") != "en":
        sys.exit("this inbox is in Spanish and Xeito is now only in English: it still opens and takes answers, but to update it or add projects, create a new inbox")
    return config


def save(folder, config):
    (folder / "xeito.json").write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def secret_name(project):
    plain = unicodedata.normalize("NFKD", project).encode("ascii", "ignore").decode()
    return "XEITO_" + (re.sub(r"[^A-Za-z0-9]+", "_", plain).strip("_").upper() or "PROJECT")


def sign(folder, config, project):
    """The first sign of life of a project that is connected: from here, silence means that its task does not run."""
    n = config["names"]
    card = folder / n["f_projects"] / (project + ".md")
    text = card.read_text(encoding="utf-8") if card.exists() else ""
    front = re.match(r"---\r?\n(.*?\n)---", text, re.S)
    if not front or re.search(rf'^{re.escape(n["c_seen"])}: *["\']?[^"\'\s]', front[1], re.M) or re.search(rf'^{re.escape(n["c_stage"])}: *["\']?{re.escape(n["c_closed"])}', front[1], re.M):
        return
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    rest = re.sub(rf'^{re.escape(n["c_seen"])}:.*\n', "", front[1], flags=re.M)
    card.write_text(text[:front.start(1)] + rest + f'{n["c_seen"]}: "{now}"\n' + text[front.end(1):], encoding="utf-8")


def places(config, project=None):
    n = config["names"]
    link = lambda path: path.replace(" ", "%20")
    values = {"repo": config["repo"], "inbox_url": n["f_questions"] + "/", "decisions_url": link(n["f_decisions"]), "guide_url": link(n["f_guide"])}
    if project:
        values |= {"project_name": project, "card_url": link(f"{n['f_projects']}/{project}.md")}
    return values


def init(folder, repo):
    if not folder.is_dir():
        sys.exit("that folder does not exist: clone the private repository there first")
    old = english(read(folder)) if (folder / "xeito.json").exists() else {"projects": {}}
    names = json.loads((ASSETS / "names.json").read_text(encoding="utf-8"))
    config = {"version": 1, "repo": repo, "names": {k: v for k, v in names.items() if k.startswith(KEEP)}, "projects": old["projects"]}
    save(folder, config)
    put(folder / names["f_guide"], fill(ASSETS / "texts" / "guide.md", **places(config)), True)
    put(folder / names["f_template"], fill(ASSETS / "files" / "question.md"), True)
    put(folder / (names["inbox"] + ".base"), fill(ASSETS / "files" / "inbox.base"), True)
    put(folder / ".github/workflows/xeito.yml", fill(ASSETS / "files" / "xeito.yml"), True)
    put(folder / ".github/xeito/fire.py", (ASSETS / "files" / "fire.py").read_text(encoding="utf-8"), True)
    put(folder / names["f_decisions"], f"# {names['decisions']}\n\n| {names['d_date']} | {names['p_project']} | {names['d_decision']} | {names['d_why']} |\n|---|---|---|---|\n")
    put(folder / names["f_questions"] / ".gitkeep", "")
    for project, entry in config["projects"].items():
        if entry["fire"]:
            sign(folder, config, project)
    # Agents can push here, so nothing that Obsidian runs may come from the repository.
    put(folder / ".gitignore", ".DS_Store\n.obsidian/\n.trash/\n", True)


def add(folder, project):
    config = english(read(folder))
    if not re.fullmatch(r"[^\\/:*?\"<>|#^\[\]%.][^\\/:*?\"<>|#^\[\]%]*", project):
        sys.exit("that project name cannot be a file name")
    secret = secret_name(project)
    if any(name != project and entry["secret"] == secret for name, entry in config["projects"].items()):
        sys.exit(f"another project already uses the secret {secret}: choose another name")
    config["projects"].setdefault(project, {"fire": "", "secret": secret})
    save(folder, config)
    put(folder / config["names"]["f_projects"] / (project + ".md"), fill(ASSETS / "texts" / "card.md"))
    print("secret: " + secret)


def connect(folder, project, url):
    config = read(folder)
    if project not in config["projects"]:
        sys.exit("unknown project: run add first")
    if not FIRE.fullmatch(url):
        sys.exit("that is not the address of a Claude task")
    config["projects"][project]["fire"] = url
    save(folder, config)
    sign(folder, config, project)


def texts(folder, project, timezone):
    config = english(read(folder))
    if project not in config["projects"]:
        sys.exit("unknown project: run add first")
    for name in ("project-instructions.md", "permission.md", "create-task.md"):
        print(f"===== {name}\n" + fill(ASSETS / "texts" / name, timezone=timezone, **places(config, project)))


def obsidian(folder):
    read(folder)
    tracked = subprocess.run(["git", "-C", str(folder), "ls-files", "--", ":(icase).obsidian"], capture_output=True, text=True).stdout.split("\n")[0]
    if tracked:
        sys.exit(f"the repository has {tracked}, which Obsidian would run: see who added it and take it out first")
    source = ROOT.parent / "open" / "assets"
    plugin = folder / ".obsidian/plugins/xeito"
    # One file: without the lines that join the parts when they are apart.
    parts = [(source / name).read_text(encoding="utf-8") for name in ("notes.js", "panel.js", "sync.js", "obsidian.js")]
    put(plugin / "main.js", re.sub(r"^export (\{.*\n)?|^const .* = require\('\./.*\n", "", "\n".join(parts), flags=re.M), True)
    version = json.loads((ROOT.parent.parent / ".claude-plugin/plugin.json").read_text(encoding="utf-8"))["version"]
    manifest = {"id": "xeito", "name": "Xeito", "version": version, "minAppVersion": "1.7.2", "description": "Answer the questions of your Claude Code projects.", "author": "SoyDonOnega", "isDesktopOnly": True}
    put(plugin / "manifest.json", json.dumps(manifest, indent=2) + "\n", True)
    path = folder / ".obsidian/community-plugins.json"
    active = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
    put(path, json.dumps([*active, *([] if "xeito" in active else ["xeito"])]) + "\n", True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("init", "add", "connect", "texts", "obsidian"):
        sub = commands.add_parser(name)
        sub.add_argument("folder", type=pathlib.Path)
        if name == "init":
            sub.add_argument("--repo", required=True)
        elif name != "obsidian":
            sub.add_argument("project")
        if name == "connect":
            sub.add_argument("url")
        if name == "texts":
            sub.add_argument("--timezone", required=True)
    args = vars(parser.parse_args())
    globals()[args.pop("command")](**args)


if __name__ == "__main__":
    main()

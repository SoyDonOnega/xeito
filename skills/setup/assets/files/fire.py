"""Starts the task of each project with a new answer in this push. Runs in GitHub Actions."""
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

FIRE = re.compile(r"https://api\.anthropic\.com/v1/claude_code/routines/trig_[A-Za-z0-9]+/fire")
WHY = {
    400: "400, the task is turned off, or its project was archived or deleted",
    401: "401, the token is not valid",
    429: "429, too many runs in one hour",
}
HEADERS = {
    "anthropic-beta": "experimental-cc-routine-2026-04-01",
    "anthropic-version": "2023-06-01",
    "Content-Type": "application/json",
}


def git(*args):
    return subprocess.run(["git", "-c", "core.quotepath=off", *args], capture_output=True, text=True, encoding="utf-8")


def properties(text):
    """The top-level properties of a note, as text."""
    match = re.match(r"---\r?\n(.*?)\r?\n---", text, re.S)
    found = {}
    for line in match.group(1).splitlines() if match else []:
        pair = re.match(r"([^\s:#][^:]*):\s*(.*)$", line)
        if pair:
            found[pair.group(1).strip().strip("\"'")] = pair.group(2).strip().strip("\"'")
    return found


def project_of(row, names):
    return row.get(names["p_project"], "").removeprefix("[[").removesuffix("]]").split("|")[0].split("/")[-1]


def answered(before, after, config):
    """Projects with a question that this push moved to an answered status."""
    names = config["names"]
    ready = {names["s_agreed"], names["s_answered"]}
    known = git("cat-file", "-e", before + "^{commit}").returncode == 0
    base = before if known else git("hash-object", "-t", "tree", "/dev/null").stdout.strip()
    changed = git("diff", "--name-only", "--no-renames", "--diff-filter=AM", "-z", base, after, "--", names["f_questions"] + "/")
    if changed.returncode:
        sys.exit(changed.stderr)
    projects = []
    for path in filter(None, changed.stdout.split("\0")):
        new = properties(git("show", f"{after}:{path}").stdout)
        old = properties(git("show", f"{before}:{path}").stdout) if known else {}
        if new.get(names["p_status"]) in ready and old.get(names["p_status"]) not in ready:
            project = project_of(new, names)
            if project not in projects:
                projects.append(project)
    return projects


def forgotten(config, now=None):
    """Projects with an answer that nobody has picked up for half an hour: the call was lost or refused."""
    names = config["names"]
    projects = []
    for path in filter(None, git("ls-files", "-z", "--", names["f_questions"] + "/").stdout.split("\0")):
        row = properties(git("show", f"HEAD:{path}").stdout)
        if row.get(names["p_status"]) in {names["s_agreed"], names["s_answered"]}:
            moved = int(git("log", "-1", "--format=%ct", "--", path).stdout)
            if (now or time.time()) - moved > 1800 and project_of(row, names) not in projects:
                projects.append(project_of(row, names))
    return projects


def fire(url, token):
    request = urllib.request.Request(url, data=b"{}", method="POST", headers={**HEADERS, "Authorization": "Bearer " + token})
    for wait in (5, 20, None):
        try:
            with urllib.request.urlopen(request, timeout=30) as answer:
                return answer.status
        except urllib.error.HTTPError as error:
            if wait is None or error.code < 500:
                return error.code
        except OSError:
            # The call may have arrived. A second run is worse than a late one: the daily run reads it.
            return "no answer"
        time.sleep(wait)


def main():
    with open("xeito.json", encoding="utf-8") as handle:
        config = json.load(handle)
    secrets = json.loads(os.environ.get("SECRETS") or "{}")
    before = os.environ.get("BEFORE")
    failed = False
    for project in answered(before, os.environ["AFTER"], config) if before else forgotten(config):
        entry = config["projects"].get(project)
        if not entry:
            result = "not in xeito.json"
        elif not FIRE.fullmatch(entry.get("fire", "")):
            result = "its address is missing or is not a Claude task"
        elif not secrets.get(entry["secret"]):
            result = f"the secret {entry['secret']} is missing"
        else:
            result = fire(entry["fire"], secrets[entry["secret"]])
        failed |= result != 200
        print(f"{project}: {'started' if result == 200 else WHY.get(result, result)}")
    # The push already failed in red. Another notice every 3 hours would only be noise: the page shows it.
    return failed and bool(before)


if __name__ == "__main__":
    sys.exit(main())

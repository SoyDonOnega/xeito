#!/usr/bin/env python3
"""Open the inbox in Naveta and keep it in step with GitHub while Naveta runs.

  open.py [--inbox <folder>] [--naveta <folder>]
"""
import argparse
import hashlib
import hmac
import http.server
import json
import os
import pathlib
import plistlib
import re
import secrets
import shutil
import signal
import socketserver
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent.parent
MEMORY = pathlib.Path.home() / ".xeito.json"
IMPORT = "import('/custom/xeito.js')"
PULL_EVERY = 10
STALE = 90  # seconds without news; panel.js warns after the same time
LIMIT = 25 * 1024 * 1024  # panel.js has the same limit


def git(folder, *args):
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_EDITOR": "true"}
    try:
        return subprocess.run(["git", "-C", str(folder), *args], capture_output=True, text=True, encoding="utf-8", env=env, timeout=180)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(args, 1, "", "git took too long")


def sync(folder):
    """One pass of assets/sync.js: {"problem", "aside", "refused"}, or {"later": true} if the next pass has to do it."""
    try:
        done = subprocess.run(["node", str(HERE / "assets" / "sync.js"), str(folder)], capture_output=True, text=True, encoding="utf-8", timeout=900)
        return json.loads(done.stdout)
    except subprocess.TimeoutExpired:
        return {"problem": "git took too long"}
    except ValueError:
        return {"problem": done.stderr.strip() or "the sync failed"}


def install(inbox, naveta):
    config = json.loads((inbox / "xeito.json").read_text(encoding="utf-8"))
    custom = naveta / "custom"
    custom.mkdir(exist_ok=True)
    shutil.copyfile(HERE / "assets" / "xeito.js", custom / "xeito.js")
    parts = [(HERE / "assets" / name).read_text(encoding="utf-8") for name in ("notes.js", "panel.js")]
    (custom / "xeito-panel.js").write_text("\n".join(parts), encoding="utf-8")
    (custom / "xeito.json").write_text(json.dumps({"vault": inbox.name, "names": config["names"]}, ensure_ascii=False), encoding="utf-8")
    script = custom / "custom.js"
    text = script.read_text(encoding="utf-8") if script.exists() else ""
    if IMPORT not in text:
        script.write_text(text + ("\n" if text and not text.endswith("\n") else "") + IMPORT + " // the xeito inbox\n", encoding="utf-8")


def keep(inbox, names, question, name, data):
    """Save a file attached to a question. Returns its path inside the inbox."""
    note = pathlib.PurePosixPath(question)
    if note.parts[:-1] != (names["f_questions"],) or note.suffix != ".md" or not (inbox / note).is_file():
        raise ValueError("unknown question")
    clean = pathlib.PurePosixPath(re.sub(r'[\\/:*?"<>|#^\[\]%\x00-\x1f]', "-", name).lstrip(". ") or "file")
    folder = inbox / names["f_files"] / note.stem
    folder.mkdir(parents=True, exist_ok=True)
    stem, end, count = clean.stem[:100], clean.suffix[:11], 1
    path = folder / (stem + end)
    while path.exists():
        count += 1
        path = folder / f"{stem} {count}{end}"
    part = inbox / ".git" / f"xeito-{secrets.token_hex(8)}"  # out of reach of a commit until it is whole
    part.write_bytes(data)
    os.replace(part, path)
    return path.relative_to(inbox).as_posix()


HERALD_ID = "io.github.soydononega.xeito"
# The texts of a notice come from the environment and never go inside the script: an agent wrote them.
# Without them, somebody pressed a notice: open the inbox.
HERALD = """use framework "Foundation"
use scripting additions
on go()
	set theText to do shell script "printf %s \\"$XEITO_TEXT\\""
	if theText is "" then
		open location "ADDRESS"
	else
		display notification theText with title (do shell script "printf %s \\"$XEITO_TITLE\\"")
		delay 3
		if (do shell script "printf %s \\"$XEITO_BRIEF\\"") is "1" then
			set theCentre to current application's NSUserNotificationCenter's defaultUserNotificationCenter()
			repeat with theNotice in (theCentre's deliveredNotifications() as list)
				if (theNotice's informativeText() as text) is theText then theCentre's removeDeliveredNotification:theNotice
			end repeat
			delay 1
		end if
	end if
end go
on run
	go()
end run
on reopen
	open location "ADDRESS"
end reopen
"""


def herald(address):
    """macOS shows a notice with the name and the icon of the program that gives it, so this makes a small one, on this computer."""
    app = pathlib.Path.home() / "Library" / "Application Support" / "Xeito" / "Xeito.app"
    icon = (HERE / "assets" / "xeito.icns").read_bytes()
    script = HERALD.replace("ADDRESS", address)
    mark, made = app.parent / "made", hashlib.sha256(script.encode() + icon + b"2").hexdigest()
    if app.exists() and mark.exists() and mark.read_text(encoding="utf-8") == made:
        return app
    app.parent.mkdir(parents=True, exist_ok=True)
    shutil.rmtree(app, ignore_errors=True)

    def run(*command):
        subprocess.run(command, capture_output=True, timeout=60, check=True)

    run("osacompile", "-o", str(app), "-e", script)
    about = app / "Contents" / "Info.plist"
    info = plistlib.loads(about.read_bytes())
    info.pop("CFBundleIconName", None)
    info.update(CFBundleIdentifier=HERALD_ID, CFBundleName="Xeito", CFBundleDisplayName="Xeito", CFBundleIconFile="xeito", LSUIElement=True)
    about.write_bytes(plistlib.dumps(info))
    (app / "Contents" / "Resources" / "xeito.icns").write_bytes(icon)
    for old in ("applet.icns", "Assets.car"):
        (app / "Contents" / "Resources" / old).unlink(missing_ok=True)
    # Known by its name and not by its content: if not, macOS forgets the permission each time that it is made again.
    run("codesign", "--force", "--deep", "--sign", "-", "--requirements", f'=designated => identifier "{HERALD_ID}"', str(app))
    mark.write_text(made, encoding="utf-8")
    return app


def notify(title, text, address, brief=False):
    """A notice from the system. A brief one goes away in 3 seconds."""
    if sys.platform == "darwin":
        command = ["open", "-n", "-g", "--env", "XEITO_TITLE=" + title, "--env", "XEITO_TEXT=" + (text or " "), "--env", "XEITO_BRIEF=" + ("1" if brief else ""), str(herald(address))]
    else:
        command = ["notify-send", "--app-name=Xeito", *(["--expire-time=3000"] if brief else []), "--icon=" + str(HERE / "assets" / "xeito.svg"), "--", title, text]
    subprocess.run(command, capture_output=True, timeout=10, check=True)


class Local(http.server.ThreadingHTTPServer):
    def server_bind(self):
        """Without the search for the name of this computer that Python does here: with a slow DNS it delays the opening."""
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


def receiver(inbox, names, origin):
    """Naveta only takes images, so attached files come here. So do the notices, if the browser does not give them.
    Only the page that has the token can send."""
    token = secrets.token_urlsafe(24)

    class Handler(http.server.BaseHTTPRequestHandler):
        def reply(self, code, text=""):
            body = text.encode()
            self.send_response(code)
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Headers", "x-xeito, content-type")
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):
            self.reply(204)

        def do_POST(self):
            self.close_connection = True
            size = self.headers.get("Content-Length", "")
            if self.headers.get("Origin") != origin or not hmac.compare_digest(self.headers.get("X-Xeito", "").encode(), token.encode()):
                return self.reply(403)
            if not size.isdigit() or int(size) > LIMIT:
                return self.reply(413)
            query = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(self.path).query))
            data = self.rfile.read(int(size))
            if len(data) != int(size):
                return self.reply(400)
            try:
                if urllib.parse.urlsplit(self.path).path == "/notice":
                    notify(query.get("title", "")[:200], query.get("text", "")[:500], origin, query.get("brief") == "1")
                    return self.reply(200)
                if urllib.parse.urlsplit(self.path).path == "/settings":
                    subprocess.run(["open", "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=" + HERALD_ID], capture_output=True, timeout=10, check=True)
                    return self.reply(200)
                self.reply(200, keep(inbox, names, query.get("question", ""), query.get("name", ""), data))
            except (ValueError, OSError, subprocess.SubprocessError):
                self.reply(400)

        def log_message(self, *args):
            pass

    server = Local(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return {"port": server.server_address[1], "token": token, "settings": sys.platform == "darwin"}


def running(port):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/config", timeout=2) as answer:
            return json.load(answer).get("config")
    except (OSError, ValueError):
        return None


def synced(status):
    """Whether another copy of this script is still keeping the inbox in step."""
    try:
        return time.time() - json.loads(status.read_text(encoding="utf-8"))["at"] / 1000 < STALE
    except (OSError, ValueError, KeyError):
        return False


def folder_of(given, key, sign, memory):
    value = given or memory.get(key)
    folder = pathlib.Path(value).expanduser().resolve() if value else None
    if not folder or not (folder / sign).exists():
        sys.exit(f"--{key} is needed: the folder that holds {sign}")
    return folder


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--inbox")
    parser.add_argument("--naveta")
    args = parser.parse_args()
    memory = json.loads(MEMORY.read_text(encoding="utf-8")) if MEMORY.exists() else {}
    inbox = folder_of(args.inbox, "inbox", "xeito.json", memory)
    naveta = folder_of(args.naveta, "naveta", "server.js", memory)
    MEMORY.write_text(json.dumps({"inbox": str(inbox), "naveta": str(naveta)}, indent=2) + "\n", encoding="utf-8")

    install(inbox, naveta)
    made = subprocess.run(["node", str(naveta / "scripts/root.js"), "--open", str(inbox)], capture_output=True, text=True)
    if made.returncode:
        sys.exit(made.stderr)
    info = json.loads(made.stdout)
    address = f"http://127.0.0.1:{info['port']}"
    status = naveta / "custom" / "xeito-status.json"
    server = None
    if running(info["port"]):
        if synced(status):
            sys.exit(f"already open: {address}")
        # Naveta was left open on its own: use it, or no answer would leave this computer.
    else:
        server = subprocess.Popen(["node", str(naveta / "server.js"), "--config", info["config"]])

    def alive():
        if server:
            return server.poll() is None
        return any(running(info["port"]) or time.sleep(1) for _ in range(3))

    for name in ("SIGTERM", "SIGHUP"):  # when the session stops this script, Naveta stops too
        if hasattr(signal, name):
            signal.signal(getattr(signal, name), lambda *_: sys.exit(0))
    names = json.loads((inbox / "xeito.json").read_text(encoding="utf-8"))["names"]
    upload = receiver(inbox, names, address)
    pulled, last, news = 0, None, {"problem": ""}
    # The page can ask before the first sync ends.
    status.write_text(json.dumps({"at": int(time.time() * 1000), "problem": "", "upload": upload}), encoding="utf-8")
    try:
        while not running(info["port"]):
            if not alive():
                sys.exit("Naveta did not start")
            time.sleep(0.2)
        print(address, flush=True)
        while alive():
            changed = bool(git(inbox, "status", "--porcelain").stdout)
            if changed or time.time() - pulled > PULL_EVERY:
                now = sync(inbox)
                pulled = time.time()
                news = news if now.get("later") else now
                problem = news["problem"].strip()
                if problem != last:
                    print(problem or "in step with GitHub", flush=True)
                    last = problem
                status.write_text(json.dumps({**news, "at": int(pulled * 1000), "upload": upload}), encoding="utf-8")
            time.sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        if server:
            server.terminate()
        status.unlink(missing_ok=True)


if __name__ == "__main__":
    main()

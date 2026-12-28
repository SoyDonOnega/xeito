"""Every test of test_kit.py, several at once: python3 tests/all.py. On GitHub, a skipped test is a failure."""
import concurrent.futures
import os
import pathlib
import re
import subprocess
import sys
import unittest

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import test_kit  # noqa: E402


def groups():
    """The tests of Sync go one by one, because they are slow and each has its own folder. The other classes go whole."""
    for suite in unittest.defaultTestLoader.loadTestsFromModule(test_kit):
        ids = [test.id() for test in suite]
        if ids:
            yield from ([one] for one in ids) if ids[0].startswith("test_kit.Sync.") else [ids]


def run(ids):
    done = subprocess.run([sys.executable, "-m", "unittest", *ids], cwd=HERE, capture_output=True, text=True)
    ran = re.search(r"^Ran (\d+) test", done.stderr, re.M)
    whole = ran is not None and int(ran[1]) == len(ids)
    skipped = "skipped=" in done.stderr
    good = done.returncode == 0 and whole and not (skipped and os.environ.get("CI"))
    return good, skipped, len(ids), done.stdout + done.stderr


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(min(6, os.cpu_count() or 2)) as pool:
        results = list(pool.map(run, groups()))
    for good, skipped, _, out in results:
        if not good or skipped:
            print(out)
    print(f"{sum(r[2] for r in results)} tests,", "OK" if results and all(r[0] for r in results) else "FAILED")
    sys.exit(not results or not all(r[0] for r in results))

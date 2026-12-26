"""Build the single native AES Studio entry with its exact HTML_DBMS pin."""
import argparse
import json
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
# Published 2.2.0 baseline; first-parent depth gives the next release number.
baseline = "448e9d7db491978d93868d78b583cbb467b974fd"
def git(*args):
    return subprocess.check_output(["git", "-C", str(root.parent), *args], text=True).strip()

if git("rev-parse", "--is-shallow-repository") != "false":
    raise ValueError("Для версии Studio нужна полная история Git")
history = git("rev-list", "--first-parent", "HEAD").splitlines()
if baseline not in history:
    raise ValueError("Исходный снимок Studio отсутствует в первой родительской цепочке")
version = "2.2." + str(history.index(baseline))
if sys.argv[1:] == ["--version"]:
    print(version)
    sys.exit(0)

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", nargs="?", type=Path, default=root.parent / "dist" / "index.html")
parser.add_argument("--platform", type=Path, default=root.parent / "platform")
parser.add_argument("--demo", action="store_true", help="Build explicit synthetic test fixture")
args = parser.parse_args()
pin = json.loads((root / "platform-pin.json").read_text(encoding="utf-8"))
platform = args.platform.resolve()
actual = subprocess.check_output(["git", "-C", str(platform), "rev-parse", "HEAD", "HEAD^{tree}"], text=True).splitlines()
if actual != [pin["commit"], pin["tree"]]:
    raise ValueError("HTML_DBMS source does not match the exact pin")
subprocess.run(["node", str(root / "build-native.cjs"), str(platform), str(args.output), version, "demo" if args.demo else "empty"], check=True)

"""Build the single self-contained AES Studio /5 distribution."""
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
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
control = sys.argv[-1] == "--control-fixture"
if control:
    sys.argv.pop()
    if len(sys.argv) != 3:
        raise SystemExit("Контрольная сборка требует отдельного выходного файла")
if len(sys.argv) not in (2, 3):
    raise SystemExit("python3 designer/build.py <html_dbms checkout> [output.html]")
platform = Path(sys.argv[1]).resolve()
output = Path(sys.argv[2]).resolve() if len(sys.argv) == 3 else root.parent / "dist" / "index.html"
output.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(["node", str(root / "studio5-build.cjs"), str(platform), str(output), version] + (["--control-fixture"] if control else []), check=True)

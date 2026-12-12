"""R2: compare the accepted real workspace, not a surrogate model."""
import json
import os
from pathlib import Path
import shutil
import sys
import subprocess
from playwright.sync_api import sync_playwright, expect

reference, candidate, evidence = [Path(p).resolve() for p in sys.argv[1:]]
evidence.mkdir(parents=True, exist_ok=True)
sections = ["board", "overview", "network", "calc", "inventory"]
with sync_playwright() as pw:
    chrome = os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser = pw.chromium.launch(executable_path=chrome)
    for width, height in [(1600, 900), (1280, 720)]:
        contexts = [browser.new_context(viewport={"width": width, "height": height}, offline=True) for _ in range(2)]
        pages = [c.new_page() for c in contexts]
        errors = []
        for page, source in zip(pages, [reference, candidate]):
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(source.as_uri())
            expect(page.locator(".boarddrawing")).to_be_visible()
            page.evaluate("document.fonts.ready")
        old = pages[0].evaluate("model")
        expected = json.loads(subprocess.check_output(["node", "-e", "const fs=require('node:fs');const {referenceShape}=require(process.argv[1]);console.log(JSON.stringify(referenceShape(JSON.parse(fs.readFileSync(0,'utf8')))))", str(Path(__file__).with_name("r4-baseline.cjs").resolve())], input=json.dumps(old), text=True))
        assert expected == pages[1].evaluate("model")
        for section in sections + ["placement", "free", "buildings", "wires"]:
            images = []
            for label, page in zip(["reference", "candidate"], pages):
                parent, mode, choice = {"placement": ("board", "boardMode", "placement"), "free": ("network", "networkMode", "free"), "buildings": ("overview", "mapMode", "buildings"), "wires": ("inventory", "stockMode", "wires")}.get(section, (section,None,None))
                page.locator('[data-act="nav"][data-page="' + parent + '"]').click()
                if mode:
                    page.locator(f'[data-act="{mode}"][data-key="{choice}"]').click()
                page.mouse.move(0, 0)
                # Compare the real workspace, excluding only the release label in the header.
                image = page.locator(".layout").screenshot(animations="disabled", path=str(evidence / f"{width}-{section}-{label}.png"))
                images.append(image)
            assert pages[0].locator("#main").inner_html() == pages[1].locator("#main").inner_html(), (width, section, "DOM")
            assert pages[0].locator("#side").inner_html() == pages[1].locator("#side").inner_html(), (width, section, "side")
            assert images[0] == images[1], (width, section, "pixels")
        assert not errors, errors
        for c in contexts:
            c.close()
    browser.close()
print("R4 18/18 exact workspace DOM and PNG pairs PASS")

"""R2: compare the accepted real workspace, not a surrogate model."""
import json
import os
from pathlib import Path
import shutil
import sys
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
        assert pages[0].evaluate("model") == pages[1].evaluate("model")
        for section in sections:
            images = []
            for label, page in zip(["reference", "candidate"], pages):
                page.locator('[data-act="nav"][data-page="' + section + '"]').click()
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
print("R2 10/10 exact workspace DOM and PNG pairs PASS")

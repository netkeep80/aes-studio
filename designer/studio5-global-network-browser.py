"""S6-C4g-A: real global physical projection, no document mutation."""
import json, os, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(accept_downloads=True,offline=True,viewport={"width":1800,"height":1200})
    page=ctx.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    def launch(path):
        page.goto(path.as_uri());page.wait_for_function("document.getElementById('head').value.length===64")
        page.locator("#launch-entry").click();return page.frame_locator("#entry-area iframe")
    def head():return page.locator("#head").input_value()
    frame=launch(source);select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P/2~x");doc=frame.locator("#studio-document")
    def project():return json.loads(doc.text_content())
    peer=project();select.select_option("P1");p=project();before=head()
    frame.locator("#studio-view").select_option("network")
    scale=frame.locator("#studio-global-scale");group=frame.locator("#studio-global-group");bundle=frame.locator("#studio-global-bundle")
    info=frame.locator("#studio-global-info");svg=frame.locator("#studio-global-svg")
    pair='[["place","DB"],["place","R"]]'
    bundle.select_option(pair);expect(info).to_contain_text("6 проводников")
    expect(frame.locator("#studio-global-members [data-global-member]")).to_have_count(6)
    assert '["core","C0","p"]' in frame.locator("#studio-global-members").text_content()
    assert '["external","WP0"]' not in frame.locator("#studio-global-members").text_content()
    box=svg.locator('[data-global-group=\'["place","DB"]\']');box.scroll_into_view_if_needed();box.click()
    expect(group).to_have_value('["place","DB"]');expect(bundle).to_have_value("")
    frame.locator("#studio-global-open").click();expect(frame.locator("#studio-board")).to_have_value("DB")
    assert project()==p and head()==before
    print("S6C4GA-B01 bundle members, physical group click and local navigation PASS")
    frame.locator("#studio-view").select_option("network")
    scale.select_option("building");expect(svg.locator('[data-global-group=\'["place","B"]\']')).to_have_count(1)
    expect(bundle.locator("option").filter(has_text=pair)).to_have_count(0)
    assert pair not in bundle.locator("option").evaluate_all("(options) => options.map(o => o.value)")
    expect(info).to_contain_text("свободных:")
    assert project()==p and head()==before
    select.select_option("P/2~x");assert project()==peer and head()==before
    select.select_option("P1");assert project()==p and head()==before
    scale.select_option("board");bundle.select_option(pair);expect(info).to_contain_text("6 проводников")
    saved=Path(tmp)/"network.html"
    with page.expect_download() as download:page.locator("#save").click()
    download.value.save_as(saved);frame=launch(saved);frame.locator("#studio-project").select_option("P1");doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-view").select_option("network");frame.locator("#studio-global-bundle").select_option(pair)
    expect(frame.locator("#studio-global-info")).to_contain_text("6 проводников")
    assert not errors,errors
    print("S6C4GA-B02 scale change, isolation, unchanged IDH and offline reopen PASS")
    browser.close()

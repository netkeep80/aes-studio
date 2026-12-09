"""S6-C4g-B1: actual terminal projection and session-only pointer drag."""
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
    mode=frame.locator("#studio-global-mode");mode.select_option("detail")
    layout=frame.locator("#studio-detail-layout");scale=frame.locator("#studio-global-scale")
    wire=frame.locator("#studio-detail-wire");term=frame.locator("#studio-detail-terminal")
    info=frame.locator("#studio-detail-info");status=frame.locator("#studio-detail-status");svg=frame.locator("#studio-detail-svg")
    members=frame.locator("#studio-detail-members [data-detail-member]")
    core='["core","C0","p"]';wire.select_option(core)
    expect(members).to_have_count(1);expect(members).to_contain_text('["S","BAT+"]')
    term.select_option('["S","BAT+"]');expect(wire).to_have_value("");expect(members).to_have_count(1)
    expect(info).to_contain_text("мировая точка:")
    free='["internalCore","X","H","C","s"]';wire.select_option(free);expect(members).to_contain_text("FREE")
    assert free not in svg.locator("[data-detail-wire]").evaluate_all("(xs)=>xs.map(x=>x.getAttribute('data-detail-wire'))")
    assert project()==p and head()==before
    print("S6C4GB1-B01 exact terminal and core selection, free core list and unchanged IDH PASS")
    layout.select_option("free")
    card=svg.locator('[data-detail-card=\'["A","K"]\']');card.scroll_into_view_if_needed()
    oldx=int(card.get_attribute("x"));oldy=int(card.get_attribute("y"));box=card.bounding_box()
    x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+80,y,steps=8);page.mouse.up()
    expect(status).to_contain_text("Сессионная раскладка изменена")
    assert int(card.get_attribute("x"))>oldx and int(card.get_attribute("y"))==oldy
    assert project()==p and head()==before
    frame.locator("#studio-detail-reset").click();expect(card).to_have_attribute("x",str(oldx))
    cards=svg.locator("[data-detail-card]");a=cards.nth(0);b=cards.nth(1)
    a.scroll_into_view_if_needed();b.scroll_into_view_if_needed()
    ca=a.bounding_box();cb=b.bounding_box();ay=a.get_attribute("y")
    page.mouse.move(ca["x"]+30,ca["y"]+15);page.mouse.down()
    page.mouse.move(cb["x"]+30,cb["y"]+15,steps=8);page.mouse.up()
    expect(status).to_contain_text("NETWORK_OVERLAP");expect(a).to_have_attribute("y",ay)
    assert project()==p and head()==before
    print("S6C4GB1-B02 real pointer relocation, reset, overlap refusal and unchanged document PASS")
    layout.select_option("vertical");expect(card).to_have_attribute("x",str(oldx))
    scale.select_option("building");expect(card).to_have_count(1)
    mode.select_option("aggregate");expect(frame.locator("#studio-global-svg")).to_be_visible()
    mode.select_option("detail");scale.select_option("board")
    select.select_option("P/2~x");assert project()==peer and head()==before
    select.select_option("P1");assert project()==p and head()==before
    saved=Path(tmp)/"detail.html"
    with page.expect_download() as download:page.locator("#save").click()
    download.value.save_as(saved);frame=launch(saved);frame.locator("#studio-project").select_option("P1");doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-view").select_option("network");frame.locator("#studio-global-mode").select_option("detail")
    expect(frame.locator('[data-detail-card=\'["A","K"]\']')).to_have_attribute("x",str(oldx))
    assert not errors,errors
    print("S6C4GB1-B03 vertical/aggregate modes, project isolation and offline reopen PASS")
    browser.close()

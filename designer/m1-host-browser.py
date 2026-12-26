"""M1-B: native offline /5 host, original GUI, actual confirmed rename and history."""
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

reference, candidate = [Path(p).resolve() for p in sys.argv[1:3]]

def launch(page, path):
    page.goto(path.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    page.once("dialog", lambda d: d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    iframe=page.locator("#entry-area iframe")
    iframe.evaluate("(el)=>{el.style.cssText='width:1600px;height:900px;max-width:none;border:0';}")
    frame=page.frame_locator("#entry-area iframe")
    expect(frame.locator(".boarddrawing")).to_be_visible(timeout=20000)
    return frame

def pick(frame, key):
    frame.locator(".brand").click()
    dialog=frame.get_by_role("dialog")
    expect(dialog).to_be_visible(timeout=10000)
    select=dialog.locator('select[name="project"]')
    expect(select).to_be_visible()
    assert select.locator("option").evaluate_all("(els)=>els.map(e=>e.value)")==["P/2~x","__proto__"]
    select.select_option(key)
    expect(select).to_have_value(key)
    frame.get_by_role("button",name="Открыть проект",exact=True).click()

def rename(frame, title):
    frame.locator(".projectcard").click()
    frame.get_by_role("dialog").get_by_label("Название",exact=True).fill(title)
    frame.get_by_role("button",name="Применить",exact=True).click()

with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(viewport={"width":1800,"height":1200},offline=True,accept_downloads=True)
    refctx=browser.new_context(viewport={"width":1600,"height":900},offline=True)
    page=ctx.new_page();ref=refctx.new_page();errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    ref.on("pageerror",lambda e: errors.append(str(e)))
    ref.goto(reference.as_uri());expect(ref.locator(".boarddrawing")).to_be_visible()
    frame=launch(page,candidate);initial=page.locator("#head").input_value()
    assert frame.locator("style").first.text_content()==ref.locator("style").first.text_content()
    for bid in ("main","reserve","solar"):
        for target in (ref,frame):
            target.locator('[data-board="'+bid+'"]').click()
        assert frame.locator("#side").inner_html()==ref.locator("#side").inner_html(),bid
        assert frame.locator(".boarddrawing").inner_html()==ref.locator(".boarddrawing").inner_html(),bid
    print("M1-B original GUI: exact CSS and 3/3 board DOM/SVG pairs PASS")
    original=frame.locator(".projectcard").inner_text()
    pick(frame,"__proto__");expect(frame.locator(".projectcard")).to_have_text("Независимый проект")
    pick(frame,"P/2~x");expect(frame.locator(".projectcard")).to_have_text(original)
    assert page.locator("#head").input_value()==initial
    rename(frame,"Отменённая правка")
    expect(page.locator("#tx-preview")).to_be_visible()
    expect(frame.locator(".projectcard")).to_have_text(original)
    page.locator("#tx-cancel").click()
    expect(frame.locator("#dialog .formerror")).to_contain_text("Отменено")
    expect(frame.locator('#dialog input[name="title"]')).to_have_value("Отменённая правка")
    expect(frame.locator(".projectcard")).to_have_text(original)
    assert page.locator("#head").input_value()==initial
    frame.locator('#dialog input[name="title"]').fill("Принятая правка")
    frame.locator("#dialog").get_by_role("button",name="Применить",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    expect(frame.locator(".projectcard")).to_have_text(original)
    page.locator("#tx-confirm").click()
    expect(frame.locator(".projectcard")).to_have_text("Принятая правка")
    current=page.locator("#head").input_value();assert current!=initial
    saved=Path(tmp)/"saved.html"
    with page.expect_download() as downloaded:page.locator("#save").click()
    downloaded.value.save_as(saved)
    raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',saved.read_text(encoding="utf-8")).group(1)
    result=json.loads(page.evaluate("""async ({raw,initial,current})=>{
      const db=HTML_DBMS,s=db.parseStore(raw),hist=db.adoptStore(db.snapshot(s));
      const a=await db.openDatabase(s,current),b=await db.openDatabase(hist,initial);
      return JSON.stringify({statuses:[a.status,b.status],count:db.storeInfo(s).count,before:db.readState(hist,initial),after:db.readState(s,current)})
    }""",{"raw":raw,"initial":initial,"current":current}))
    assert set(result["before"]["projects"])==set(result["after"]["projects"])=={"P/2~x","__proto__"}
    assert result["statuses"]==["complete","complete"] and result["count"]==2
    before=result["before"];assert before["entry"]["type"]=="application/javascript"
    assert before["projects"]["P/2~x"]["format"]=="AES/5"
    before["projects"]["P/2~x"]["title"]="Принятая правка"
    assert before==result["after"],"unexpected change outside selected title"
    frame=launch(page,saved);assert page.locator("#head").input_value()==current
    expect(frame.locator(".projectcard")).to_have_text("Принятая правка")
    pick(frame,"__proto__");expect(frame.locator(".projectcard")).to_have_text("Независимый проект")
    assert page.locator("#head").input_value()==current
    # Revoke an actual pending patch by selecting the historical IDH.
    rename(frame,"Не должна сохраниться")
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    expect(frame.locator(".projectcard")).to_have_text("Независимый проект")
    page.locator("#head").fill(initial)
    expect(page.locator("#entry-area iframe")).to_have_count(0)
    expect(page.locator("#tx-preview")).not_to_be_visible()
    # Host async cancellation releases its busy flag; retry opening via existing UI.
    page.locator("#open-head").click()
    expect(page.locator("#launch-entry")).to_be_visible(timeout=20000)
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    frame=page.frame_locator("#entry-area iframe")
    expect(frame.locator(".projectcard")).to_have_text(original,timeout=20000)
    assert page.locator("#head").input_value()==initial
    pick(frame,"__proto__");expect(frame.locator(".projectcard")).to_have_text("Независимый проект")
    # Restore latest verified head; older sandbox must be destroyed again.
    page.locator("#head").fill(current)
    expect(page.locator("#entry-area iframe")).to_have_count(0)
    page.locator("#open-head").click()
    expect(page.locator("#launch-entry")).to_be_visible(timeout=20000)
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    frame=page.frame_locator("#entry-area iframe")
    expect(frame.locator(".projectcard")).to_have_text("Принятая правка",timeout=20000)
    revoked=Path(tmp)/"revoked.html"
    with page.expect_download() as downloaded:page.locator("#save").click()
    downloaded.value.save_as(revoked)
    raw_after=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',revoked.read_text(encoding="utf-8")).group(1)
    assert json.loads(raw_after)==json.loads(raw),"revoked transaction changed physical store"
    print("M1-B historical IDH and pending transaction session revocation: exact store unchanged PASS")
    assert not errors,errors
    print("M1-B real host PASS: original GUI, project selection without write, cancel, one commit, unchanged code/library/settings/peer, native save and offline historical reopen")
    browser.close()

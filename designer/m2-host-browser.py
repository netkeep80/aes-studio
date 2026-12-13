"""M2-A: native asynchronous edits and project operations, real host confirmation."""
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(viewport={"width":1800,"height":1200},offline=True,accept_downloads=True)
    page=ctx.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(source.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    page.locator("#entry-area iframe").evaluate("(e)=>{e.style.cssText='width:1600px;height:900px;max-width:none;border:0'}")
    frame=page.frame_locator("#entry-area iframe")
    expect(frame.locator(".boarddrawing")).to_be_visible(timeout=20000)
    dialog=frame.locator("#dialog")
    def button(name):return frame.get_by_role("button",name=name,exact=True)
    def head():return page.locator("#head").input_value()
    def snapshot(name):
        out=Path(tmp)/name
        with page.expect_download() as downloaded:page.locator("#save").click()
        downloaded.value.save_as(out)
        raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',out.read_text(encoding="utf-8")).group(1)
        return page.evaluate("""async ({raw,head})=>{const db=HTML_DBMS,s=db.parseStore(raw);
          if((await db.openDatabase(s,head)).status!=='complete')throw Error('proof');
          return {root:db.readState(s,head),count:db.storeInfo(s).count,store:db.snapshot(s)}}""",{"raw":raw,"head":head()})
    initial=head();before=snapshot("before.html")
    button("Добавить щит").click()
    dialog.locator('input[name="name"]').fill("M2 щит")
    dialog.get_by_role("button",name="Добавить щит",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    assert head()==initial
    expect(dialog).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(dialog.locator(".formerror")).to_contain_text("Отменено")
    expect(dialog.locator('input[name="name"]')).to_have_value("M2 щит")
    assert snapshot("cancelled.html")==before
    dialog.get_by_role("button",name="Добавить щит",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(dialog).not_to_be_visible()
    expect(frame.get_by_role("heading",name="M2 щит",exact=True)).to_be_visible()
    added=snapshot("added.html");assert added["count"]==before["count"]+1
    key="P/2~x"
    old=before["root"]["projects"][key];new=added["root"]["projects"][key]
    newkeys=set(new["boards"])-set(old["boards"]);assert len(newkeys)==1
    bid=newkeys.pop();assert new["boards"][bid]["name"]=="M2 щит"
    expected=before["root"];expected["projects"][key]=new
    assert expected==added["root"],"other root members changed"
    # Create and copy via native host, with distinct KVM keys.
    def menu(name):
        frame.locator(".topfile[data-act=files]").click()
        button(name).click()
    menu("Новый проект")
    dialog.locator('input[name="title"]').fill("M2 пустой проект")
    dialog.get_by_role("button",name="Создать",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(dialog).not_to_be_visible()
    expect(frame.locator(".projectcard")).to_have_text("M2 пустой проект")
    created=snapshot("created.html");assert created["count"]==added["count"]+1
    created_keys=set(created["root"]["projects"])-set(added["root"]["projects"]);assert len(created_keys)==1
    created_key=created_keys.pop()
    assert created["root"]["projects"][created_key]["format"]=="AES/5"
    menu("Копировать проект")
    dialog.locator('input[name="title"]').fill("M2 копия")
    dialog.get_by_role("button",name="Копировать",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(frame.locator(".projectcard")).to_have_text("M2 копия")
    copied=snapshot("copied.html");assert copied["count"]==created["count"]+1
    copied_keys=set(copied["root"]["projects"])-set(created["root"]["projects"]);assert len(copied_keys)==1
    copy_key=copied_keys.pop()
    assert copied["root"]["projects"][copy_key]=={**created["root"]["projects"][created_key],"title":"M2 копия"}
    menu("Удалить проект")
    dialog.get_by_role("button",name="Удалить",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(dialog.locator(".formerror")).to_contain_text("Отменено")
    assert snapshot("delete-cancel.html")==copied
    dialog.get_by_role("button",name="Удалить",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(dialog).not_to_be_visible()
    deleted=snapshot("deleted.html");assert deleted["count"]==copied["count"]+1
    expected=copied["root"];del expected["projects"][copy_key]
    assert expected==deleted["root"]
    assert not errors,errors
    print("M2-A native GUI PASS: cancelled board form retained, confirmed board, create/copy/delete project, cancel deletion, exact isolated native history")
    browser.close()

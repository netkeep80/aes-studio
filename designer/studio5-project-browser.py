"""MPR-C: actual browser operations on the pinned /5 host, offline."""
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(accept_downloads=True,offline=True)
    page=ctx.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(source.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    initial=page.locator("#head").input_value()
    def launch():
        page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
        page.locator("#launch-entry").click()
        return page.frame_locator("#entry-area iframe")
    frame=launch()
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P1")
    original=json.loads(frame.locator("#studio-document").text_content())
    status=frame.locator("#studio-status")
    new_id=frame.locator("#studio-new-id")
    new_name=frame.locator("#studio-new-name")
    create=frame.locator("#studio-create")
    copy=frame.locator("#studio-copy")
    remove=frame.locator("#studio-remove")
    def confirm():
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        page.locator("#tx-confirm").click()
        expect(status).to_contain_text("Сохранено")
    frame.locator("#studio-view").select_option("project")
    new_id.fill("P1")
    new_name.fill("Нельзя заменить")
    create.click()
    expect(status).to_contain_text("PROJECT_ID_OCCUPIED")
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert page.locator("#head").input_value()==initial
    new_id.fill("New/1~x")
    new_name.fill("Пустой")
    create.click()
    confirm()
    expect(select).to_have_value("New/1~x")
    empty=json.loads(frame.locator("#studio-document").text_content())
    assert empty["name"]=="Пустой" and empty["nodes"]=={} and empty["connections"]=={}
    print("MPRC-BROWSER-01 create and occupied key refusal PASS")
    select.select_option("P1")
    new_id.fill("Copy/2~x")
    copy.click()
    confirm()
    expect(select).to_have_value("Copy/2~x")
    assert json.loads(frame.locator("#studio-document").text_content())==original
    frame.locator("#studio-view").select_option("json")
    frame.get_by_text("Составная правка JSON",exact=True).click()
    edited=json.loads(frame.locator("#studio-document").text_content())
    edited["cables"]["C0"]["lengthM"]=9
    frame.locator("#studio-edit-text").fill(json.dumps(edited,ensure_ascii=False))
    expect(remove).to_be_disabled()
    frame.locator("#studio-apply-json").click()
    confirm()
    select.select_option("P1")
    assert json.loads(frame.locator("#studio-document").text_content())==original
    select.select_option("Copy/2~x")
    assert json.loads(frame.locator("#studio-document").text_content())==edited
    print("MPRC-BROWSER-02 copy, dirty guard, isolated edit PASS")
    frame.locator("#studio-view").select_option("project")
    select.select_option("P1")
    before=page.locator("#head").input_value()
    remove.click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    assert page.locator("#head").input_value()==before
    expect(select).to_have_value("P1")
    remove.click()
    confirm()
    expect(select.locator("option")).to_have_count(4)
    assert "P1" not in select.locator("option").evaluate_all("(xs)=>xs.map(x=>x.value)")
    current=page.locator("#head").input_value()
    saved=Path(tmp)/"saved.html"
    with page.expect_download() as download:
        page.locator("#save").click()
    download.value.save_as(saved)
    raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',saved.read_text(encoding="utf-8")).group(1)
    result=page.evaluate("""async ({raw,initial,current})=>{
      const db=HTML_DBMS,s=db.parseStore(raw),hist=db.adoptStore(db.snapshot(s));
      const a=await db.openDatabase(s,current),b=await db.openDatabase(hist,initial);
      return {statuses:[a.status,b.status],count:db.storeInfo(s).count,before:db.readState(hist,initial),after:db.readState(s,current)}
    }""",{"raw":raw,"initial":initial,"current":current})
    assert result["statuses"]==["complete","complete"] and result["count"]==5
    expected=result["before"]
    assert expected["projects"]["P1"]==original
    del expected["projects"]["P1"]
    expected["projects"]["New/1~x"]=empty
    expected["projects"]["Copy/2~x"]=edited
    assert expected==result["after"]
    print("MPRC-BROWSER-03 cancel, delete, exact root and historical IDH PASS")
    page.goto(saved.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    assert page.locator("#head").input_value()==current
    frame=launch()
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(4,timeout=20000)
    frame.locator("#studio-view").select_option("project")
    status=frame.locator("#studio-status")
    remove=frame.locator("#studio-remove")
    for key in ["P/2~x","__proto__","New/1~x","Copy/2~x"]:
        select.select_option(key)
        remove.click()
        confirm()
    expect(select.locator("option")).to_have_count(0)
    expect(remove).to_be_disabled()
    frame.locator("#studio-new-id").fill("Reborn")
    frame.locator("#studio-new-name").fill("Новый проект")
    frame.locator("#studio-create").click()
    confirm()
    expect(select).to_have_value("Reborn")
    assert not errors,errors
    print("MPRC-BROWSER-04 offline reopen, last removal and recreation PASS")
    print("MPR-C browser project operations 4/4 PASS")
    browser.close()

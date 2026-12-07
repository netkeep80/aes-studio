"""S6-B: exact /5 host, shared gate, raw project edit, real trusted transactions."""
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    context=browser.new_context(accept_downloads=True,offline=True)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.goto(source.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    initial=page.locator("#head").input_value()
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    frame=page.frame_locator("#entry-area iframe")
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P1")
    frame.get_by_text("Составная правка JSON",exact=True).click()
    raw=frame.locator("#studio-edit-text")
    apply=frame.locator("#studio-apply-json")
    status=frame.locator("#studio-status")
    original=raw.input_value()
    p=json.loads(original)
    # A bad reference in the same edit as a valid rename must stop before RPC.
    bad=json.loads(original)
    bad["name"]="Не сохранять"
    bad["conductors"]["WP0"]["ends"][0]=["Missing","x"]
    raw.fill(json.dumps(bad,ensure_ascii=False))
    apply.click()
    expect(status).to_contain_text(re.compile("REFERENCE|SCOPE"))
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert page.locator("#head").input_value()==initial
    assert raw.input_value()==json.dumps(bad,ensure_ascii=False)
    expect(frame.locator("#studio-name")).to_have_value(p["name"])
    select.select_option("P/2~x")
    expect(select).to_have_value("P1")
    frame.locator("#studio-discard").click()
    expect(raw).to_have_value(original)
    print("S6B-BROWSER-01 dangling reference and atomic refusal PASS")
    for value in ['{"name":"a","name":"b"}','{"name":"a","\\u006eame":"b"}']:
        raw.fill(value)
        apply.click()
        expect(status).to_contain_text(re.compile("duplicate",re.I))
        expect(page.locator("#tx-preview")).not_to_be_visible()
        assert page.locator("#head").input_value()==initial
        frame.locator("#studio-discard").click()
    print("S6B-BROWSER-02 strict JSON literal and Unicode duplicates PASS")
    # Actual mode/limit FAIL in the synthetic model is not a structural error.
    good=json.loads(original)
    good["name"]="Составная правка"
    good["cables"]["C0"]["lengthM"]=3
    candidate=json.dumps(good,ensure_ascii=False)
    raw.fill(candidate)
    apply.click()
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    expect(raw).to_have_value(candidate)
    assert page.locator("#head").input_value()==initial
    apply.click()
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-confirm").click()
    expect(status).to_contain_text("Сохранено")
    current=page.locator("#head").input_value()
    assert current!=initial
    expect(frame.locator("#studio-name")).to_have_value(good["name"])
    print("S6B-BROWSER-03 cancel and one valid composite commit PASS")
    saved=Path(tmp)/"saved.html"
    with page.expect_download() as download:
        page.locator("#save").click()
    download.value.save_as(saved)
    store=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',saved.read_text(encoding="utf-8")).group(1)
    result=page.evaluate("""async ({raw,initial,current})=>{
      const db=HTML_DBMS,s=db.parseStore(raw),hist=db.adoptStore(db.snapshot(s));
      const a=await db.openDatabase(s,current),b=await db.openDatabase(hist,initial);
      return {statuses:[a.status,b.status],count:db.storeInfo(s).count,before:db.readState(hist,initial),after:db.readState(s,current)}
    }""",{"raw":store,"initial":initial,"current":current})
    assert result["statuses"]==["complete","complete"] and result["count"]==2
    assert result["before"]["projects"]["P1"]==p
    result["before"]["projects"]["P1"]=good
    assert result["before"]==result["after"]
    page.goto(saved.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    assert page.locator("#head").input_value()==current
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    frame=page.frame_locator("#entry-area iframe")
    frame.locator("#studio-project").select_option("P1",timeout=20000)
    expect(frame.locator("#studio-name")).to_have_value(good["name"])
    frame.locator("#studio-project").select_option("P/2~x")
    expect(frame.locator("#studio-name")).to_have_value("Контрольный проект")
    assert not errors,errors
    print("S6B-BROWSER-04 exact root, historical IDH and offline reopen PASS")
    print("S6-B browser subject gate 4/4 PASS")
    browser.close()

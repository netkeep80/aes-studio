"""S6-C1: selected graph ports, real platform preview/commit and saved carrier."""
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
pattern=r'<script id="db-store" type="application/json">([\s\S]*?)</script>'
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(accept_downloads=True,offline=True)
    page=ctx.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    def open_file(path):
        page.goto(path.as_uri())
        page.wait_for_function("document.getElementById('head').value.length===64")
        return page.locator("#head").input_value()
    def launch():
        page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
        page.locator("#launch-entry").click()
        frame=page.frame_locator("#entry-area iframe")
        expect(frame.locator("#studio-project option")).to_have_count(3,timeout=20000)
        return frame
    def save(name):
        p=Path(tmp)/name
        with page.expect_download() as download:
            page.locator("#save").click()
        download.value.save_as(p)
        return p
    def read(path,head):
        raw=re.search(pattern,path.read_text(encoding="utf-8")).group(1)
        return page.evaluate("""async ({raw,head})=>{
            const db=HTML_DBMS,s=db.parseStore(raw);
            if((await db.openDatabase(s,head)).status!=='complete')throw Error('invalid fixture');
            return {root:db.readState(s,head),count:db.storeInfo(s).count,store:db.snapshot(s)}
        }""",{"raw":raw,"head":head})
    initial=open_file(source)
    frame=launch()
    select=frame.locator("#studio-project")
    select.select_option("P1")
    project=json.loads(frame.locator("#studio-document").text_content())
    graph=frame.locator("#studio-diagram")
    before=read(save("before.html"),initial)
    expect(graph.locator("[data-connection]")).to_have_count(len(project["connections"]))
    expect(graph.get_by_role("button",name='["X","H","L","K","p"]',exact=True)).to_have_count(1)
    expect(graph.get_by_role("button",name='["Y","H","L","K","p"]',exact=True)).to_have_count(1)
    a=graph.get_by_role("button",name='["S","p"]',exact=True)
    b=graph.get_by_role("button",name='["P","pIn"]',exact=True)
    a.click()
    b.click()
    expect(a).to_have_attribute("aria-pressed","true")
    expect(b).to_have_attribute("aria-pressed","true")
    key=frame.locator("#studio-connection-id")
    add=frame.locator("#studio-connection-add")
    status=frame.locator("#studio-status")
    assert page.locator("#head").input_value()==initial
    expect(page.locator("#tx-preview")).not_to_be_visible()
    print("S6C1-BROWSER-01 nested projection and selection without write PASS")
    key.fill("E1")
    add.click()
    expect(status).to_contain_text("CONNECTION_ID_OCCUPIED")
    expect(page.locator("#tx-preview")).not_to_be_visible()
    key.fill("G1")
    add.click()
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    expect(graph.locator('[data-connection="G1"]')).to_have_count(0)
    assert page.locator("#head").input_value()==initial
    assert before==read(save("cancelled.html"),initial)
    print("S6C1-BROWSER-02 duplicate refusal and trusted cancel unchanged store PASS")
    add.click()
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-confirm").click()
    expect(status).to_contain_text("Сохранено")
    expect(graph.locator('[data-connection="G1"]')).to_have_count(1)
    current=page.locator("#head").input_value()
    assert current!=initial
    final=save("final.html")
    after=read(final,current)
    expected=json.loads(json.dumps(before["root"]))
    expected["projects"]["P1"]["connections"]["G1"]={"ends":[["S","p"],["P","pIn"]]}
    assert after["root"]==expected and after["count"]==before["count"]+1
    assert read(final,initial)["root"]==before["root"]
    assert open_file(final)==current
    frame=launch()
    frame.locator("#studio-project").select_option("P1")
    expect(frame.locator('#studio-diagram [data-connection="G1"]')).to_have_count(1)
    assert page.locator("#head").input_value()==current
    assert not errors,errors
    print("S6C1-BROWSER-03 one exact commit, isolation, history and offline reopen PASS")
    print("S6-C1 browser graph 3/3 PASS")
    browser.close()

"""S6-C2: exact graph operations through the real host."""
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
    frame.locator("#studio-project").select_option("P1")
    before=read(save("before.html"),initial)
    graph=frame.locator("#studio-diagram")
    status=frame.locator("#studio-status")
    node_id=frame.locator("#studio-node-id")
    node_type=frame.locator("#studio-node-type")
    add=frame.locator("#studio-node-add")
    remove=frame.locator("#studio-node-remove")
    def confirm():
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        page.locator("#tx-confirm").click()
        expect(status).to_contain_text("Сохранено")
    def cancel():
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        page.locator("#tx-cancel").click()
        expect(status).to_contain_text("Отменено")
    node_type.select_option("Pin")
    node_id.fill("S")
    add.click()
    expect(status).to_contain_text("NODE_ID_OCCUPIED")
    node_type.select_option("Box")
    node_id.fill("New")
    add.click()
    expect(status).to_contain_text("INITIAL")
    graph.get_by_role("button",name='Аппарат "H1"',exact=True).click()
    remove.click()
    expect(status).not_to_contain_text("Сохранено")
    expect(page.locator("#tx-preview")).not_to_be_visible()
    expect(graph.locator('[data-node="H1"]')).to_have_count(1)
    assert page.locator("#head").input_value()==initial
    assert before==read(save("refused.html"),initial)
    print("S6C2-BROWSER-01 occupied key, missing initial state and dependent node refused PASS")
    node_type.select_option("Pin")
    node_id.fill("New")
    add.click()
    cancel()
    assert before==read(save("cancel-add.html"),initial)
    add.click()
    confirm()
    expect(graph.locator('[data-node="New"]')).to_have_count(1)
    head1=page.locator("#head").input_value()
    expected=json.loads(json.dumps(before["root"]))
    expected["projects"]["P1"]["nodes"]["New"]={"type":"Pin"}
    assert read(save("added.html"),head1)["root"]==expected
    graph.get_by_role("button",name='["S","p"]',exact=True).click()
    graph.get_by_role("button",name='["New","p"]',exact=True).click()
    frame.locator("#studio-connection-id").fill("NewEdge")
    frame.locator("#studio-connection-add").click()
    confirm()
    expect(graph.locator('[data-connection="NewEdge"]')).to_have_count(1)
    head2=page.locator("#head").input_value()
    expected["projects"]["P1"]["connections"]["NewEdge"]={"ends":[["S","p"],["New","p"]]}
    with_edge=read(save("with-edge.html"),head2)
    assert with_edge["root"]==expected
    graph.get_by_role("button",name='Аппарат "New"',exact=True).click()
    remove.click()
    expect(status).not_to_contain_text("Сохранено")
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert read(save("refused-connected.html"),head2)==with_edge
    print("S6C2-BROWSER-02 add cancel, exact add and connected node refusal PASS")
    frame.locator("#studio-edge-select").select_option("NewEdge")
    frame.locator("#studio-edge-remove").click()
    cancel()
    assert read(save("cancel-edge.html"),head2)==with_edge
    frame.locator("#studio-edge-remove").click()
    confirm()
    expect(graph.locator('[data-connection="NewEdge"]')).to_have_count(0)
    head3=page.locator("#head").input_value()
    del expected["projects"]["P1"]["connections"]["NewEdge"]
    without_edge=read(save("without-edge.html"),head3)
    assert without_edge["root"]==expected
    graph.get_by_role("button",name='Аппарат "New"',exact=True).click()
    remove.click()
    cancel()
    assert read(save("cancel-node.html"),head3)==without_edge
    remove.click()
    confirm()
    expect(graph.locator('[data-node="New"]')).to_have_count(0)
    final_head=page.locator("#head").input_value()
    final=save("final.html")
    after=read(final,final_head)
    assert after["root"]==before["root"] and after["count"]==before["count"]+4
    assert read(final,initial)["root"]==before["root"]
    assert open_file(final)==final_head
    frame=launch()
    frame.locator("#studio-project").select_option("P1")
    expect(frame.locator('#studio-diagram [data-node="New"]')).to_have_count(0)
    assert not errors,errors
    print("S6C2-BROWSER-03 cancel, exact deletes, history and offline reopen PASS")
    print("S6-C2 browser graph 3/3 PASS")
    browser.close()

"""S6-C4c: actual sandbox, two boards, rail movement and trusted transaction."""
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(accept_downloads=True,offline=True,viewport={"width":1800,"height":1200})
    page=ctx.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    def launch(path):
        page.goto(path.as_uri())
        page.wait_for_function("document.getElementById('head').value.length===64")
        page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
        page.locator("#launch-entry").click()
        return page.frame_locator("#entry-area iframe")
    def head():
        return page.locator("#head").input_value()
    def confirm():
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        page.locator("#tx-confirm").click()
        expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
    frame=launch(source)
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P1")
    doc=frame.locator("#studio-document")
    def project():
        return json.loads(doc.text_content())
    peer_id="P/2~x"
    select.select_option(peer_id)
    peer=project()
    select.select_option("P1")
    p=project()
    p["physical"]["places"]["DB2"]={"kind":"board","parent":"R","originUm":[800000,100000,1000000],"sizeUm":[250000,200000,150000]}
    p["physical"]["rails"]["R2"]={"place":"DB2","lengthUm":140000,"originUm":[20000,20000,10000]}
    p["physical"]["placements"]["/P/N"].update(rail="R2",startUm=0)
    frame.locator("#studio-nav-json").click();frame.locator("#studio-edit-text").locator("..").locator("summary").click()
    frame.locator("#studio-edit-text").fill(json.dumps(p,ensure_ascii=False))
    frame.locator("#studio-apply-json").click()
    confirm()
    initial=head()
    expect(doc).to_contain_text('"DB2"')
    frame.locator("#studio-nav-physical").click()
    frame.locator('[data-board-view-mode="placement"]').click()
    boards=frame.locator("#studio-board")
    graph=frame.locator("#studio-board-svg")
    mounts=frame.locator("#studio-mount-node")
    rails=frame.locator("#studio-mount-rail")
    offset=frame.locator("#studio-mount-offset")
    apply=frame.locator("#studio-mount-apply")
    expect(boards.locator("option")).to_have_count(2)
    expect(boards).to_have_value("DB")
    expect(graph.locator("[data-board-node]")).to_have_count(1)
    expect(graph.locator("[data-board-rail]")).to_have_count(1)
    expect(frame.locator("#studio-board-info")).to_contain_text("400 × 300 × 200 мм")
    boards.select_option("DB2")
    expect(frame.locator("#studio-board-info")).to_contain_text("250 × 200 × 150 мм")
    expect(graph.locator("[data-board-node]")).to_have_count(1)
    expect(frame.locator("#studio-board-list")).to_contain_text('["node","P","N"]')
    expect(mounts).to_have_value("")
    boards.select_option("DB")
    assert head()==initial and project()==p
    print("S6C4C-B01 two boards, isolated SVG and no write PASS")
    target=graph.locator("[data-board-node] rect").first
    target.scroll_into_view_if_needed()
    box=target.bounding_box()
    x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+box["width"],y,steps=6);page.mouse.up()
    expect(mounts).to_have_value('/P/M')
    expect(frame.locator("#studio-mount-info")).to_contain_text("запись не выполнена")
    assert int(offset.input_value())>0 and head()==initial and project()==p
    offset.fill("35000")
    apply.click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    assert head()==initial and project()==p
    apply.click();confirm()
    expected=json.loads(json.dumps(p))
    expected["physical"]["placements"]["/P/M"]["startUm"]=35000
    assert project()==expected and head()!=initial
    moved_head=head()
    print("S6C4C-B02 drag draft, cancellation and same-rail exact commit PASS")
    mounts.select_option('/P/M')
    rails.select_option("R2")
    offset.fill("0")
    apply.click()
    expect(frame.locator("#studio-status")).to_contain_text("RAIL_COLLISION")
    assert head()==moved_head and project()==expected
    offset.fill("35000")
    apply.click();confirm()
    expected["physical"]["placements"]["/P/M"]["rail"]="R2"
    assert project()==expected and head()!=moved_head
    expect(boards).to_have_value("DB2")
    expect(graph.locator("[data-board-node]")).to_have_count(2)
    final=head()
    mounts.select_option('/P/M')
    expect(apply).to_be_disabled()
    expect(frame.locator("#studio-mount-discard")).to_be_disabled()
    assert head()==final and project()==expected
    boards.select_option("DB")
    expect(graph.locator("[data-board-node]")).to_have_count(0)
    select.select_option(peer_id);assert project()==peer and head()==final
    expect(boards.locator("option")).to_have_count(1)
    expect(mounts).to_have_value("")
    select.select_option("P1");assert project()==expected
    print("S6C4C-B03 collision rejection, transfer, no-op, peer isolation PASS")
    saved=Path(tmp)/"moved.html"
    with page.expect_download() as download:
        page.locator("#save").click()
    download.value.save_as(saved)
    frame=launch(saved)
    frame.locator("#studio-project").select_option("P1")
    assert head()==final and project()==expected
    frame.locator("#studio-nav-physical").click()
    frame.locator('[data-board-view-mode="placement"]').click()
    frame.locator("#studio-board").select_option("DB2")
    expect(frame.locator("#studio-board-svg [data-board-node]")).to_have_count(2)
    assert not errors,errors
    print("S6C4C-B04 offline reopen PASS")
    browser.close()

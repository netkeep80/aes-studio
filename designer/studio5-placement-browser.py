"""S6-C4d-B: actual /5 sandbox, placement lifecycle and preserved electrical identity."""
import json, os, shutil, sys, tempfile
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
        previous=head()
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        page.locator("#tx-confirm").click()
        try:
            expect(page.locator("#head")).not_to_have_value(previous,timeout=20000)
            expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
            expect(page.locator("#tx-preview")).not_to_be_visible()
        except AssertionError as exc:
            raise AssertionError((str(exc),frame.locator("#studio-status").text_content(),head(),previous)) from exc
    frame=launch(source)
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P/2~x")
    doc=frame.locator("#studio-document")
    def project(): return json.loads(doc.text_content())
    peer=project()
    select.select_option("P1")
    p=project()
    frame.locator("#studio-physical > summary").click()
    frame.locator("#studio-structure > summary").click()
    def create_structure(kind_,key_,parent_,origin_,size_):
        frame.locator("#studio-structure-mode").select_option("create")
        frame.locator("#studio-structure-kind").select_option(kind_)
        frame.locator("#studio-structure-key").fill(key_)
        frame.locator("#studio-structure-parent").select_option(parent_)
        frame.locator("#studio-structure-origin").fill(origin_)
        frame.locator("#studio-structure-size").fill(size_)
        frame.locator("#studio-structure-apply").click()
        confirm()
    create_structure("board","DB2","R","800000,100000,1000000","250000,200000,150000")
    p["physical"]["places"]["DB2"]={"kind":"board","parent":"R","originUm":[800000,100000,1000000],"sizeUm":[250000,200000,150000]}
    assert project()==p,(project(),p)
    create_structure("rail","R2","DB2","20000,20000,10000","140000")
    p["physical"]["rails"]["R2"]={"place":"DB2","lengthUm":140000,"originUm":[20000,20000,10000]}
    assert project()==p,(project(),p)
    frame.locator("#studio-structure > summary").click()
    boards=frame.locator("#studio-board")
    boards.select_option("DB")
    print("S6C4DB-B00 integrated structure setup, exact document PASS")
    graph=frame.locator("#studio-board-svg")
    mounts=frame.locator("#studio-mount-node")
    mode=frame.locator("#studio-mount-mode")
    kind=frame.locator("#studio-mount-kind")
    new_node=frame.locator("#studio-mount-new-node")
    key=frame.locator("#studio-mount-key")
    board=frame.locator("#studio-mount-board")
    origin=frame.locator("#studio-mount-origin")
    rails=frame.locator("#studio-mount-rail")
    offset=frame.locator("#studio-mount-offset")
    apply=frame.locator("#studio-mount-apply")
    remove=frame.locator("#studio-mount-remove")
    status=frame.locator("#studio-status")
    mounts.select_option('"MN"')
    initial=head()
    remove.click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    assert head()==initial and project()==p
    remove.click();confirm()
    del p["physical"]["placements"]["MN"]
    assert project()==p
    mode.select_option("create")
    new_node.select_option('["P","N"]')
    key.fill("MN")
    expect(kind).to_have_value("free")
    board.select_option("DB2")
    origin.fill("10000,10000,10000")
    apply.click();confirm()
    p["physical"]["placements"]["MN"]={"node":["P","N"],"place":"DB2","originUm":[10000]*3}
    assert project()==p,(project(),p)
    expect(boards).to_have_value("DB2")
    expect(graph.locator("[data-board-node]")).to_have_count(1)
    print("S6C4DB-B01 remove/cancel, initial nested placement and exact document PASS")
    target=graph.locator("[data-board-node] rect").first
    target.scroll_into_view_if_needed()
    box=target.bounding_box()
    x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    before=head()
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+20,y+20,steps=6);page.mouse.up()
    expect(mounts).to_have_value('"MN"')
    expect(frame.locator("#studio-mount-info")).to_contain_text("запись не выполнена")
    xyz=[int(v.strip()) for v in origin.input_value().split(",")]
    assert xyz[0]>10000 and xyz[1]>10000 and xyz[2]==10000 and head()==before and project()==p
    origin.fill("30000,20000,10000")
    apply.click();confirm()
    p["physical"]["placements"]["MN"]["originUm"]=[30000,20000,10000]
    assert project()==p
    print("S6C4DB-B02 free XY drag, invariant Z, explicit exact commit PASS")
    mounts.select_option('"MN"')
    kind.select_option("rail")
    rails.select_option("R1");offset.fill("0")
    before=head();apply.click()
    expect(status).to_contain_text("RAIL_COLLISION")
    assert head()==before and project()==p
    offset.fill("35000");apply.click();confirm()
    p["physical"]["placements"]["MN"]={"node":["P","N"],"rail":"R1","startUm":35000}
    assert project()==p
    expect(boards).to_have_value("DB")
    mounts.select_option('"MN"');kind.select_option("free")
    board.select_option("DB2");origin.fill("10000,10000,10000")
    apply.click();confirm()
    p["physical"]["placements"]["MN"]={"node":["P","N"],"place":"DB2","originUm":[10000]*3}
    assert project()==p
    expect(boards).to_have_value("DB2")
    mounts.select_option('"MN"')
    before=head();apply.click();expect(status).to_contain_text("Сохранено")
    assert head()==before and project()==p
    select.select_option("P/2~x")
    assert project()==peer and head()==before
    expect(mode).to_have_value("edit");expect(mounts).to_have_value("")
    select.select_option("P1");assert project()==p
    print("S6C4DB-B03 both mount kinds, collision refusal, cross-board, no-op, isolation PASS")
    saved=Path(tmp)/"placement.html"
    with page.expect_download() as download:
        page.locator("#save").click()
    download.value.save_as(saved)
    frame=launch(saved)
    frame.locator("#studio-project").select_option("P1")
    doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-physical > summary").click()
    frame.locator("#studio-board").select_option("DB2")
    expect(frame.locator("#studio-board-svg [data-board-node]")).to_have_count(1)
    assert not errors,errors
    print("S6C4DB-B04 offline reopen PASS")
    browser.close()

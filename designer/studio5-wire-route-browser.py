"""S6-C4e-A: actual offline /5 sandbox, orthogonal physical wire route."""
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
    def head(): return page.locator("#head").input_value()
    def confirm(previous):
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        page.locator("#tx-confirm").click()
        expect(frame.locator("#studio-status")).to_contain_text("Сохранено",timeout=20000)
        assert head()!=previous,(head(),previous,frame.locator("#studio-status").text_content())
        expect(page.locator("#tx-preview")).not_to_be_visible()
    frame=launch(source)
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P/2~x")
    doc=frame.locator("#studio-document")
    def project(): return json.loads(doc.text_content())
    peer=project()
    select.select_option("P1")
    p=project()
    p["nodes"]["T1"]={"type":"Pin"};p["nodes"]["T2"]={"type":"Pin"}
    p["physical"]["placements"]["/T1"]={"place":"DB","originUm":[200000,150000,20000]}
    p["physical"]["placements"]["/T2"]={"place":"DB","originUm":[300000,200000,40000]}
    p["conductors"]["WRoute"]={"type":"Cu4","ends":[["T1","p"],["T2","n"]],"lengthM":0.5}
    p["connections"]["Trace"]={"ends":[["T1","p"],["T2","n"]]}
    before=head()
    frame.locator("#studio-nav-json").click();frame.locator("#studio-edit-text").locator("..").locator("summary").click()
    frame.locator("#studio-edit-text").fill(json.dumps(p,ensure_ascii=False))
    frame.locator("#studio-apply-json").click()
    confirm(before)
    assert project()==p,(project(),p)
    frame.locator("#studio-nav-physical").click()
    frame.locator('[data-board-view-mode="placement"]').click()
    frame.locator("#studio-wire-routes > summary").click()
    wire=frame.locator("#studio-wire-route")
    points=frame.locator("#studio-wire-points")
    auto=frame.locator("#studio-wire-auto")
    apply=frame.locator("#studio-wire-apply")
    info=frame.locator("#studio-wire-info")
    status=frame.locator("#studio-status")
    graph=frame.locator("#studio-board-svg")
    wire.select_option("WRoute")
    before=head()
    auto.click()
    automatic=[[200,150,20],[300,150,20],[300,201,20],[300,201,40]]
    def parsed(): return [[int(v.strip()) for v in line.split(",")] for line in points.input_value().splitlines()]
    assert parsed()==automatic and head()==before and project()==p
    expect(info).to_contain_text("запись не выполнена")
    expect(graph.locator("[data-wire-draft]")).to_have_count(1)
    apply.click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    assert head()==before and project()==p
    apply.click();confirm(before)
    p["physical"].setdefault("conductorRoutes",{})["WRoute"]={"frame":"DB","pointsMm":automatic}
    assert project()==p,(project(),p)
    expect(graph.locator('[data-board-wire="WRoute"]')).to_have_count(1)
    expect(frame.locator('[data-physical-wire="WRoute"]')).to_contain_text("0.171 м")
    print("S6C4EA-B01 automatic draft, cancellation, exact commit and projection PASS")
    wire.select_option("WRoute")
    before=head()
    points.fill("200,150,20\n300,201,40")
    expect(apply).to_be_disabled()
    points.fill("200,150,20\n300,150,20")
    apply.click()
    expect(status).to_contain_text("ROUTE_DIAGNOSTIC")
    assert head()==before and project()==p
    manual=[[200,150,20],[200,220,20],[300,220,20],[300,201,20],[300,201,40]]
    points.fill("\n".join(",".join(str(v) for v in pt) for pt in manual))
    assert head()==before and project()==p
    apply.click();confirm(before)
    p["physical"]["conductorRoutes"]["WRoute"]["pointsMm"]=manual
    assert project()==p,(project(),p)
    expect(frame.locator('[data-physical-wire="WRoute"]')).to_contain_text("0.209 м")
    expect(frame.locator('[data-physical-wire="WRoute"]')).to_contain_text("0.5 м")
    print("S6C4EA-B02 diagonal and endpoint refusal, manual detour and independent length PASS")
    wire.select_option("WRoute");before=head()
    apply.click();expect(status).to_contain_text("Сохранено")
    assert head()==before and project()==p
    select.select_option("P/2~x")
    assert project()==peer and head()==before
    expect(wire).to_have_value("")
    select.select_option("P1");assert project()==p
    saved=Path(tmp)/"routes.html"
    with page.expect_download() as download: page.locator("#save").click()
    download.value.save_as(saved)
    frame=launch(saved)
    frame.locator("#studio-project").select_option("P1")
    doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-nav-physical").click()
    frame.locator('[data-board-view-mode="placement"]').click()
    expect(frame.locator('[data-board-wire="WRoute"]')).to_have_count(1)
    assert not errors,errors
    print("S6C4EA-B03 no-op, project isolation, offline reopen PASS")
    frame.locator("#studio-wire-create > summary").click()
    key="New/~wire"
    frame.locator("#studio-wire-create-key").fill(key)
    frame.locator("#studio-wire-create-type").select_option("Cu4")
    graph=frame.locator("#studio-board-svg")
    graph.locator('[data-board-terminal=\'["T1","p"]\']').click()
    frame.locator("#studio-wire-create-terminal").select_option('["T2","n"]')
    frame.locator("#studio-wire-pick").click()
    expect(frame.locator("#studio-wire-create-info")).to_contain_text('["T1","p"] → ["T2","n"]')
    frame.locator("#studio-wire-create-preview").click()
    expect(graph.locator("[data-new-wire-draft]")).to_have_count(1)
    assert project()==p and head()==before
    frame.locator("#studio-wire-way-mode").check()
    surface=graph.locator("[data-board-surface]")
    box=surface.bounding_box()
    page.mouse.click(box["x"]+box["width"]*.5,box["y"]+box["height"]*(220/300))
    expect(frame.locator("#studio-wire-way-info")).to_contain_text("Укажите глубину")
    frame.locator("#studio-wire-depth").fill("20")
    x,y=box["x"]+box["width"]*.5,box["y"]+box["height"]*(220/300)
    original=graph.locator("[data-new-wire-draft]").get_attribute("points")
    page.mouse.move(x,y)
    cursor=graph.locator("[data-wire-cursor-preview]")
    expect(cursor).to_have_count(1)
    first=cursor.get_attribute("points")
    page.mouse.move(x+box["width"]*.05,y)
    expect(cursor).not_to_have_attribute("points",first)
    assert graph.locator("[data-new-wire-draft]").get_attribute("points")==original
    assert project()==p and head()==before
    frame.locator("#studio-wire-depth").hover()
    expect(cursor).to_have_count(0)
    expect(graph.locator("[data-new-wire-draft]")).to_be_visible()
    page.mouse.move(x,y)
    expect(cursor).to_have_count(1)
    page.mouse.click(x,y)
    expect(cursor).to_have_count(0)
    expect(frame.locator("#studio-wire-way-info")).to_contain_text("Промежуточных точек: 1")
    assert project()==p and head()==before
    frame.locator("#studio-wire-way-undo").click()
    expect(frame.locator("#studio-wire-way-info")).to_contain_text("Автоматический путь")
    frame.locator("#studio-nav-scheme").click()
    expect(frame.locator("#studio-nav-physical")).to_have_attribute("aria-pressed","true")
    frame.locator("#studio-wire-create-apply").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    assert project()==p and head()==before
    expect(graph.locator("[data-new-wire-draft]")).to_have_count(1)
    frame.locator("#studio-wire-create-apply").click()
    confirm(before)
    p["conductors"][key]={"type":"Cu4","ends":[["T1","p"],["T2","n"]],"lengthM":None}
    p["physical"]["conductorRoutes"][key]={"frame":"DB","pointsMm":automatic}
    assert project()==p
    expect(graph.locator('[data-board-wire="New/~wire"]')).to_have_count(1)
    assert not errors,errors
    print("UI-R2 actual terminal selection, guarded draft, cancellation and atomic wire+route PASS")
    browser.close()

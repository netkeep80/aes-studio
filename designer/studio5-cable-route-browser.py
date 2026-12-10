"""S6-C4e-C1: external cable shell routing in existing /5 editor."""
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
    p["nodes"]["O"]={"type":"Pin"};p["physical"]["placements"]["/O"]={"place":"DB","originUm":[240000,140000,10000]}
    before=head()
    frame.locator("#studio-nav-json").click();frame.locator("#studio-edit-text").locator("..").locator("summary").click()
    frame.locator("#studio-edit-text").fill(json.dumps(p,ensure_ascii=False))
    frame.locator("#studio-apply-json").click()
    confirm(before)
    assert project()==p,(project(),p)
    frame.locator("#studio-nav-physical").click()
    frame.locator('[data-board-view-mode="placement"]').click()
    frame.locator("#studio-wire-routes > summary").click()
    kind=frame.locator("#studio-route-kind")
    wire=frame.locator("#studio-wire-route")
    points=frame.locator("#studio-wire-points")
    auto=frame.locator("#studio-wire-auto")
    apply=frame.locator("#studio-wire-apply")
    info=frame.locator("#studio-wire-info")
    status=frame.locator("#studio-status")
    graph=frame.locator("#studio-board-svg")
    kind.select_option("cable")
    expect(wire.locator('option[value="C0"]')).to_have_count(0)
    expect(wire.locator('option[value="WP1"]')).to_have_count(0)
    wire.select_option("C1")
    expect(auto).to_be_disabled()
    before=head()
    def parsed(): return [[int(v.strip()) for v in line.split(",")] for line in points.input_value().splitlines()]
    def fill(pts): points.fill("\n".join(",".join(str(v) for v in pt) for pt in pts))
    fill([[200,150,20],[300,150,20]])
    apply.click();expect(status).to_contain_text("ROUTE_OBSTACLE")
    assert head()==before and project()==p
    auto.click();automatic=parsed()
    assert automatic[0]==[200,150,20] and automatic[-1]==[300,150,20]
    assert sum(sum(abs(x-y) for x,y in zip(a,b)) for a,b in zip(automatic,automatic[1:]))==120
    assert head()==before and project()==p
    apply.click();expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click();expect(status).to_contain_text("Отменено")
    assert head()==before and project()==p
    apply.click();confirm(before)
    p["physical"]["cableRoutes"]["C1"]={"frame":"DB","pointsMm":automatic}
    assert project()==p
    expect(graph.locator('[data-board-cable="C1"]')).to_have_count(1)
    expect(frame.locator('[data-physical-cable="C1"]')).to_contain_text("NOT_APPLICABLE")
    expect(frame.locator('[data-physical-cable="C1"]')).to_contain_text("12 м")
    print("S6C4EC1-B01 cable selection, obstacle avoidance, no implicit write, cancellation and exact commit PASS")
    wire.select_option("C1")
    before=head()
    manual=[[200,150,20],[200,130,20],[300,130,20],[300,150,20]]
    fill(manual)
    handle=graph.locator('[data-wire-segment="1"]')
    expect(handle).to_have_count(1)
    handle.scroll_into_view_if_needed()
    box=handle.bounding_box();x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x,y-14,steps=6);page.mouse.up()
    expect(info).to_contain_text("Перемещён сегмент")
    dragged=parsed()
    assert dragged[0]==manual[0] and dragged[-1]==manual[-1] and dragged[1][1]<130 and dragged[1][1]==dragged[2][1]
    assert all(pt[2]==20 for pt in dragged) and head()==before and project()==p
    apply.click();confirm(before)
    p["physical"]["cableRoutes"]["C1"]["pointsMm"]=dragged
    assert project()==p
    print("S6C4EC1-B02 shared pointer drag, preserved shell endpoints/Z and exact commit PASS")
    wire.select_option("C1");before=head()
    apply.click();expect(status).to_contain_text("Сохранено")
    assert head()==before and project()==p
    kind.select_option("wire")
    expect(wire.locator('option[value="C1"]')).to_have_count(0)
    kind.select_option("cable")
    wire.select_option("C1")
    select.select_option("P/2~x");assert project()==peer and head()==before
    expect(wire).to_have_value("")
    select.select_option("P1");assert project()==p
    saved=Path(tmp)/"routes.html"
    with page.expect_download() as download: page.locator("#save").click()
    download.value.save_as(saved)
    frame=launch(saved);frame.locator("#studio-project").select_option("P1")
    doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-nav-physical").click()
    frame.locator('[data-board-view-mode="placement"]').click()
    expect(frame.locator('[data-board-cable="C1"]')).to_have_count(1)
    assert not errors,errors
    print("S6C4EC1-B03 no-op, kind switch, isolation and offline reopen PASS")
    browser.close()

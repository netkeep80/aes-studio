"""S6-C4e-C2: one editor, exact nested owner and internal routes."""
import json, os, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(accept_downloads=True,offline=True,viewport={"width":1800,"height":1200})
    page=ctx.new_page()
    errors=[];dialogs=[]
    def on_dialog(d):
        dialogs.append(d.message)
        if d.message.startswith("Запустить JavaScript приложения"):
            d.accept()
        else:
            d.dismiss()
    page.on("dialog",on_dialog)
    page.on("pageerror",lambda e:errors.append(str(e)))
    def launch(path):
        page.goto(path.as_uri())
        page.wait_for_function("document.getElementById('head').value.length===64")
        page.locator("#launch-entry").click()
        return page.frame_locator("#entry-area iframe")
    def head(): return page.locator("#head").input_value()
    def confirm(previous):
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        candidate=page.locator("#tx-candidate").text_content().split(": ",1)[1]
        assert candidate!=previous,(candidate,previous)
        button=page.locator("#tx-confirm")
        button.focus()
        expect(button).to_be_focused()
        page.evaluate("""() => {
            window.__txEvents=[];
            document.addEventListener('click',e=>window.__txEvents.push({id:e.target.id,trusted:e.isTrusted}),true);
        }""")
        button.press("Space")
        try:
            expect(page.locator("#head")).to_have_value(candidate,timeout=20000)
            expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
            expect(page.locator("#tx-preview")).not_to_be_visible()
            assert any(e["id"]=="tx-confirm" and e["trusted"] for e in page.evaluate("window.__txEvents"))
        except AssertionError as exc:
            raise AssertionError((str(exc),{"source":previous,"candidate":candidate,"actual":head(),"host_status":page.locator("#status").text_content(),"entry_status":frame.locator("#studio-status").text_content(),"dialogs":dialogs,"page_errors":errors,"preview_visible":page.locator("#tx-preview").is_visible(),"events":page.evaluate("window.__txEvents")})) from exc
    frame=launch(source)
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P/2~x")
    doc=frame.locator("#studio-document")
    def project(): return json.loads(doc.text_content())
    peer=project()
    select.select_option("P1")
    p=project()
    frame.locator("#studio-nav-physical").click()
    scope=frame.locator("#studio-physical-scope")
    owner=frame.locator("#studio-route-owner")
    scope.select_option("owner");owner.select_option('["X","H","L"]')
    frame.locator("#studio-wire-routes > summary").click()
    kind=frame.locator("#studio-route-kind")
    wire=frame.locator("#studio-wire-route")
    points=frame.locator("#studio-wire-points")
    auto=frame.locator("#studio-wire-auto")
    apply=frame.locator("#studio-wire-apply")
    info=frame.locator("#studio-wire-info")
    status=frame.locator("#studio-status")
    graph=frame.locator("#studio-board-svg")
    wire.select_option("W");before=head()
    def parsed(): return [[int(v.strip()) for v in line.split(",")] for line in points.input_value().splitlines()]
    def fill(pts): points.fill("\n".join(",".join(str(v) for v in pt) for pt in pts))
    auto.click();assert parsed()==[[10,11,10],[40,11,10]] and head()==before and project()==p
    apply.click();expect(status).to_contain_text("Сохранено");assert head()==before and project()==p
    expect(wire).to_have_value("")
    wire.select_option("W")
    manual=[[10,11,10],[10,5,10],[40,5,10],[40,11,10]]
    fill(manual);apply.click();expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click();expect(status).to_contain_text("Отменено");assert head()==before and project()==p
    apply.click();confirm(before);p["physical"]["internalRoutes"]["/internal/X/H/L/W"]["pointsMm"]=manual
    assert project()==p
    owner.select_option('["Y","H","L"]');wire.select_option("W")
    expect(points).to_have_value("")
    auto.click();before=head();apply.click();confirm(before)
    key="/internal/Y/H/L/W"
    p["physical"]["internalRoutes"][key]={"pointsMm":[[10,11,10],[40,11,10]]}
    assert project()==p
    print("S6C4EC2-B01 exact owner selection, independent occurrence, auto, cancel and commit PASS")
    owner.select_option('["X","H"]');kind.select_option("cable");wire.select_option("C")
    before=head();fill([[0,50,50],[400,50,50]]);apply.click()
    expect(status).to_contain_text("ROUTE_OBSTACLE");assert head()==before and project()==p
    fill([[0,150,20],[400,150,20]]);auto.click();assert parsed()==[[0,150,20],[400,150,20]]
    detour=[[0,150,20],[0,170,20],[400,170,20],[400,150,20]];fill(detour)
    handle=graph.locator('[data-wire-segment="1"]');expect(handle).to_have_count(1)
    handle.scroll_into_view_if_needed();box=handle.bounding_box();x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x,y+12,steps=6);page.mouse.up()
    expect(info).to_contain_text("Перемещён сегмент");dragged=parsed()
    assert dragged[0]==detour[0] and dragged[-1]==detour[-1] and dragged[1][1]>170 and dragged[1][1]==dragged[2][1]
    assert all(pt[2]==20 for pt in dragged) and head()==before and project()==p
    apply.click();confirm(before);p["physical"]["internalRoutes"]["/internalCable/X/H/C"]["pointsMm"]=dragged
    assert project()==p
    expect(frame.locator('[data-physical-cable="C"]')).to_contain_text("NOT_APPLICABLE")
    expect(frame.locator('[data-physical-cable="C"]')).to_contain_text("0.8 м")
    print("S6C4EC2-B02 internal cable, obstacle refusal, auto, real drag and exact commit PASS")
    wire.select_option("C");before=head();apply.click();expect(status).to_contain_text("Сохранено");assert head()==before and project()==p
    scope.select_option("board");expect(owner).not_to_be_visible()
    scope.select_option("owner");expect(wire).to_have_value("")
    select.select_option("P/2~x");assert project()==peer and head()==before
    expect(wire).to_have_value("")
    select.select_option("P1");assert project()==p
    saved=Path(tmp)/"routes.html"
    with page.expect_download() as download: page.locator("#save").click()
    download.value.save_as(saved)
    frame=launch(saved);frame.locator("#studio-project").select_option("P1");doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-nav-physical").click()
    frame.locator("#studio-physical-scope").select_option("owner")
    frame.locator("#studio-route-owner").select_option('["X","H"]')
    expect(frame.locator('[data-board-cable="C"]')).to_have_count(1)
    assert not errors,errors
    print("S6C4EC2-B03 no-op, scope switch, isolation and offline reopen PASS")
    frame.locator("#studio-route-owner").select_option('["X","H","L"]')
    frame.locator("#studio-wire-create > summary").click()
    frame.locator("#studio-wire-create-key").fill("New/~wire")
    frame.locator("#studio-wire-create-type").select_option("Cu4")
    for addr in ('["X","H","L","K","p"]','["X","H","L","J","p"]'):
        frame.locator("#studio-wire-create-terminal").select_option(addr)
        frame.locator("#studio-wire-pick").click()
    frame.locator("#studio-wire-create-length").fill("0.12")
    frame.locator("#studio-wire-create-preview").click()
    expect(frame.locator("[data-new-wire-draft]")).to_have_count(1)
    expect(frame.locator("#studio-wire-create-apply")).to_be_disabled()
    frame.locator("#studio-wire-type-scope").check()
    frame.locator("#studio-wire-create-apply").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click();expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    assert project()==p and head()==before
    frame.locator("#studio-wire-create-apply").click();confirm(before)
    actual=project();key="/internal/X/H/L/New~1~0wire"
    assert actual["moduleTypes"]["PinBox"]["wires"]["New/~wire"]=={"type":"Cu4","ends":[["K","p"],["J","p"]]}
    assert actual["physical"]["internalLengths"][key]=={"lengthM":0.12}
    assert actual["physical"]["internalRoutes"][key]["pointsMm"][0]==[10,10,10]
    del actual["moduleTypes"]["PinBox"]["wires"]["New/~wire"]
    del actual["physical"]["internalLengths"][key];del actual["physical"]["internalRoutes"][key]
    assert actual==p
    print("UI-R2 actual internal wire, explicit type scope and occurrence-local geometry PASS")
    frame.locator("#studio-route-owner").select_option('["X","H"]')
    before=head();old=project()
    frame.locator("#studio-cable-create > summary").click()
    frame.locator("#studio-cable-create-key").fill("New/~cable")
    frame.locator("#studio-cable-create-type").select_option("DC2")
    frame.locator('[data-cable-core="p"][data-core-end="0"]').select_option('["X","H","L","K","p"]')
    frame.locator('[data-cable-core="p"][data-core-end="1"]').select_option('["X","H","R","K","p"]')
    frame.locator("#studio-cable-create-start").fill("0,150,20")
    frame.locator("#studio-cable-create-end").fill("400,150,20")
    frame.locator("#studio-cable-create-preview").click()
    expect(frame.locator("[data-new-cable-draft]")).to_have_count(1)
    expect(frame.locator("#studio-cable-create-apply")).to_be_disabled()
    frame.locator("#studio-cable-type-scope").check()
    frame.locator("#studio-cable-create-apply").click();confirm(before)
    key="/internalCable/X/H/New~1~0cable";actual=project()
    type_name=old["moduleTypes"][old["nodes"]["X"]["type"]]["parts"]["H"]["type"]
    old["moduleTypes"][type_name]["internalCables"]["New/~cable"]={"type":"DC2","lengthM":None,"assignments":{"p":{"ends":[["L","K","p"],["R","K","p"]]}}}
    old["physical"]["internalRoutes"][key]={"pointsMm":[[0,150,20],[400,150,20]]}
    assert actual==old
    print("UI-R2 actual internal cable creation, relative assignments and local shell PASS")
    browser.close()

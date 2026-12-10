"""S6-C4e-C3: common place route in real offline /5 editor."""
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
        if d.message.startswith("Запустить JavaScript приложения"): d.accept()
        else: d.dismiss()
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
        assert candidate!=previous
        button=page.locator("#tx-confirm");button.focus();expect(button).to_be_focused();button.press("Space")
        try:
            expect(page.locator("#head")).to_have_value(candidate,timeout=20000)
            expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
            expect(page.locator("#tx-preview")).not_to_be_visible()
        except AssertionError as exc:
            raise AssertionError((str(exc),{"source":previous,"candidate":candidate,"actual":head(),"host":page.locator("#status").text_content(),"entry":frame.locator("#studio-status").text_content(),"dialogs":dialogs,"errors":errors,"preview":page.locator("#tx-preview").is_visible()})) from exc
    frame=launch(source);select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P/2~x");doc=frame.locator("#studio-document")
    def project(): return json.loads(doc.text_content())
    peer=project();select.select_option("P1");p=project();ph=p["physical"]
    ph["places"]["DB2"]={"kind":"board","parent":"R","originUm":[800000,100000,1000000],"sizeUm":[400000,300000,200000]}
    ph["places"]["R2"]={"kind":"room","parent":"B","originUm":[6000000,500000,0],"sizeUm":[3000000,3000000,3000000]}
    ph["places"]["DB3"]={"kind":"board","parent":"R2","originUm":[100000,100000,1000000],"sizeUm":[400000,300000,200000]}
    for id_,place,origin in [("T1","DB",[100000,50000,20000]),("T2","DB2",[100000,50000,20000]),("T3","DB3",[100000,50000,20000]),("O","R",[500000,140000,1010000])]:
        p["nodes"][id_]={"type":"Pin"};ph["placements"]["/"+id_] ={"place":place,"originUm":origin}
    for id_,ends in [("WR",[["T1","p"],["T2","p"]]),("WB",[["T1","n"],["T3","p"]])]:
        p["conductors"][id_]={"type":"Cu4","ends":ends,"lengthM":12};p["connections"][id_]={"ends":ends}
    before=head();frame.locator("#studio-nav-json").click();frame.locator("#studio-edit-text").locator("..").locator("summary").click()
    frame.locator("#studio-edit-text").fill(json.dumps(p,ensure_ascii=False));frame.locator("#studio-apply-json").click();confirm(before)
    assert project()==p
    frame.locator("#studio-nav-physical").click()
    scope=frame.locator("#studio-physical-scope");place=frame.locator("#studio-route-place")
    scope.select_option("common");place.select_option("R");frame.locator("#studio-wire-routes > summary").click()
    kind=frame.locator("#studio-route-kind");wire=frame.locator("#studio-wire-route");points=frame.locator("#studio-wire-points")
    auto=frame.locator("#studio-wire-auto");apply=frame.locator("#studio-wire-apply");status=frame.locator("#studio-status");info=frame.locator("#studio-wire-info");graph=frame.locator("#studio-board-svg")
    def parsed(): return [[int(v.strip()) for v in line.split(",")] for line in points.input_value().splitlines()]
    def fill(pts): points.fill("\n".join(",".join(str(v) for v in pt) for pt in pts))
    expect(graph.locator("[data-common-frame]")).to_have_count(2)
    expect(wire.locator('option[value="WB"]')).to_have_count(0)
    wire.select_option("WR");before=head()
    fill([[200,150,1020],[900,150,1020]]);apply.click();expect(status).to_contain_text("ROUTE_OBSTACLE");assert head()==before and project()==p
    auto.click();route=parsed()
    assert route[0]==[200,150,1020] and route[-1]==[900,150,1020]
    assert sum(sum(abs(x-y) for x,y in zip(a,b)) for a,b in zip(route,route[1:]))==720
    assert head()==before and project()==p
    apply.click();expect(page.locator("#tx-preview")).to_be_visible();page.locator("#tx-cancel").click();expect(status).to_contain_text("Отменено");assert head()==before and project()==p
    apply.click();confirm(before);ph.setdefault("conductorRoutes",{})["WR"]={"frame":"R","pointsMm":route};assert project()==p
    place.select_option("B");expect(wire.locator('option[value="WR"]')).to_have_count(0);wire.select_option("WB")
    auto.click();route=parsed();assert route[0]==[700,651,1020] and route[-1]==[6200,650,1020]
    before=head();apply.click();confirm(before);ph["conductorRoutes"]["WB"]={"frame":"B","pointsMm":route};assert project()==p
    print("S6C4EC3-B01 room and building, exact endpoints, obstacle refusal, auto, cancel and commit PASS")
    place.select_option("R");kind.select_option("cable");wire.select_option("C1");before=head()
    fill([[200,150,1020],[900,150,1020]]);auto.click();route=parsed();assert route[0]==[200,150,1020] and route[-1]==[900,150,1020]
    # At room scale use a large, clear detour; actual pointer movement must preserve endpoints/Z.
    manual=[[200,150,1020],[200,400,1020],[900,400,1020],[900,150,1020]];fill(manual)
    handle=graph.locator('[data-wire-segment="1"]');expect(handle).to_have_count(1)
    handle.scroll_into_view_if_needed();box=handle.bounding_box();x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x,y+12,steps=6);page.mouse.up()
    expect(info).to_contain_text("Перемещён сегмент");dragged=parsed()
    assert dragged[0]==manual[0] and dragged[-1]==manual[-1] and dragged[1][1]>400 and dragged[1][1]==dragged[2][1]
    assert all(pt[2]==1020 for pt in dragged) and head()==before and project()==p
    apply.click();confirm(before);ph["cableRoutes"]["C1"]={"frame":"R","pointsMm":dragged};assert project()==p
    expect(frame.locator('[data-physical-cable="C1"]')).to_contain_text("NOT_APPLICABLE")
    expect(frame.locator('[data-physical-cable="C1"]')).to_contain_text("12 м")
    print("S6C4EC3-B02 shared cable editor, real drag and exact commit PASS")
    wire.select_option("C1");before=head();apply.click();expect(status).to_contain_text("Сохранено");assert head()==before and project()==p
    scope.select_option("board");expect(place).not_to_be_visible()
    scope.select_option("common");expect(wire).to_have_value("")
    select.select_option("P/2~x");assert project()==peer and head()==before
    select.select_option("P1");assert project()==p
    saved=Path(tmp)/"routes.html"
    with page.expect_download() as download: page.locator("#save").click()
    download.value.save_as(saved)
    frame=launch(saved);frame.locator("#studio-project").select_option("P1");doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-nav-physical").click();frame.locator("#studio-physical-scope").select_option("common");frame.locator("#studio-route-place").select_option("R")
    expect(frame.locator('[data-board-cable="C1"]')).to_have_count(1)
    assert not errors,errors
    print("S6C4EC3-B03 no-op, frame switch, isolation and offline reopen PASS")
    frame.locator("#studio-cable-create > summary").click()
    frame.locator("#studio-cable-create-key").fill("Cable/~new")
    frame.locator("#studio-cable-create-type").select_option("DC2")
    frame.locator('[data-cable-core="p"][data-core-end="0"]').select_option('["T1","p"]')
    frame.locator('[data-cable-core="p"][data-core-end="1"]').select_option('["T2","p"]')
    frame.locator('[data-cable-core="n"][data-core-end="0"]').select_option('["T1","n"]')
    frame.locator("#studio-cable-create-start").fill("200,150,1020")
    frame.locator("#studio-cable-create-end").fill("900,150,1020")
    frame.locator("#studio-cable-create-preview").click()
    expect(frame.locator("[data-new-cable-draft]")).to_have_count(1)
    assert project()==p and head()==before
    frame.locator("#studio-nav-scheme").click()
    expect(frame.locator("#studio-nav-physical")).to_have_attribute("aria-pressed","true")
    frame.locator("#studio-cable-create-apply").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click();expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    assert project()==p and head()==before
    frame.locator("#studio-cable-create-apply").click();confirm(before)
    actual=project();key="Cable/~new"
    assert actual["cables"][key]=={"type":"DC2","lengthM":None,"assignments":{"p":{"ends":[["T1","p"],["T2","p"]]},"n":{"ends":[["T1","n"],None]}}}
    assert actual["physical"]["cableRoutes"][key]["frame"]=="R"
    assert actual["physical"]["cableRoutes"][key]["pointsMm"][0]==[200,150,1020] and actual["physical"]["cableRoutes"][key]["pointsMm"][-1]==[900,150,1020]
    del actual["cables"][key];del actual["physical"]["cableRoutes"][key];assert actual==p
    print("UI-R2 actual common cable creation, incomplete core, cancel and atomic shell PASS")
    original=project();before=head()
    frame.locator("#studio-cable-edit-mode").select_option("edit")
    frame.locator("#studio-cable-existing").select_option(key)
    frame.locator('[data-cable-core="p"][data-core-end="0"]').select_option("")
    frame.locator('[data-cable-core="p"][data-core-end="1"]').select_option("")
    frame.locator("#studio-cable-create-apply").click();confirm(before)
    del original["cables"][key]["assignments"]["p"];assert project()==original
    print("UI-R2 actual edit core assignment preserves shell and all other data PASS")
    browser.close()

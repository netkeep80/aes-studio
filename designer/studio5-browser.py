"""S6-A: exercise the exact released host, its sandbox RPC and trusted confirmation."""
import os
import json
import hashlib
import re
import shutil
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

source = Path(sys.argv[1]).resolve()
version = sys.argv[2]
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome = os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser = pw.chromium.launch(executable_path=chrome)
    context = browser.new_context(accept_downloads=True, offline=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    # The shipped product is tested separately from the adversarial carrier.
    if len(sys.argv) > 3:
        product = context.new_page()
        product.set_viewport_size({"width":1600,"height":900})
        product.goto(Path(sys.argv[3]).resolve().as_uri())
        product.wait_for_function("document.getElementById('head').value.length===64")
        product.once("dialog", lambda dialog: dialog.accept())
        product.locator("#launch-entry").click()
        app = product.frame_locator("#entry-area iframe")
        expect(app.locator("#studio-project option")).to_have_count(1)
        expect(app.locator("#studio-project option")).to_contain_text("Учебный стенд AC/DC")
        expect(app.locator("#studio-nav-physical")).to_have_attribute("aria-pressed","true")
        expect(app.locator("#studio-board")).to_have_value("Главный щит")
        expect(app.locator("#studio-board-nav button")).to_have_count(3)
        expect(app.locator("#studio-board-svg [data-board-rail]")).to_have_count(2)
        expect(app.locator("#studio-board-svg [data-board-node]")).to_have_count(12)
        before_projection_head=product.locator("#head").input_value()
        before_projection_doc=app.locator("#studio-document").text_content()
        schematic=app.locator("#studio-board-svg").get_attribute("viewBox")
        app.locator('[data-board-view-mode="placement"]').click()
        expect(app.locator("#studio-board-svg")).to_have_attribute("data-board-view","placement")
        physical_geometry=app.locator("#studio-board-svg").evaluate("""s=>Array.from(s.querySelectorAll('[data-board-node] rect:first-child,[data-board-terminal],[data-board-wire]'),n=>[n.tagName,...['x','y','width','height','cx','cy','points'].map(k=>n.getAttribute(k))])""")
        app.locator('[data-board-view-mode="wiring"]').click()
        expect(app.locator("#studio-board-svg")).to_have_attribute("data-board-view","wiring")
        expect(app.locator("#studio-board-svg")).to_have_attribute("viewBox",schematic)
        app.locator('[data-board-view-mode="placement"]').click()
        assert app.locator("#studio-board-svg").evaluate("""s=>Array.from(s.querySelectorAll('[data-board-node] rect:first-child,[data-board-terminal],[data-board-wire]'),n=>[n.tagName,...['x','y','width','height','cx','cy','points'].map(k=>n.getAttribute(k))])""")==physical_geometry
        app.locator('[data-board-view-mode="wiring"]').click()
        assert product.locator("#head").input_value()==before_projection_head and app.locator("#studio-document").text_content()==before_projection_doc
        expect(app.locator("#studio-focus-wires")).to_have_attribute("aria-pressed","true")
        expect(app.locator("#studio-brand .brandmark svg")).to_have_count(1)
        expect(app.locator("#studio-board-svg .drawnDevice")).to_have_count(12)
        expect(app.locator("#studio-physical-inspector #studio-device-inspect ~ #studio-physical-operations")).to_have_count(1)
        expect(app.locator("#studio-board-svg [data-board-terminal]")).to_have_count(38)
        expected=json.loads(before_projection_doc)
        local=set(n.get_attribute("data-board-terminal") for n in app.locator("#studio-board-svg [data-board-terminal]").all())
        external={k for k,w in expected["conductors"].items() if any(json.dumps(a,ensure_ascii=False,separators=(",",":")) in local for a in w["ends"])}
        assert set(app.locator("#studio-board-svg [data-board-wire]").evaluate_all("(xs)=>xs.map(x=>x.getAttribute('data-board-wire'))"))==external
        # Rail module numbering is shown only when conditional geometry preserves slot alignment.
        app.locator('[data-board-view-mode="placement"]').click()
        expect(app.locator("#studio-board-svg [data-rail-module]")).to_have_count(24)
        app.locator('[data-board-view-mode="wiring"]').click()
        for kind,count in (("breaker",4),("changeover",1),("timer",1),("contactor",1),("rcd",1),("terminal",4)):
            expect(app.locator(f'#studio-board-svg [data-facade="{kind}"]')).to_have_count(count)
        head = product.locator("#head").input_value()
        original_doc=app.locator("#studio-document").text_content()
        for w,h in ((1600,780),(1280,720)):
            product.set_viewport_size({"width":w,"height":h})
            for mode in ("wiring","placement"):
                app.locator(f'[data-board-view-mode="{mode}"]').click()
                qd=app.locator('[data-board-node=\'["node","QD1"]\'] > rect').first
                qd.scroll_into_view_if_needed();box=qd.bounding_box()
                x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
                product.mouse.move(x,y);product.mouse.down();product.mouse.move(x,y+1);product.mouse.up()
                expect(app.locator("#studio-device-name")).to_have_text("QD1")
                if mode=="wiring":
                    expect(app.locator("#studio-board-svg [data-board-conductor].studio-device-wire")).to_have_count(8)
                    if os.environ.get("AES_UI_CAPTURE_DIR"):
                        capture_dir=Path(os.environ["AES_UI_CAPTURE_DIR"]);capture_dir.mkdir(parents=True,exist_ok=True)
                        product.screenshot(path=str(capture_dir/f"demo-QD1-wiring-{w}x{h}.png"),animations="disabled")
                    for key in ("EL1N","EL2N","EL3N"):
                        exit=app.locator(f'[data-board-exit=\'["external","{key}"]\']')
                        expect(exit).to_contain_text(key)
                        expect(exit).to_contain_text(key[:-1]+" / N")
                        exit.click()
                        expect(app.locator("#studio-wiring-selection")).to_have_attribute("data-selected-conductor",f'["external","{key}"]')
                expect(app.locator("#studio-mount-discard")).to_be_disabled()
                expect(app.locator("#studio-mount-apply")).to_be_disabled()
                expect(app.locator("#studio-discard")).to_be_disabled()
                app.locator("#studio-nav-network").click()
                expect(app.locator("#studio-nav-network")).to_have_attribute("aria-pressed","true")
                app.locator("#studio-nav-physical").click()
                assert product.locator("#head").input_value()==head and app.locator("#studio-document").text_content()==original_doc
        product.set_viewport_size({"width":1600,"height":900})
        app.locator('[data-board-view-mode="placement"]').click()
        qd=app.locator('[data-board-node=\'["node","QD1"]\'] > rect').first
        qd.scroll_into_view_if_needed();box=qd.bounding_box()
        x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
        product.mouse.move(x,y);product.mouse.down();product.mouse.move(x,y+8);product.mouse.up()
        expect(app.locator("#studio-mount-discard")).to_be_disabled()
        old=int(app.locator("#studio-mount-offset").input_value())
        app.locator("#studio-mount-offset").fill(str(old+1000))
        expect(app.locator("#studio-discard")).to_be_enabled()
        app.locator("#studio-nav-network").click()
        expect(app.locator("#studio-nav-physical")).to_have_attribute("aria-pressed","true")
        expect(app.locator("#studio-status")).to_contain_text("Отменить монтаж")
        app.locator("#studio-discard").click()
        expect(app.locator("#studio-mount-discard")).to_be_disabled()
        expect(app.locator("#studio-mount-offset")).to_have_value(str(old))
        assert product.locator("#head").input_value()==head and app.locator("#studio-document").text_content()==original_doc
        app.locator('[data-board-view-mode="wiring"]').click()
        print("GUI76 R4 QD1 actual one-pixel click at two viewports, vertical no-op and header discard PASS")
        app.locator("#studio-board-svg [data-board-node]").filter(has_text="QF1").first.click()
        expect(app.locator("#studio-mount-info")).to_contain_text("QF1")
        expect(app.locator("#studio-device-name")).to_have_text("QF1")
        expect(app.locator("#studio-device-links [data-device-link]")).to_have_count(4)
        expect(app.locator("#studio-device-links")).to_contain_text("SA1")
        expect(app.locator("#studio-board-svg [data-board-conductor].studio-device-wire")).to_have_count(4)
        expect(app.locator("#studio-board-svg .studio-device-terminal")).to_have_count(4)
        visible_routes=app.locator("#studio-board-svg [data-board-wire]:not(.studio-device-wire):not([data-route-diagnostic=FAIL])")
        assert visible_routes.count()>0
        assert float(visible_routes.first.evaluate("n=>getComputedStyle(n).opacity"))<1
        app.locator("#studio-focus-wires").click()
        expect(app.locator("#studio-focus-wires")).to_have_attribute("aria-pressed","false")
        assert float(visible_routes.first.evaluate("n=>getComputedStyle(n).opacity"))==1
        app.locator("#studio-focus-wires").click()
        assert product.locator("#head").input_value()==head
        app.locator("#studio-device-links button.linkchip").filter(has_text="SA1").first.click()
        expect(app.locator("#studio-device-name")).to_have_text("SA1")
        app.locator("#studio-board-svg [data-board-node]").filter(has_text="QF1").first.click()
        assert product.locator("#head").input_value()==head
        if os.environ.get("AES_UI_CAPTURE_DIR"):
            directory=Path(os.environ["AES_UI_CAPTURE_DIR"]);directory.mkdir(parents=True,exist_ok=True)
            product.screenshot(path=str(directory/"demo-main-QF1-1600x900.png"),animations="disabled")
            product.set_viewport_size({"width":1280,"height":720})
            product.screenshot(path=str(directory/"demo-main-QF1-1280x720.png"),animations="disabled")
            # Evidence of the rest of the same workspace, not a visual PASS.
            for w,h in ((1600,900),(1280,720)):
                product.set_viewport_size({"width":w,"height":h})
                for key in ("scheme","plan","network","calculation","inventory"):
                    nav=key
                    app.locator("#studio-nav-"+nav).click()
                    expect(app.locator("#studio-nav-"+nav)).to_have_attribute("aria-pressed","true")
                    if key in ("plan","network"):
                        app.locator("#studio-global-mode").select_option("aggregate" if key=="plan" else "detail")
                    if key=="plan":
                        expect(app.locator("#studio-global-svg [data-global-group]")).not_to_have_count(0)
                    if key=="network":
                        app.locator("#studio-detail-layout").select_option("vertical")
                        expect(app.locator("#studio-detail-svg [data-detail-card]")).to_have_count(28)
                        expect(app.locator("#studio-detail-svg [data-detail-group-label]")).to_have_count(6)
                        product.screenshot(path=str(directory/f"demo-network-vertical-{w}x{h}.png"),animations="disabled")
                        app.locator("#studio-detail-layout").select_option("free")
                        expect(app.locator("#studio-detail-svg [data-detail-card]")).to_have_count(28)
                        expect(app.locator("#studio-detail-svg [data-detail-bus]")).to_have_count(1)
                        assert len(set(app.locator("#studio-detail-svg [data-detail-card]").evaluate_all("(xs)=>xs.map(x=>x.getAttribute('x'))")))>1
                        expect(app.locator("#studio-detail-svg [data-detail-group-label]")).not_to_have_count(0)
                        before_layout=app.locator("#studio-document").text_content()
                        app.locator("#studio-detail-reset").click()
                        expect(app.locator("#studio-detail-discard")).to_be_enabled()
                        assert len(set(app.locator("#studio-detail-svg [data-detail-card]").evaluate_all("(xs)=>xs.map(x=>x.getAttribute('x'))")))==6
                        app.locator("#studio-detail-arrange").click()
                        expect(app.locator("#studio-detail-status")).to_contain_text("Авторасстановка")
                        assert len(set(app.locator("#studio-detail-svg [data-detail-card]").evaluate_all("(xs)=>xs.map(x=>x.getAttribute('x'))")))>1
                        assert product.locator("#head").input_value()==head and app.locator("#studio-document").text_content()==before_layout
                        if app.locator("#studio-detail-discard").is_enabled():
                            app.locator("#studio-detail-discard").click()
                        expect(app.locator("#studio-detail-save")).to_be_disabled()
                        terminal=app.locator("#studio-detail-terminal")
                        terminal.select_option('["QF1","L-out"]')
                        expect(app.locator('#studio-detail-svg [data-detail-wire=\'["external","W1"]\']')).to_have_attribute("stroke-width","5")
                        terminal.select_option("")
                    if key=="calculation":
                        app.locator("#studio-scenario").select_option("AC")
                        app.locator("#studio-calculate").click()
                        expect(app.locator("#studio-calculation-result")).to_contain_text("Мощность на объявленных границах")
                        expect(app.locator("#studio-calculation-result")).to_contain_text("UPS1 / AC-out")
                        expect(app.locator("#studio-calculation-result")).to_contain_text("P, Вт: 690")
                        product.screenshot(path=str(directory/f"demo-calculation-AC-{w}x{h}.png"),animations="disabled")
                        app.locator("#studio-scenario").select_option("DC")
                        app.locator("#studio-calculate").click()
                        expect(app.locator("#studio-calculation-result")).to_contain_text("MP1 / DC")
                        expect(app.locator("#studio-calculation-result")).to_contain_text("P, Вт: 12")
                    if key=="inventory":
                        tab=app.locator('[data-inventory-tab="Кабели"]')
                        tab.click();tab.hover()
                        assert tab.evaluate("(e)=>getComputedStyle(e).backgroundColor")=="rgb(38, 54, 51)"
                        expect(app.locator('#studio-inventory-table [data-inventory-address=\'["cable","C-RES"]\']')).to_be_visible()
                        expect(app.locator('#studio-inventory-table [data-inventory-address=\'["cable","C-RES"]\']')).to_contain_text("2 / 1 / 0")
                        product.screenshot(path=str(directory/f"demo-inventory-cables-{w}x{h}.png"),animations="disabled")
                        app.locator('[data-inventory-tab="Жилы"]').click()
                        expect(app.locator('#studio-inventory-table [data-inventory-address=\'["core","C-RES","reserve"]\']')).to_be_visible()
                        expect(app.locator('#studio-inventory-table [data-inventory-address=\'["core","C-RES","reserve"]\']')).to_contain_text("Свободна")
                        app.locator('[data-inventory-tab="Аппараты"]').click()
                    product.screenshot(path=str(directory/f"demo-{key}-{w}x{h}.png"),animations="disabled")
            assert product.locator("#head").input_value()==head
            if len(sys.argv)>4 and sys.argv[4]:
                reference=context.new_page()
                reference.goto(Path(sys.argv[4]).resolve().as_uri()+"?project=demo")
                expect(reference.locator("#release")).to_have_text("2.2.57")
                for w,h in ((1600,900),(1280,720)):
                    reference.set_viewport_size({"width":w,"height":h})
                    reference.locator('#side [data-act="nav"][data-page="board"]').click()
                    reference.locator('.boarddrawing g[data-node="q1"]').press("Enter")
                    expect(reference.locator(".inspector .identity b")).to_have_text("QF1")
                    reference.screenshot(path=str(directory/f"reference-main-QF1-{w}x{h}.png"),animations="disabled")
                    for key,nav in (("plan","overview"),("network","network"),("calculation","calc"),("inventory","inventory")):
                        control=reference.locator(f'#side [data-act="nav"][data-page="{nav}"]')
                        control.click()
                        expect(control).to_have_class(re.compile(r"\bon\b"))
                        reference.screenshot(path=str(directory/f"reference-{key}-{w}x{h}.png"),animations="disabled")
                reference.close()
        # Real pointer drag of a connected device in the distributed demo.
        product.set_viewport_size({"width":1600,"height":900})
        app.locator("#studio-nav-physical").click()
        app.locator("#studio-board").select_option("Главный щит")
        app.locator('[data-board-view-mode="placement"]').click()
        graph=app.locator("#studio-board-svg")
        device=graph.locator('[data-board-node=\'["node","QF1"]\'] > rect').first
        rail=graph.locator('[data-rail-target=\'["rail","Главный щит / 2"]\']')
        document=app.locator("#studio-document")
        original=json.loads(document.text_content())
        device.scroll_into_view_if_needed()
        a=device.bounding_box();b=rail.bounding_box()
        x,y=a["x"]+a["width"]/2,a["y"]+a["height"]/2
        product.mouse.move(x,y);product.mouse.down()
        product.mouse.move(b["x"]+b["width"]*.5+a["width"]/2,b["y"]+b["height"]/2+a["height"]/2,steps=10)
        product.mouse.up()
        expect(app.locator("#studio-mount-rail")).to_have_value("Главный щит / 2")
        offset=int(app.locator("#studio-mount-offset").input_value())
        assert abs(offset-108000)<=1000 and offset%1000==0
        assert product.locator("#head").input_value()==head and json.loads(document.text_content())==original
        apply=app.locator("#studio-mount-apply")
        apply.click()
        expect(product.locator("#tx-preview")).to_be_visible(timeout=20000)
        product.locator("#tx-cancel").click()
        expect(app.locator("#studio-status")).to_contain_text("Отменено")
        assert product.locator("#head").input_value()==head and json.loads(document.text_content())==original
        apply.click()
        expect(product.locator("#tx-preview")).to_be_visible(timeout=20000)
        candidate=product.locator("#tx-candidate").text_content().split(": ",1)[1]
        assert candidate!=head
        product.locator("#tx-confirm").click()
        expect(product.locator("#head")).to_have_value(candidate,timeout=20000)
        expect(app.locator("#studio-status")).to_contain_text("Сохранено")
        changed=json.loads(document.text_content())
        assert changed["physical"]["placements"]["/QF1"]=={"rail":"Главный щит / 2","startUm":offset}
        for field in ("nodes","moduleTypes","connections","conductors","cables","initial","scenarios","layout"):
            assert changed[field]==original[field],field
        for key in ("W1","W1N","AC1L","AC1N"):
            assert changed["physical"]["conductorRoutes"][key]!=original["physical"]["conductorRoutes"][key],key
        assert changed["physical"]["conductorRoutes"]["W7"]==original["physical"]["conductorRoutes"]["W7"]
        expect(app.locator('[data-physical-wire="W1"]')).to_contain_text("концы: PASS; препятствия: PASS")
        if os.environ.get("AES_UI_CAPTURE_DIR"):
            device.click()
            product.screenshot(path=str(directory/"demo-QF1-moved-1600x900.png"),animations="disabled")
        saved=Path(tmp)/"demo-moved.html"
        with product.expect_download() as download:
            product.locator("#save").click()
        download.value.save_as(saved)
        product.goto(saved.as_uri())
        product.wait_for_function("document.getElementById('head').value.length===64")
        product.once("dialog",lambda d:d.accept())
        product.locator("#launch-entry").click()
        app=product.frame_locator("#entry-area iframe")
        expect(app.locator("#studio-board")).to_have_value("Главный щит")
        assert product.locator("#head").input_value()==candidate and json.loads(app.locator("#studio-document").text_content())==changed
        expect(app.locator('[data-physical-wire="W1"]')).to_contain_text("концы: PASS; препятствия: PASS")
        print("GUI76 A3 actual connected drag, cancellation, atomic route commit and offline reopen PASS")
        product.close()
    page.goto(source.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    assert page.evaluate('HTML_DBMS.VERSION==="HTML_DBMS/5"')
    initial = page.locator("#head").input_value()
    page.once("dialog", lambda dialog: dialog.accept() if dialog.message.startswith("Запустить JavaScript приложения") else dialog.dismiss())
    page.locator("#launch-entry").click()
    frame = page.frame_locator("#entry-area iframe")
    expect(frame.locator("h1")).to_have_text("AES Studio "+version, timeout=20000)
    frame.locator("#studio-about").click()
    expect(frame.locator("#studio-about-dialog")).to_be_visible()
    expect(frame.locator("#studio-about-dialog h2")).to_have_text("AES Studio "+version)
    frame.locator("#studio-about-close").click()
    expect(frame.locator("#studio-about-dialog")).not_to_be_visible()
    select = frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3)
    capture_dir=os.environ.get("AES_UI_CAPTURE_DIR")
    def capture(name):
        if capture_dir:
            directory=Path(capture_dir);directory.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(directory/(name+".png")),animations="disabled")
    expect(frame.locator("#studio-nav-scheme")).to_have_attribute("aria-pressed","true")
    expect(frame.locator("#studio-scheme")).to_be_visible()
    for panel in ("#studio-physical","#studio-global","#studio-inventory-panel","#studio-library-panel","#studio-calculation-panel","#studio-project-panel","#studio-json-panel"):
        expect(frame.locator(panel)).to_be_hidden()
    assert frame.locator("#studio-top").evaluate("e => getComputedStyle(e).position") in ("sticky","static")
    assert frame.locator("#studio-shell").evaluate("e => e.scrollWidth <= document.documentElement.clientWidth + 1")
    assert frame.locator("#studio-diagram-host").evaluate("e => getComputedStyle(e).overflowX === 'auto' && getComputedStyle(e).overflowY === 'auto'")
    expect(frame.locator("#studio-nav-scheme")).to_have_attribute("aria-pressed","true")
    expect(frame.locator("#studio-scheme-inspector")).to_be_visible()
    graphic=frame.locator("#studio-diagram")
    before=graphic.get_attribute("viewBox")
    frame.locator("#studio-electrical-canvas-wide").click()
    expect(frame.locator("#studio-scheme-inspector")).not_to_be_visible()
    frame.locator("#studio-electrical-canvas-wide").click()
    expect(frame.locator("#studio-scheme-inspector")).to_be_visible()
    assert page.locator("#head").input_value()==initial
    frame.locator("#studio-electrical-canvas-out").click()
    expect(frame.locator("#studio-electrical-canvas-percent")).to_have_text("83%")
    assert graphic.get_attribute("viewBox")==before
    frame.locator("#studio-electrical-canvas-actual").click()
    original_svg=graphic.evaluate("e => e.innerHTML")
    original_document=frame.locator("#studio-document").text_content()
    frame.locator('#studio-layout-density').select_option('224')
    frame.locator("#studio-layout-arrange").click()
    expect(frame.locator("#studio-layout-status")).to_contain_text("черновик не сохранён")
    assert graphic.evaluate("e => new Set([...e.querySelectorAll('[data-occurrence]>rect')].map(r=>r.getAttribute('x'))).size")>1
    assert frame.locator("#studio-document").text_content()==original_document
    assert page.locator("#head").input_value()==initial
    assert graphic.locator('[data-occurrence]>rect').first.get_attribute('width')=='224'
    tree=frame.locator('#studio-occurrence-tree [data-studio-occurrence]')
    assert tree.count()==graphic.locator('[data-occurrence]').count()
    nested=tree.filter(has_text='M · Cross').first
    nested.click()
    expect(nested).to_have_attribute('aria-pressed','true')
    expect(graphic.locator('.studio-focused')).to_have_count(1)
    assert page.locator('#head').input_value()==initial
    frame.locator("#studio-electrical-canvas-fit").click()
    fit_percent=int(frame.locator("#studio-electrical-canvas-percent").text_content().replace("%",""))
    tree_box=frame.locator("#studio-occurrence-tree")
    tree_box.evaluate("e => e.scrollTop=e.scrollHeight")
    expect(frame.locator("#studio-nav-scheme")).to_be_in_viewport()
    expect(frame.locator("#studio-nav-project")).to_be_in_viewport()
    frame.locator("#studio-electrical-canvas-wide").click()
    frame.locator("#studio-electrical-canvas-fit-width").click()
    width_percent=int(frame.locator("#studio-electrical-canvas-percent").text_content().replace("%",""))
    assert width_percent>fit_percent and page.locator("#head").input_value()==initial
    capture("01-electrical")
    frame.locator("#studio-electrical-canvas-wide").click()
    frame.locator("#studio-electrical-canvas-actual").click()
    frame.locator("#studio-layout-discard").click()
    assert graphic.evaluate("e => e.innerHTML")==original_svg
    assert page.locator("#head").input_value()==initial
    print("UI-R2 actual automatic arrangement, no transaction and exact discard PASS")
    frame.locator("#studio-nav-inventory").click()
    expect(frame.locator("#studio-inventory-panel")).to_be_visible()
    expect(frame.locator("#studio-inventory-table table")).to_have_count(5)
    totals=frame.locator('[data-inventory-summary=\'["cables",null]\']')
    expect(totals.locator("td").nth(2)).to_have_text("5")
    expect(totals.locator("td").nth(4)).to_have_text("2")
    expect(totals.locator("td").nth(5)).to_have_text("Неизвестно")
    select.select_option("P1")
    expect(frame.locator('[data-inventory-summary=\'["cables","DC2"]\'] td').nth(3)).to_have_text("24")
    select.select_option("P/2~x")
    expect(frame.locator('[data-inventory-summary=\'["cables","DC2"]\'] td').nth(3)).to_have_text("15")
    expect(frame.locator("#studio-inventory-table [data-inventory-address]")).not_to_have_count(0)
    capture("06-inventory")
    assert page.locator("#head").input_value()==initial
    print("UI-R2 actual sidebar, zoom without geometry changes and addressable inventory PASS")
    frame.locator("#studio-nav-calculation").click()
    expect(frame.locator("#studio-calculation-result table")).to_have_count(0)
    frame.locator("#studio-scenario").select_option("M2")
    modes=frame.locator("#studio-calculation-modes")
    if not modes.evaluate("n=>n.open"):
        modes.locator("summary").click()
    for address in ("/A/K","/B/K"):
        frame.locator('[data-calculation-occurrence="'+address+'"]').select_option("closed")
    frame.locator("#studio-calculate").click()
    expect(frame.locator("#studio-calculation-status")).to_contain_text("FAIL")
    expect(frame.locator("#studio-calculation-result table")).to_have_count(2)
    expect(frame.locator('#studio-calculation-result td[data-verdict="FAIL"]').first).to_contain_text("Не соответствует (FAIL)")
    expect(frame.locator("#studio-calculation-result")).to_contain_text("Существование режима не доказано")
    assert page.locator("#head").input_value()==initial
    frame.locator("#studio-calculation-evidence > summary").click()
    injection=frame.locator('[data-calculation-injection="/S/BAT+"][data-coordinate="0"]')
    expect(injection).to_have_value("32000")
    injection.fill("")
    expect(frame.locator("#studio-calculation-result table")).to_have_count(0)
    frame.locator("#studio-nav-scheme").click()
    expect(frame.locator("#studio-nav-calculation")).to_have_attribute("aria-pressed","true")
    frame.locator("#studio-calculate").click()
    expect(frame.locator("#studio-calculation-status")).to_contain_text("временные исходные данные")
    assert frame.locator("#studio-document").text_content()==original_document and page.locator("#head").input_value()==initial
    frame.locator("#studio-calc-save").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    expect(injection).to_have_value("")
    assert page.locator("#head").input_value()==initial
    frame.locator("#studio-calc-reset").click()
    expect(injection).to_have_value("32000")
    frame.locator("#studio-calculate").click()
    expect(frame.locator("#studio-calculation-status")).to_contain_text("FAIL")
    frame.locator("#studio-path-calculation > summary").click()
    for i,k in enumerate(("/X/H/L/K/p","/X/H/L/K/n","/X/H/R/K/p","/X/H/R/K/n")):
        frame.locator("#studio-path-terminal-"+str(i)).select_option(k)
    for name,key in (("outgoing","/internalCore/X/H/C/p"),("returning","/internalCore/X/H/C/n")):
        frame.locator("#studio-path-add-"+name).click()
        frame.locator('[data-path-direction="'+name+'"]').select_option(key)
    frame.locator('[data-impedance-key="/conductorTypes/Cu4"][data-impedance-field="a"]').fill("0.125")
    frame.locator('[data-impedance-source="/conductorTypes/Cu4"]').select_option("SYN")
    frame.locator("#studio-path-budget").fill("5")
    frame.locator("#studio-path-run").click()
    expect(frame.locator("#studio-path-result table")).to_have_count(1)
    expect(frame.locator("#studio-path-result")).to_contain_text("Существование режима не доказано")
    frame.locator("#studio-coordination > summary").click()
    frame.locator("#studio-coordinate-subject").select_option("/internalCore/X/H/C/p")
    for name,value in (("nominal","16"),("trip","20"),("capacity","6000"),("fault","1000"),("factor","1.45")):
        frame.locator("#studio-coordinate-"+name).fill(value)
    frame.locator("#studio-coordinate-run").click()
    expect(frame.locator("#studio-coordinate-result table")).to_have_count(1)
    expect(frame.locator("#studio-coordinate-result")).to_contain_text("FAIL")
    assert frame.locator("#studio-document").text_content()==original_document and page.locator("#head").input_value()==initial
    print("UI-R2 actual structured S5 path/impedance and coordination forms, read-only PASS")
    capture("08-calculation")
    frame.locator("#studio-scenario").select_option("M1")
    expect(frame.locator("#studio-calculation-result table")).to_have_count(0)
    print("UI-R2 explicit parameter calculation, conditional FAIL and no write PASS")
    frame.locator("#studio-nav-network").click()
    expect(frame.locator("#studio-global")).to_be_visible()
    expect(frame.locator("#studio-scheme")).to_be_hidden()
    capture("02-network")
    frame.locator("#studio-nav-json").click()
    expect(frame.locator("#studio-json-panel")).to_be_visible()
    frame.get_by_text("Составная правка JSON",exact=True).click()
    expect(frame.locator("#studio-edit-text")).to_be_visible()
    capture("03-json")
    frame.locator("#studio-nav-scheme").click()
    assert page.locator("#head").input_value() == initial
    print("UI-R1 workspace navigation, one visible panel and no write PASS")
    expect(select.locator("option").filter(has_text="Контрольный проект")).to_have_count(2)
    select.select_option("P/2~x")
    expect(frame.locator("#studio-document")).to_contain_text('"lengthM": 3')
    select.select_option("P1")
    expect(frame.locator("#studio-document")).to_contain_text('"lengthM": 12')
    assert page.locator("#head").input_value() == initial
    # S6-C4b: actual SVG and explicit unknowns, no transaction.
    frame.locator('[data-studio-board-nav="DB"]').click()
    frame.locator('[data-board-view-mode="placement"]').click()
    expect(frame.locator("#studio-board")).to_have_value("DB")
    expect(frame.locator("#studio-board-svg [data-board-rail]")).to_have_count(1)
    expect(frame.locator("#studio-board-svg [data-board-node]")).to_have_count(2)
    expect(frame.locator("#studio-board-svg [data-board-node-label]")).to_have_count(2)
    expect(frame.locator("#studio-board-svg [data-board-node-type]")).to_have_count(2)
    expect(frame.locator("#studio-board-list [data-physical-terminal]")).not_to_have_count(0)
    expect(frame.locator("#studio-board-list")).to_contain_text('["node","P"]; положение: неизвестно')
    expect(frame.locator("#studio-board-info")).to_contain_text("400 × 300 × 200 мм")
    capture("04-physical")
    select.select_option("P/2~x")
    expect(frame.locator("#studio-board-svg [data-board-node]")).to_have_count(2)
    select.select_option("P1")
    frame.locator("#studio-nav-project").click()
    expect(frame.locator("#studio-project-panel")).to_be_visible()
    capture("05-project")
    assert page.locator("#head").input_value() == initial
    name = frame.locator("#studio-name")
    name.fill("Принятая правка")
    frame.locator("#studio-nav-scheme").click()
    expect(frame.locator("#studio-nav-project")).to_have_attribute("aria-pressed","true")
    expect(frame.locator("#studio-project-panel")).to_be_visible()
    expect(name).to_have_value("Принятая правка")
    select.select_option("__proto__")
    expect(select).to_have_value("P1")
    expect(name).to_have_value("Принятая правка")
    frame.locator("#studio-rename").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    expect(name).to_have_value("Принятая правка")
    assert page.locator("#head").input_value() == initial
    frame.locator("#studio-rename").click()
    page.locator("#tx-confirm").click()
    expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
    current = page.locator("#head").input_value()
    assert current != initial
    expect(select.locator("option:checked")).to_have_text("Принятая правка — P1")
    saved = Path(tmp)/"saved.html"
    with page.expect_download() as download:
        page.locator("#save").click()
    download.value.save_as(saved)
    raw = re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>', saved.read_text(encoding="utf-8")).group(1)
    result = page.evaluate("""async ({raw,initial,current})=>{
      const db=HTML_DBMS,s=db.parseStore(raw),hist=db.adoptStore(db.snapshot(s));
      const a=await db.openDatabase(s,current),b=await db.openDatabase(hist,initial);
      return {statuses:[a.status,b.status],count:db.storeInfo(s).count,before:db.readState(hist,initial),after:db.readState(s,current)}
    }""", {"raw":raw,"initial":initial,"current":current})
    assert result["statuses"] == ["complete","complete"] and result["count"] == 2, result["statuses"]
    before=result["before"];before["projects"]["P1"]["name"]="Принятая правка"
    assert before == result["after"], "One transaction changed more than the selected name"
    page.goto(saved.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    assert page.locator("#head").input_value() == current
    page.once("dialog", lambda dialog: dialog.accept() if dialog.message.startswith("Запустить JavaScript приложения") else dialog.dismiss())
    page.locator("#launch-entry").click()
    frame = page.frame_locator("#entry-area iframe")
    expect(frame.locator("h1")).to_have_text("AES Studio "+version,timeout=20000)
    frame.locator("#studio-about").click()
    expect(frame.locator("#studio-about-dialog h2")).to_have_text("AES Studio "+version)
    frame.locator("#studio-about-close").click()
    frame.locator("#studio-project").select_option("P1")
    expect(frame.locator("#studio-name")).to_have_value("Принятая правка")
    frame.locator("#studio-project").select_option("P/2~x")
    expect(frame.locator("#studio-name")).to_have_value("Контрольный проект")
    frame.locator("#studio-project").select_option("P1")
    frame.locator("#studio-nav-library").click()
    expect(frame.locator("#studio-library-type")).to_have_value("Pin")
    expect(frame.locator("#studio-library-definition")).to_contain_text('"terminals"')
    document=frame.locator("#studio-document")
    before_library=json.loads(document.text_content())
    frame.locator("#studio-library-key").fill("Library/Pin")
    frame.locator("#studio-library-add").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    assert page.locator("#head").input_value()==current and json.loads(document.text_content())==before_library
    frame.locator("#studio-library-add").click()
    page.locator("#tx-confirm").click()
    expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
    before_library["nodes"]["Library/Pin"]={"type":"Pin"}
    assert json.loads(document.text_content())==before_library
    frame.locator("#studio-library-edit > summary").click()
    frame.locator("#studio-library-edit-existing").select_option("Pin")
    editor=frame.locator("#studio-library-edit-text")
    value=json.loads(editor.input_value());value["sizeUm"][0]+=1000
    before_edit=page.locator("#head").input_value()
    field=frame.locator('[data-library-field=\'["sizeUm",0]\']')
    field.fill(str(value["sizeUm"][0]));field.press("Tab")
    assert json.loads(editor.input_value())==value
    frame.locator("#studio-nav-scheme").click()
    expect(frame.locator("#studio-nav-library")).to_have_attribute("aria-pressed","true")
    frame.locator("#studio-library-edit-apply").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    assert page.locator("#head").input_value()==before_edit
    assert json.loads(editor.input_value())==value
    frame.locator("#studio-library-edit-apply").click()
    page.locator("#tx-confirm").click()
    expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
    assert json.loads(document.text_content())==before_library
    assert json.loads(editor.input_value())==value
    print("UI-R2 catalogue edit via actual host, guarded draft, cancellation and local isolation PASS")
    frame.locator("#studio-library-edit-mode").select_option("create")
    frame.locator("#studio-library-edit-key").fill("New/~terminal")
    frame.locator('[data-library-new-key=\'["terminals"]\']').fill("T")
    frame.locator('[data-library-add=\'["terminals"]\']').click()
    frame.locator('[data-library-new-key=\'["ports"]\']').fill("P")
    frame.locator('[data-library-add=\'["ports"]\']').click()
    frame.locator('[data-library-new-key=\'["ports","P"]\']').select_option("T")
    frame.locator('[data-library-add=\'["ports","P"]\']').click()
    assert json.loads(editor.input_value())=={"ports":{"P":{"T":True}},"terminals":{"T":{}}}
    before_create=page.locator("#head").input_value()
    frame.locator("#studio-library-edit-apply").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
    assert page.locator("#head").input_value()!=before_create and json.loads(document.text_content())==before_library
    print("UI-R2 actual structured catalogue creation with canonical terminal and port keys PASS")
    # Extended library form: actual contact, modes, transition and expression controls.
    def lp(path):
        return json.dumps(path,separators=(",",":"))
    def library_field(path):
        return frame.locator('[data-library-field='+json.dumps(lp(path))+']')
    def library_member(path,key):
        selector=json.dumps(lp(path))
        field=frame.locator('[data-library-new-key='+selector+']')
        if field.evaluate("(n)=>n.tagName")=="SELECT":field.select_option(key)
        else:field.fill(key)
        frame.locator('[data-library-add='+selector+']').click()
    frame.locator("#studio-library-edit-mode").select_option("edit")
    frame.locator("#studio-library-edit-existing").select_option("New/~terminal")
    width_path=json.dumps(lp(["widthUm"]))
    frame.locator("[data-library-add-field="+width_path+"]").click()
    assert json.loads(frame.locator("#studio-library-edit-text").input_value())["widthUm"] is None
    library_field(["widthUm"]).fill("12000")
    library_field(["widthUm"]).press("Tab")
    assert json.loads(frame.locator("#studio-library-edit-text").input_value())["widthUm"]==12000
    frame.locator("[data-library-remove-field="+width_path+"]").click()
    assert "widthUm" not in json.loads(frame.locator("#studio-library-edit-text").input_value())
    library_member(["terminals"],"U")
    frame.locator('[data-library-section="advanced"] > summary').click()
    frame.locator('[data-library-section="behavior"] > summary').click()
    frame.locator('[data-library-add-field='+json.dumps(lp(["behavior"]))+']').click()
    library_member(["behavior","contacts"],"K")
    library_field(["behavior","contacts","K","ends",0]).select_option("T")
    library_field(["behavior","contacts","K","ends",1]).select_option("U")
    library_member(["behavior","modes"],"open")
    library_member(["behavior","modes"],"closed")
    library_member(["behavior","modes","closed","closedContacts"],"K")
    library_member(["behavior","transitions"],"close")
    library_field(["behavior","transitions","close","from"]).select_option("open")
    library_field(["behavior","transitions","close","to"]).select_option("closed")
    for side in [1,2]:
        f=library_field(["behavior","transitions","close","guard",side,1])
        f.fill("1")
        f.blur()
    draft=json.loads(frame.locator("#studio-library-edit-text").input_value())
    assert draft["behavior"]["contacts"]["K"]["ends"]==["T","U"]
    assert draft["behavior"]["modes"]["closed"]["closedContacts"]=={"K":True}
    assert draft["behavior"]["transitions"]["close"]["guard"]==["eq",["num",1,"1"],["num",1,"1"]]
    frame.locator("#studio-library-edit-apply").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
    assert json.loads(document.text_content())==before_library
    print("UI-R2 actual structured behavior, contacts, modes and guard expression PASS")
    capture("07-library")
    print("UI-R2 actual library template, cancellation and scoped inclusion PASS")
    # Actual S5 controls on a small, isolated DC series witness, with dyadic
    # impedances so the independent current-square oracle is exact.
    q={"format":before_library["format"],"name":"S5 fault UI witness","profiles":{"dc-test":before_library["profiles"]["dc-test"]},"sources":{"SYN":before_library["sources"]["SYN"]},
       "moduleTypes":{"T":{"ports":{},"terminals":{"p":{},"n":{}}},"Relay":before_library["moduleTypes"]["Relay"]},"conductorTypes":{"Cu4":before_library["conductorTypes"]["Cu4"]},
       "cableTypes":{},"nodes":{"S":{"type":"T"},"R":{"type":"Relay"},"L":{"type":"T"}},"connections":{},"separate":{},"cables":{},
       "conductors":{k:{"type":"Cu4","ends":ends,"lengthM":1} for k,ends in [("S",[["S","p"],["R","a"]]),("L",[["R","b"],["L","p"]]),("N",[["S","n"],["L","n"]])]},
       "physical":{"places":{},"rails":{},"placements":{},"cableRoutes":{}},
       "scenarios":{"D":{"profile":"dc-test","topologyComplete":True,"injectionsComplete":True,"injectionsMa":{"/S/p":6000,"/S/n":-6000,"/L/p":-6000,"/L/n":6000},"voltages":{"/~1S~1n/~1S~1p":-48,"/~1L~1n/~1L~1p":-45}}},
       "initial":{"R":{"state":{"q":"closed","x":{}}}}}
    q["sources"]["DOC"]={"kind":"document","reference":"Искусственное свидетельство для теста","revision":"R1","locator":"Ldoc","sha256":"1"*64}
    owner=q["conductorTypes"]["Cu4"];owner["limits"]["Ldoc"]={**owner["limits"]["L1"],"source":"DOC","max":5}
    frame.locator("#studio-nav-json").click()
    raw=frame.locator("#studio-edit-text")
    if not raw.is_visible():raw.locator("..").locator("summary").click()
    raw.fill(json.dumps(q));frame.locator("#studio-apply-json").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
    assert json.loads(document.text_content())==q
    before_fault=page.locator("#head").input_value()
    frame.locator("#studio-nav-calculation").click()
    frame.locator("#studio-scenario").select_option("D")
    modes=frame.locator("#studio-calculation-modes")
    if not modes.evaluate("n=>n.open"):
        modes.locator("summary").click()
    frame.locator('[data-calculation-occurrence="/R"]').select_option("closed")
    frame.locator("#studio-calculate").click()
    expect(frame.locator("#studio-calculation-result table")).to_have_count(2)
    ratings=frame.locator("#studio-calculation-result tr").filter(has_text="Ldoc:")
    expect(ratings.first).to_contain_text("Источник не подтверждён (UNVERIFIED)")
    frame.locator("#studio-admission > summary").click()
    claim={"address":["conductorTypes","Cu4"],"id":"Ldoc","source":q["sources"]["DOC"],"profile":q["profiles"]["dc-test"],"definition":owner,"row":owner["limits"]["Ldoc"]}
    digest=hashlib.sha256(json.dumps(claim,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest()
    def load_receipt(key):
        frame.locator("#studio-admission-file").set_input_files({"name":"external-receipt.json","mimeType":"application/json","buffer":json.dumps({key:claim},ensure_ascii=False).encode()})
        frame.locator("#studio-admission-load").click()
    load_receipt("0"*64)
    expect(frame.locator("#studio-admission-info")).to_contain_text("Допуск отклонён")
    load_receipt(digest)
    expect(frame.locator("#studio-admission-info")).to_contain_text("Проверены отпечатки: 1")
    frame.locator("#studio-calculate").click()
    expect(ratings.first).to_contain_text("Независимо допущено (ADMITTED)")
    assert page.locator("#head").input_value()==before_fault and json.loads(document.text_content())==q
    frame.locator("#studio-admission-clear").click()
    frame.locator("#studio-calculate").click()
    expect(ratings.first).to_contain_text("Источник не подтверждён (UNVERIFIED)")
    frame.locator("#studio-admission > summary").click()
    if not frame.locator("#studio-fault-form").is_visible():frame.locator("#studio-fault-panel > summary").click()
    def f(key):return frame.locator('[data-s5="'+key+'"]')
    def select_s5(key,value):f(key).select_option(value)
    def number_s5(key,value):f(key).fill(str(value))
    def add_s5(key,value=None):
        if value is not None:select_s5(key+"-key",value)
        f(key+"-add").click()
    def bounds_s5(key,value):
        number_s5(key+"-min",value);number_s5(key+"-max",value)
    for k,v in [("source-0","/S/p"),("source-1","/S/n"),("target-0","/L/p"),("target-1","/L/n")]:select_s5(k,v)
    for role,rows in [("A",["/external/S","/contact/R/K","/external/L"]),("N",["/external/N"])]:
        for i,k in enumerate(rows):add_s5("path-"+role);select_s5("path-"+role+"-"+str(i),k)
    add_s5("pole");select_s5("pole-0-contact","/contact/R/K");select_s5("pole-0-downstream","/R/b");select_s5("open-mode","open")
    f("sources-complete").check();select_s5("fault-source","SYN");f("fault-complete").check()
    bounds_s5("fault-v-0",48);bounds_s5("source-z-0",0.25);bounds_s5("fault-z-0",0)
    for k in ["/conductorTypes/Cu4","/moduleTypes/Relay/behavior/contacts/K"]:
        add_s5("fault-model",k);bounds_s5("fault-model:"+k+"-0",0.125);select_s5("fault-model:"+k+"-source","SYN")
    frame.locator("#studio-fault-run").click()
    result=frame.locator("#studio-fault-result")
    expect(result.locator("table")).to_have_count(1)
    expect(result.locator("tbody td").nth(2)).to_have_text("4096")
    expect(result.locator("tbody td").nth(3)).to_have_text("4096")
    assert page.locator("#head").input_value()==before_fault and json.loads(document.text_content())==q
    select_s5("operation","protection")
    add_s5("device","Relay");select_s5("device:Relay-source","SYN");number_s5("device:Relay-nominal",10);number_s5("device:Relay-trip",14)
    add_s5("device:Relay-case","AN");k="device:Relay-case:AN"
    for label,value in [("capacity",500),("voltage",250),("time",0.125),("energy",1000)]:number_s5(k+"-"+label,value)
    number_s5(k+"-band-min",10);number_s5(k+"-band-max",500)
    add_s5("thermal","/conductorTypes/Cu4");k="thermal:/conductorTypes/Cu4"
    select_s5(k+"-source","SYN");number_s5(k+"-k",100);number_s5(k+"-duration",5)
    add_s5("condition","AN");number_s5("condition:AN-time",0.25);bounds_s5("condition:AN-voltage",48)
    frame.locator("#studio-fault-run").click()
    expect(result.locator("table")).to_have_count(1)
    expect(result.locator("tr").filter(has_text="Тепловая стойкость").locator("td").last).to_have_text("Соответствует (PASS)")
    capture("09-protection")
    select_s5("operation","joint")
    for k in ["/conductorTypes/Cu4","/moduleTypes/Relay/behavior/contacts/K"]:
        add_s5("normal-model",k);number_s5("normal-model:"+k+"-0",0.125);select_s5("normal-model:"+k+"-source","SYN")
    number_s5("budget-A",4);number_s5("trip-factor",1.5)
    f("candidate-key").fill("Baseline");f("candidate-add").click()
    select_s5("candidate:Baseline-type","Relay")
    for k in ["S","L","N"]:
        add_s5("candidate:Baseline-wire",k);select_s5("candidate:Baseline-wire:"+k+"-type","Cu4")
    frame.locator("#studio-fault-run").click()
    expect(result.locator("table")).to_have_count(1)
    expect(result.locator("tbody td").first).to_have_text("Baseline")
    expect(result).to_contain_text("Автоматическое применение не выполняется")
    assert page.locator("#head").input_value()==before_fault and json.loads(document.text_content())==q
    print("UI-R2 actual structured S5 fault (64 A), thermal and joint alternatives, exact project unchanged PASS")
    assert not errors, errors
    print("S6-A browser /5: list, switch, dirty guard, cancel, commit, save, offline reopen, history PASS")
    browser.close()

"""R2: compare the accepted real workspace, not a surrogate model."""
import json
import os
from pathlib import Path
import shutil
import sys
import subprocess
from playwright.sync_api import sync_playwright, expect

reference, candidate, evidence = [Path(p).resolve() for p in sys.argv[1:]]
evidence.mkdir(parents=True, exist_ok=True)
sections = ["board", "overview", "network", "calc", "inventory", "placement", "free", "buildings", "wires"]
oracle = str(Path(__file__).with_name("r4-baseline.cjs").resolve())

def shape(old):
    return json.loads(subprocess.check_output(["node", "-e", "const fs=require('node:fs');const {referenceShape}=require(process.argv[1]);console.log(JSON.stringify(referenceShape(JSON.parse(fs.readFileSync(0,'utf8')))))", oracle], input=json.dumps(old), text=True))

def compare_model(pages):
    assert shape(pages[0].evaluate("model")) == pages[1].evaluate("model")

def compare_dom(pages, label):
    for selector in ("#main", "#side"):
        assert pages[0].locator(selector).inner_html() == pages[1].locator(selector).inner_html(), (label, selector)

def show_section(page, section):
    parent, mode, choice = {"placement": ("board", "boardMode", "placement"), "free": ("network", "networkMode", "free"), "buildings": ("overview", "mapMode", "buildings"), "wires": ("inventory", "stockMode", "wires")}.get(section, (section,None,None))
    page.locator('[data-act="nav"][data-page="' + parent + '"]').click()
    if mode:
        page.locator(f'[data-act="{mode}"][data-key="{choice}"]').click()
    page.mouse.move(0, 0)

def same_actions(pages, label, fn):
    for page in pages:
        fn(page)
    compare_model(pages)
    compare_dom(pages, label)

def permutation(m):
    def rev(obj):
        return dict(reversed(list(obj.items())))
    for name in ("boards", "nodes", "links", "areas", "cables"):
        m[name] = rev(m[name])
    for link in m["links"].values():
        link["wires"] = rev(link["wires"])
    if "diagramRoutes" in m:
        m["diagramRoutes"] = rev({key:rev(value) for key,value in m["diagramRoutes"].items()})
    return m

def board_edit(page):
    page.locator('[data-act="editBoard"]').click()
    page.get_by_role("dialog").get_by_label("Название", exact=True).fill("R4 контрольный щит")
    page.get_by_role("dialog").get_by_role("button", name="Применить", exact=True).click()

def board_add(page):
    # Deterministic identity only in test; both historical and native editors call crypto.randomUUID.
    page.evaluate("Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=> 'r4-audit-board'})")
    page.get_by_role("button", name="Добавить щит", exact=True).click()
    page.get_by_role("dialog").get_by_label("Название", exact=True).fill("R4 новый щит")
    page.get_by_role("dialog").get_by_role("button", name="Добавить щит", exact=True).click()

def board_remove(page):
    page.locator('[data-act="editBoard"]').click()
    page.locator('[data-act="deleteBoard"]').click()
    page.get_by_role("dialog").get_by_role("button", name="Удалить щит", exact=True).click()

def import_payload(page, payload):
    page.locator("#importfile").set_input_files({"name":"r4.json","mimeType":"application/json","buffer":payload.encode("utf-8")})


def custom_port_witness(browser, page):
    # The same valid device, connected to a physical wire in the existing demo,
    # serialized twice with different insertion order of its own port keys.
    first = page.evaluate("""() => {
        const m=makeDemo(),n=m.nodes.q1;
        n.kind='custom';
        n.ports={p2:{label:'P2',medium:'AC',dir:'in'},out:{label:'Out',medium:'AC',dir:'out'},p1:{label:'P1',medium:'AC',dir:'in'},in:{label:'In',medium:'AC',dir:'in'},A:{label:'A',medium:'AC',dir:'both'}};
        m.links.line1.to.port='p1';
        return checkModel(m);
    }""")
    second = json.loads(json.dumps(first))
    second["nodes"]["q1"]["ports"] = dict(reversed(list(second["nodes"]["q1"]["ports"].items())))
    assert first == second
    observations = []
    for data in (first,second):
        # The previous R4 edit/undo/redo sequence must not influence the
        # comparison. Give each serialization the same initial UI state.
        context = browser.new_context(viewport={"width":1600,"height":900}, offline=True)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(candidate.as_uri())
        expect(page.locator(".boarddrawing")).to_be_visible()
        page.evaluate("document.fonts.ready")
        import_payload(page,json.dumps(data,ensure_ascii=False))
        page.get_by_role("dialog").get_by_role("button",name="Открыть",exact=True).click()
        assert page.evaluate("model") == first
        view = []
        for section in ("board","network","free"):
            show_section(page,section)
            # Selecting a page does not reset its mode. Compare the same
            # grouped mode even after the preceding free-network observation.
            if section == "network":
                page.locator('[data-act="networkMode"][data-key="columns"]').click()
                page.mouse.move(0,0)
            view.append((page.locator("#main").inner_html(),page.locator("#side").inner_html(),page.locator(".layout").screenshot(animations="disabled")))
        # Inspect actual dialogs and selection controls, not a surrogate form.
        page.evaluate("selected='q1';nodeForm(true)")
        assert page.locator('.portrow input[aria-label="ID порта"]').evaluate_all("els=>els.map(e=>e.value)") == ["A","in","out","p1","p2"]
        view.append(page.locator("#form").inner_html())
        page.evaluate("closeDialog()")
        page.evaluate("linkForm('line1')")
        view.append(page.locator("#form").inner_html())
        page.evaluate("closeDialog();saveMenu()")
        with page.expect_download() as downloaded:
            page.locator('[data-act="downloadJSON"]').click()
        exported=json.loads(Path(downloaded.value.path()).read_text(encoding="utf-8"))
        assert exported == first
        assert list(exported["nodes"]["q1"]["ports"]) == list(data["nodes"]["q1"]["ports"])
        assert not errors, errors
        observations.append(view)
        context.close()
    for label, a, b in zip(("board","network columns","network free","port form","link form"), *observations):
        assert a == b, ("P0-01 geometry, route, or form depends on serialized port order", label)
    print("P0-01 custom ports: 3 exact DOM/PNG pairs, 2 forms, JSON roundtrip PASS")

with sync_playwright() as pw:
    chrome = os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser = pw.chromium.launch(executable_path=chrome)
    for width, height in [(1600, 900), (1280, 720)]:
        contexts = [browser.new_context(viewport={"width": width, "height": height}, offline=True) for _ in range(2)]
        pages = [c.new_page() for c in contexts]
        errors = []
        for page, source in zip(pages, [reference, candidate]):
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(source.as_uri())
            expect(page.locator(".boarddrawing")).to_be_visible()
            page.evaluate("document.fonts.ready")
        compare_model(pages)
        for section in sections:
            images = []
            for label, page in zip(["reference", "candidate"], pages):
                show_section(page, section)
                # Compare the real workspace, excluding only the release label in the header.
                image = page.locator(".layout").screenshot(animations="disabled", path=str(evidence / f"{width}-{section}-{label}.png"))
                images.append(image)
            assert pages[0].locator("#main").inner_html() == pages[1].locator("#main").inner_html(), (width, section, "DOM")
            assert pages[0].locator("#side").inner_html() == pages[1].locator("#side").inner_html(), (width, section, "side")
            assert images[0] == images[1], (width, section, "pixels")
        if width == 1600:
            # Import two equivalent actual documents through the existing UI.
            old = pages[0].evaluate("model")
            new = permutation(pages[1].evaluate("model"))
            for page, data in zip(pages, [old,new]):
                import_payload(page,json.dumps(data,ensure_ascii=False))
                page.get_by_role("dialog").get_by_role("button",name="Открыть",exact=True).click()
            compare_model(pages)
            for section in sections:
                for page in pages:
                    show_section(page, section)
                compare_dom(pages, "permuted "+section)
            print("R4-C property permutation through real import: 9/9 DOM PASS")
            same_actions(pages, "board", lambda p: show_section(p,"board"))
            same_actions(pages, "rename existing", board_edit)
            same_actions(pages, "add", board_add)
            same_actions(pages, "delete", board_remove)
            same_actions(pages, "undo delete", lambda p:p.get_by_role("button",name="Отменить",exact=True).click())
            same_actions(pages, "redo delete", lambda p:p.get_by_role("button",name="Повторить",exact=True).click())
            print("R4-C differential edit/add/delete/undo/redo: 5/5 PASS")
            # Duplicate serialized member name must fail before model/history replacement.
            p = pages[1]
            before = p.evaluate("JSON.stringify(model)")
            history = p.evaluate("[past.length,future.length]")
            raw = before.replace('"boards":{','"boards":{"main":{},',1)
            assert raw != before and raw.count('"main":') >= 2
            import_payload(p,raw)
            expect(p.locator("#toast")).to_contain_text("Импорт отклонён")
            assert p.evaluate("JSON.stringify(model)") == before
            assert p.evaluate("[past.length,future.length]") == history
            expect(p.get_by_role("dialog")).not_to_be_visible()
            # AES/2 is deliberately unsupported, not silently converted.
            p.locator("#toast").evaluate("el=>el.textContent=''")
            import_payload(p,json.dumps(old,ensure_ascii=False))
            expect(p.locator("#toast")).to_contain_text("Импорт отклонён")
            assert p.evaluate("JSON.stringify(model)") == before
            assert p.evaluate("[past.length,future.length]") == history
            print("R4-C strict duplicate and AES/2 import atomic refusal: 2/2 PASS")
            custom_port_witness(browser, pages[1])
        assert not errors, errors
        for c in contexts:
            c.close()
    browser.close()
print("R4 18/18 exact workspace DOM and PNG pairs PASS")

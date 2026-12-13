"""P0-04 actual GUI/SVG endpoint and unchanged-area comparison, not a surrogate."""
import json, os, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
reference,candidate,evidence=map(lambda p:Path(p).resolve(),sys.argv[1:])
evidence.mkdir(parents=True,exist_ok=True)
def section(page,name):
    parent,mode,choice={"buildings":("overview","mapMode","buildings")}.get(name,(name,None,None))
    page.locator('[data-act="nav"][data-page="'+parent+'"]').click()
    if mode: page.locator(f'[data-act="{mode}"][data-key="{choice}"]').click()
    page.mouse.move(0,0)
def import_project(page,m):
    page.locator("#importfile").set_input_files({"name":"p004.json","mimeType":"application/json","buffer":json.dumps(m,ensure_ascii=False).encode()})
    page.get_by_role("dialog").get_by_role("button",name="Открыть",exact=True).click()
def endpoints(page):
    return page.evaluate("""() => {
      const records=[];
      const svg=document.querySelector('.boarddrawing svg');
      for(const group of svg.querySelectorAll('.drawedge[data-wire]')){
        const ref=rawWire(group.dataset.wire),{wire:w,link:l}=ref;
        const path=group.querySelector('.visiblewire');
        const vertices=path.getAttribute('d').match(/[ML][^ML]+/g).map(s=>s.slice(1).split(' ').map(Number));
        for(const [end,key,point] of [[l.from,w.a,vertices[0]],[l.to,w.b,vertices.at(-1)]]){
          const addr=terminalAddress(end.node,key);
          const target=[...svg.querySelectorAll('.physicalpin')].find(el=>el.dataset.pin===addr);
          if(node(end.node).place?.board!==boardId){if(target)throw Error('remote marker');continue;}
          if(!target)throw Error('missing marker '+addr);
          const marker=target.querySelector('.terminalentry'),p=[+marker.getAttribute('cx'),+marker.getAttribute('cy')];
          if(p[0]!==point[0]||p[1]!==point[1])throw Error('detached wire '+group.dataset.wire);
          records.push([group.dataset.wire,addr,...p]);
        }
      }
      return records;
    }""")
with sync_playwright() as pw:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    for width,height in [(1600,900),(1280,720)]:
        contexts=[browser.new_context(viewport={"width":width,"height":height},offline=True) for _ in range(2)]
        pages=[c.new_page() for c in contexts]
        errors=[]
        for page,path in zip(pages,[reference,candidate]):
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(path.as_uri())
            expect(page.locator(".boarddrawing")).to_be_visible()
            page.evaluate("document.fonts.ready")
        baseline,p=pages
        assert p.evaluate("model.format")=="AES/4"
        old=baseline.evaluate("model")
        for bid in ("main","reserve","solar"):
            p.locator('[data-board="'+bid+'"]').click()
            assert endpoints(p)
            p.locator(".layout").screenshot(path=str(evidence/f"{width}-{bid}-physical.png"),animations="disabled")
        # Reset view state after visiting all three boards.
        for page in pages:
            page.reload()
            expect(page.locator(".boarddrawing")).to_be_visible()
            page.evaluate("document.fonts.ready")
        for name in ("overview","buildings","calc","inventory"):
            for page in pages: section(page,name)
            assert baseline.locator("#main").inner_html()==p.locator("#main").inner_html(),name
            assert baseline.locator("#side").inner_html()==p.locator("#side").inner_html(),name
            images=[page.locator(".layout").screenshot(animations="disabled",path=str(evidence/f"{width}-{name}-{i}.png")) for i,page in enumerate(pages)]
            assert images[0]==images[1],name
        if width==1600:
            section(p,"board");p.locator('[data-board="main"]').click()
            m=p.evaluate("""() => {const m=makeDemo(),l=m.links.line2;put(l.wires,l.wireOrder,'second',{...clone(l.wires.w2),name:'Вторая клемма',a:'out-N'});return checkModel(m);}""")
            import_project(p,m)
            first=endpoints(p)
            assert next(x for x in first if x[0]=="w2" and x[1].startswith("/nodes/q1/"))[2]!=next(x for x in first if x[0]=="second" and x[1].startswith("/nodes/q1/"))[2]
            for n in m["nodes"].values():n["terminals"]=dict(reversed(list(n["terminals"].items())))
            import_project(p,m)
            assert endpoints(p)==first
            p.get_by_role("button",name="Масштаб 1:1",exact=True).click();assert endpoints(p)==first
            p.get_by_role("button",name="Вписать щит",exact=True).click();assert endpoints(p)==first
            # Real device edit (location and size), addresses unchanged.
            p.evaluate("selected='q1';nodeForm(true)")
            dialog=p.get_by_role("dialog")
            dialog.get_by_label("DIN-рейка").fill("2");dialog.get_by_label("Первое место").fill("11")
            dialog.get_by_label("Ширина, модулей").fill("1")
            dialog.get_by_role("button",name="Применить",exact=True).click()
            moved=endpoints(p)
            assert next(x for x in moved if x[0]=="w2" and x[1].startswith("/nodes/q1/"))[3]!=next(x for x in first if x[0]=="w2" and x[1].startswith("/nodes/q1/"))[3]
            assert p.evaluate("model.links.line2.wires.w2.a")=="out"
            # Actual wire form select an unresolved end, then undo.
            p.evaluate("wireForm('line2','w2')")
            dialog.get_by_label("Клемма начала").select_option("")
            dialog.get_by_role("button",name="Сохранить провод",exact=True).click()
            assert p.evaluate("model.links.line2.wires.w2.a") is None
            assert p.locator('.boarddrawing .drawedge[data-wire="w2"]').count()==0
            p.get_by_role("button",name="Отменить",exact=True).click();assert endpoints(p)==moved
            before=p.evaluate("JSON.stringify(model)")
            p.locator("#importfile").set_input_files({"name":"old.json","mimeType":"application/json","buffer":json.dumps(old,ensure_ascii=False).encode()})
            expect(p.locator("#toast")).to_contain_text("Импорт отклонён")
            assert p.evaluate("JSON.stringify(model)")==before
            # Actual local AES/3 bytes remain untouched even after new AES/4 edits.
            raw=json.dumps(old,ensure_ascii=False)
            p.evaluate("""raw=>{localStorage.setItem('aes-studio:AES3:work:'+location.pathname,raw)}""",raw)
            p.reload()
            p.get_by_role("button",name="Версия студии "+p.locator("#release").inner_text()+" · выбрать проект",exact=True).click()
            with p.expect_download() as downloaded:dialog.get_by_role("button",name="Скачать прежний черновик").click()
            assert Path(downloaded.value.path()).read_text(encoding="utf-8")==raw
            assert p.evaluate("localStorage.getItem('aes-studio:AES3:work:'+location.pathname)")==raw
            p.keyboard.press("Escape")
        assert not errors,errors
        for context in contexts:context.close()
    browser.close()
print("P0-04 B GUI PASS: actual SVG endpoints all 3 boards, 8 exact unchanged screen pairs, distinct terminals, permutation, zoom, move, unresolved undo, AES/3 refusal/recovery")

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

def custom_terminal(browser):
    context=browser.new_context(viewport={"width":1600,"height":1000},offline=True)
    p=context.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(candidate.as_uri())
    expect(p.locator(".boarddrawing")).to_be_visible()
    dialog=p.get_by_role("dialog")
    p.get_by_role("button",name="Свойства",exact=True).click()
    dialog.get_by_role("combobox",name="Тип",exact=True).select_option("custom")
    dialog.get_by_role("button",name="Порт",exact=True).click()
    row=dialog.locator(".portrow").last
    row.get_by_label("ID порта").fill("aux")
    row.get_by_label("Название порта").fill("Дополнительный выход")
    row.get_by_label("Направление порта").select_option("out")
    dialog.get_by_role("button",name="Клемма",exact=True).click()
    row=dialog.locator(".terminalrow").last
    special=" Q/1~ "
    row.get_by_label("Ключ клеммы").fill(special)
    row.get_by_label("Ключи портов (через пробел)").fill("out aux")
    row.get_by_label("Сторона ввода").select_option("bottom")
    row.get_by_label("Координата ввода").fill("0.5")
    dialog.get_by_role("button",name="Применить",exact=True).click()
    expect(dialog).not_to_be_visible()
    assert p.evaluate("key=>Object.hasOwn(model.nodes.q1.terminals,key)",special)
    addr=p.evaluate('key=>terminalAddress("q1",key)',special)
    assert addr=="/nodes/q1/terminals/ Q~11~0 "
    p.locator(f'[data-pin="{addr}"] .terminalentry').click()
    p.locator('[data-pin="/nodes/sa1/terminals/a"] .terminalentry').click()
    expect(dialog.get_by_role("heading",name="Выбрать электрические концы")).to_be_visible()
    dialog.get_by_role("combobox",name="Связь",exact=True).select_option(label="QF1 / aux → SA1 / a")
    dialog.get_by_role("button",name="Выбрать",exact=True).click()
    expect(dialog.get_by_role("heading",name="Проложить провод")).to_be_visible()
    assert dialog.get_by_label("Клемма начала").input_value()==special
    assert dialog.get_by_label("Клемма конца").input_value()=="a"
    dialog.get_by_label("Обозначение провода").fill("P004 shared terminal")
    dialog.get_by_role("button",name="Сохранить провод").click()
    expect(dialog).not_to_be_visible()
    ref=p.evaluate('physicalRows(model).find(x=>x.wire.name==="P004 shared terminal")')
    assert ref["link"]["from"]["port"]=="aux" and ref["wire"]["a"]==special
    wid=ref["wireKey"]
    def start():
        return next(x[2:] for x in endpoints(p) if x[0]==wid and x[1]==addr)
    original=start()
    p.evaluate("selected='q1';nodeForm(true)")
    row=dialog.locator(".terminalrow").filter(has=p.locator(f'input[aria-label="Ключ клеммы"][value="{special}"]'))
    row.get_by_label("Координата ввода").fill("0.6")
    dialog.get_by_role("button",name="Применить",exact=True).click()
    expect(dialog).not_to_be_visible()
    changed=start()
    assert changed[0]!=original[0] and changed[1]==original[1]
    assert p.evaluate("wid=>rawWire(wid).wire.a",wid)==special
    p.locator(".layout").screenshot(path=str(evidence/"1600-custom-shared-terminal.png"),animations="disabled")
    before=p.evaluate("JSON.stringify(model)")
    p.evaluate("selected='q1';nodeForm(true)")
    row=dialog.locator(".terminalrow").filter(has=p.locator(f'input[aria-label="Ключ клеммы"][value="{special}"]'))
    row.get_by_label("Ключ клеммы").fill("wrong-rename")
    dialog.get_by_role("button",name="Применить",exact=True).click()
    expect(dialog.get_by_role("alert")).to_contain_text("Не найдена совместимая физическая клемма")
    assert p.evaluate("JSON.stringify(model)")==before
    p.keyboard.press("Escape")
    assert not errors,errors
    context.close()
    print("P0-04 C GUI PASS: actual custom terminal editing, escaped exact key, explicit choice of port, physical gesture, coordinate change preserves address, assigned rename atomic refusal")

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
        assert p.evaluate("model.format")=="AES/5"
        old=baseline.evaluate("model")
        for bid in ("main","reserve","solar"):
            for page in pages: page.locator('[data-board="'+bid+'"]').click()
            assert endpoints(p)==endpoints(baseline)
            assert baseline.locator("#main").inner_html()==p.locator("#main").inner_html(),bid
            imgs=[page.locator(".layout").screenshot(path=str(evidence/f"{width}-{bid}-physical-{i}.png"),animations="disabled") for i,page in enumerate(pages)]
            assert imgs[0]==imgs[1],bid
        # Reset view state after visiting all three boards.
        for page in pages:
            page.reload()
            expect(page.locator(".boarddrawing")).to_be_visible()
            page.evaluate("document.fonts.ready")
        for name in ("overview","buildings","calc","inventory"):
            for page in pages: section(page,name)
            # Compare the same DOM after mapping only renamed address attributes on a detached old DOM clone.
            def dom(page,selector,old):
                return page.locator(selector).evaluate("""(el,old)=>{
                  const copy=el.cloneNode(true),esc=s=>s.replace(/~/g,'~0').replace(/\\//g,'~1');
                  if(old)for(const e of copy.querySelectorAll('[data-bundle],[data-caption-key]')){
                    for(const k of ['data-bundle','data-caption-key'])if(e.hasAttribute(k)){
                      const value=e.getAttribute(k);e.setAttribute(k,'/'+JSON.parse(value).map(esc).join('/'));
                    }
                  }
                  return copy.innerHTML;
                }""",old)
            assert dom(baseline,"#main",True)==dom(p,"#main",False),name
            assert dom(baseline,"#side",True)==dom(p,"#side",False),name
            images=[page.locator(".layout").screenshot(animations="disabled",path=str(evidence/f"{width}-{name}-{i}.png")) for i,page in enumerate(pages)]
            assert images[0]==images[1],name
        # Compare actual grouped and free diagrams; only the address attributes may change.
        for mode in ("columns","free"):
            for page in pages:
                section(page,"network")
                page.locator('[data-act="networkMode"][data-key="'+mode+'"]').click()
                page.mouse.move(0,0)
            images=[page.locator(".layout").screenshot(animations="disabled",path=str(evidence/f"{width}-network-{mode}-{i}.png")) for i,page in enumerate(pages)]
            assert images[0]==images[1],mode
        if width==1600:
            section(p,"board");p.locator('[data-board="main"]').click()
            m=p.evaluate("""() => {const m=makeDemo(),l=m.links.line2;put(l.wires,'second',{...clone(l.wires.w2),name:'Вторая клемма',a:'out-N'});return checkModel(m);}""")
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
            # Actual local AES/4 bytes remain untouched even after new AES/5 edits.
            raw=json.dumps(old,ensure_ascii=False)
            p.evaluate("""raw=>{localStorage.setItem('aes-studio:AES4:work:'+location.pathname,raw)}""",raw)
            p.reload()
            p.get_by_role("button",name="Версия студии "+p.locator("#release").inner_text()+" · выбрать проект",exact=True).click()
            with p.expect_download() as downloaded:dialog.get_by_role("button",name="Скачать прежний черновик").click()
            assert Path(downloaded.value.path()).read_text(encoding="utf-8")==raw
            assert p.evaluate("localStorage.getItem('aes-studio:AES4:work:'+location.pathname)")==raw
            p.keyboard.press("Escape")
        assert not errors,errors
        for context in contexts:context.close()
    custom_terminal(browser)
    browser.close()
print("P0-04 B GUI PASS: actual SVG endpoints all 3 boards, 18 exact screen pairs, distinct terminals, permutation, zoom, move, unresolved undo, AES/4 refusal/recovery")

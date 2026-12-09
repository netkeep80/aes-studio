"""S6-C4d-A: sandbox UI edits the S4 carrier using trusted transactions."""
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
    def head():
        return page.locator("#head").input_value()
    def confirm():
        previous=head()
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        candidate=page.locator("#tx-candidate").text_content().split(": ",1)[1]
        assert candidate!=previous,(candidate,previous)
        # Diagnostic only: a real pointer click, no retry/force/evaluate click.
        page.evaluate("""() => {
            window.__txTrace={events:[],abort:new AbortController()};
            const t=window.__txTrace;
            for(const type of ['pointerdown','pointerup','click','focusin'])
                document.addEventListener(type,e=>{
                    const b=document.getElementById('tx-confirm'),r=b?.getBoundingClientRect();
                    t.events.push({type,target:e.target.id||e.target.tagName,active:document.activeElement?.id,
                      trusted:e.isTrusted,x:e.clientX??null,y:e.clientY??null,scroll:[scrollX,scrollY],
                      button:r?[r.x,r.y,r.width,r.height]:null});
                },{capture:true,signal:t.abort.signal});
        }""")
        try:
            page.locator("#tx-confirm").click()
            expect(page.locator("#head")).to_have_value(candidate,timeout=20000)
            expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
            expect(page.locator("#tx-preview")).not_to_be_visible()
        except AssertionError as exc:
            raise AssertionError((str(exc),{"source":previous,"candidate":candidate,"actual":head(),"host_status":page.locator("#status").text_content(),"entry_status":frame.locator("#studio-status").text_content(),"dialogs":dialogs,"page_errors":errors,"preview_visible":page.locator("#tx-preview").is_visible(),"confirm_events":page.evaluate("window.__txTrace.events")})) from exc
        finally:
            page.evaluate("window.__txTrace.abort.abort();delete window.__txTrace")
    frame=launch(source)
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P1")
    doc=frame.locator("#studio-document")
    def project():
        return json.loads(doc.text_content())
    peer=project()
    frame.locator("#studio-view").select_option("project")
    frame.locator("#studio-new-id").fill("Structure")
    frame.locator("#studio-new-name").fill("Конструкция")
    frame.locator("#studio-create").click()
    confirm()
    expect(select).to_have_value("Structure")
    p=project()
    frame.locator("#studio-view").select_option("physical")
    frame.locator("#studio-structure summary").click()
    mode=frame.locator("#studio-structure-mode")
    kind=frame.locator("#studio-structure-kind")
    key=frame.locator("#studio-structure-key")
    parent=frame.locator("#studio-structure-parent")
    origin=frame.locator("#studio-structure-origin")
    size=frame.locator("#studio-structure-size")
    existing=frame.locator("#studio-structure-existing")
    apply=frame.locator("#studio-structure-apply")
    def prepare(k,id_,par,orig,sz):
        mode.select_option("create")
        kind.select_option(k)
        key.fill(id_)
        if par:
            parent.select_option(par)
            origin.fill(orig)
        size.fill(sz)
    start=head()
    prepare("building","B",None,None,"1000000,1000000,1000000")
    apply.click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    assert head()==start and project()==p
    apply.click();confirm()
    p["physical"]["places"]["B"]={"kind":"building","sizeUm":[1000000]*3}
    assert project()==p, (project(),p,frame.locator('#studio-status').text_content())
    prepare("room","R","B","0,0,0","900000,900000,900000")
    apply.click();confirm()
    p["physical"]["places"]["R"]={"kind":"room","parent":"B","originUm":[0]*3,"sizeUm":[900000]*3}
    prepare("board","DB","R","0,0,0","400000,300000,200000")
    apply.click();confirm()
    p["physical"]["places"]["DB"]={"kind":"board","parent":"R","originUm":[0]*3,"sizeUm":[400000,300000,200000]}
    prepare("rail","R1","DB","10000,30000,20000","105000")
    apply.click();confirm()
    p["physical"]["rails"]["R1"]={"place":"DB","originUm":[10000,30000,20000],"lengthUm":105000}
    assert project()==p, (project(),p,frame.locator('#studio-status').text_content())
    expect(frame.locator("#studio-board-svg [data-board-rail]")).to_have_count(1)
    print("S6C4DA-B01 empty project hierarchy, cancellation and SVG PASS")
    mode.select_option("edit");kind.select_option("board");existing.select_option("DB")
    expect(key).to_be_disabled();expect(parent).to_be_disabled()
    before=head()
    size.fill("5000,300000,200000")
    apply.click()
    expect(frame.locator("#studio-status")).to_contain_text("STRUCTURE_GEOMETRY")
    assert project()==p and head()==before
    size.fill("450000,350000,200000")
    apply.click();confirm()
    p["physical"]["places"]["DB"]["sizeUm"]=[450000,350000,200000]
    assert project()==p, (project(),p,frame.locator('#studio-status').text_content())
    expect(frame.locator("#studio-board-info")).to_contain_text("450000 × 350000 × 200000")
    before=head()
    existing.select_option("DB")
    apply.click()
    expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
    assert head()==before and project()==p
    print("S6C4DA-B02 rejection, exact edit, no-op PASS")
    select.select_option("P1")
    assert project()==peer and head()==before
    kind.select_option("board")
    expect(existing.locator("option")).to_have_count(2)
    select.select_option("Structure")
    assert project()==p and head()==before
    saved=Path(tmp)/"structure.html"
    with page.expect_download() as download:
        page.locator("#save").click()
    download.value.save_as(saved)
    frame=launch(saved)
    frame.locator("#studio-project").select_option("Structure")
    doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-view").select_option("physical")
    expect(frame.locator("#studio-board-svg [data-board-rail]")).to_have_count(1)
    assert not errors,errors
    print("S6C4DA-B03 project isolation, offline reopen PASS")
    browser.close()

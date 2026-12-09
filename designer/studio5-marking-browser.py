"""S6-C4f: actual physical marking, independent of graphical color."""
import json, os, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(accept_downloads=True,offline=True,viewport={"width":1800,"height":1200})
    page=ctx.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    def launch(path):
        page.goto(path.as_uri());page.wait_for_function("document.getElementById('head').value.length===64")
        page.locator("#launch-entry").click();return page.frame_locator("#entry-area iframe")
    def head():return page.locator("#head").input_value()
    def confirm(previous):
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        candidate=page.locator("#tx-candidate").text_content().split(": ",1)[1];assert candidate!=previous
        button=page.locator("#tx-confirm");button.focus();expect(button).to_be_focused();button.press("Space")
        expect(page.locator("#head")).to_have_value(candidate,timeout=20000)
        expect(frame.locator("#studio-status")).to_contain_text("Сохранено")
        expect(page.locator("#tx-preview")).not_to_be_visible()
    frame=launch(source);select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P/2~x");doc=frame.locator("#studio-document")
    def project():return json.loads(doc.text_content())
    peer=project();select.select_option("P1");p=project()
    frame.locator("#studio-view").select_option("physical")
    frame.locator("#studio-physical-scope").select_option("owner");frame.locator("#studio-route-owner").select_option('["X","H","L"]')
    frame.locator("#studio-markings > summary").click()
    target=frame.locator("#studio-mark-target");role=frame.locator("#studio-mark-role");color=frame.locator("#studio-mark-color");auto=frame.locator("#studio-mark-auto");apply=frame.locator("#studio-mark-apply");remove=frame.locator("#studio-mark-remove");status=frame.locator("#studio-status")
    k='["internal","X","H","L","W"]';target.select_option(k);expect(auto).to_be_disabled()
    before=head();role.select_option("PE");auto.click();expect(color).to_have_value("pe");assert head()==before and project()==p
    expect(color.locator("option[value=red]")).to_have_count(0)
    apply.click();expect(page.locator("#tx-preview")).to_be_visible()
    page.evaluate("""() => {
        window.__txTrace={events:[],abort:new AbortController()};
        const t=window.__txTrace;
        for(const type of ['pointerdown','pointerup','click','focusin'])
            document.addEventListener(type,e=>{
                const b=document.getElementById('tx-cancel'),r=b?.getBoundingClientRect();
                t.events.push({type,target:e.target.id||e.target.tagName,active:document.activeElement?.id,
                  trusted:e.isTrusted,x:e.clientX??null,y:e.clientY??null,scroll:[scrollX,scrollY],
                  button:r?[r.x,r.y,r.width,r.height]:null});
            },{capture:true,signal:t.abort.signal});
    }""")
    try:
        page.locator("#tx-cancel").click();expect(status).to_contain_text("Отменено")
        expect(page.locator("#tx-preview")).not_to_be_visible()
        assert head()==before and project()==p
    except Exception as exc:
        raise AssertionError((str(exc),{"source":before,"actual":head(),"host_status":page.locator("#status").text_content(),"entry_status":status.text_content(),"page_errors":errors,"preview_visible":page.locator("#tx-preview").is_visible(),"cancel_events":page.evaluate("window.__txTrace.events")})) from exc
    finally:
        page.evaluate("window.__txTrace.abort.abort();delete window.__txTrace")
    apply.click();confirm(before);p["physical"]["markings"]={"/internal/X/H/L/W":{"role":"PE","color":"pe"}};assert project()==p
    expect(frame.locator('[data-board-wire="W"]')).to_have_attribute("data-marking","pe")
    expect(frame.locator('[data-marking-stripe="W"]')).to_have_count(1)
    print("S6C4F-B01 automatic physical PE, cancel, exact commit and two-color route PASS")
    free='["internalCore","X","H","C","s"]';target.select_option(free);before=head();expect(auto).to_be_disabled()
    color.select_option("white");apply.click();confirm(before);p["physical"]["markings"]["/internalCore/X/H/C/s"]={"role":None,"color":"white"};assert project()==p
    target.select_option('["internal","Y","H","L","W"]');expect(color).to_have_value("");expect(role).to_have_value("")
    target.select_option(k);before=head();apply.click();expect(status).to_contain_text("Сохранено");assert head()==before and project()==p
    target.select_option(k);remove.click();confirm(before);del p["physical"]["markings"]["/internal/X/H/L/W"];assert project()==p
    expect(frame.locator('[data-board-wire="W"]')).to_have_attribute("data-marking","UNKNOWN")
    print("S6C4F-B02 manual free core, independent occurrence, no-op, removal and unknown PASS")
    before=head();select.select_option("P/2~x");assert project()==peer and head()==before
    select.select_option("P1");assert project()==p
    saved=Path(tmp)/"markings.html"
    with page.expect_download() as download:page.locator("#save").click()
    download.value.save_as(saved);frame=launch(saved);frame.locator("#studio-project").select_option("P1");doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-view").select_option("physical");frame.locator("#studio-markings > summary").click()
    frame.locator("#studio-mark-target").select_option(free);expect(frame.locator("#studio-mark-color")).to_have_value("white")
    assert not errors,errors
    print("S6C4F-B03 project isolation and offline reopen PASS")
    browser.close()

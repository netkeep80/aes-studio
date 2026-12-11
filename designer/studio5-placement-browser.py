"""S6-C4d-B: actual /5 sandbox, placement lifecycle and preserved electrical identity."""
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
    def head():
        return page.locator("#head").input_value()
    def decide(confirm=True):
        previous=head()
        control='tx-confirm' if confirm else 'tx-cancel'
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        candidate=page.locator("#tx-candidate").text_content().split(": ",1)[1]
        assert candidate!=previous,(candidate,previous)
        # Observe the actual pointer path and host state; never retry or force a click.
        page.evaluate("""control => {
            window.__txTrace={events:[],abort:new AbortController()};
            const t=window.__txTrace;
            for(const type of ['pointerdown','pointerup','pointercancel','click','focusin','scroll'])
                document.addEventListener(type,e=>{
                    const b=document.getElementById(control),r=b?.getBoundingClientRect();
                    const pane=document.getElementById('tx-preview'),main=document.querySelector('main');
                    const hit=Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)?
                        document.elementFromPoint(e.clientX,e.clientY):null;
                    t.events.push({type,target:e.target.id||e.target.tagName,active:document.activeElement?.id,
                      trusted:e.isTrusted,x:e.clientX??null,y:e.clientY??null,scroll:[scrollX,scrollY,main?.scrollTop,pane?.scrollTop],
                      hit:hit?.id||hit?.tagName||null,button:r?[r.x,r.y,r.width,r.height]:null});if(t.events.length>128)t.events.shift();
                },{capture:true,signal:t.abort.signal});
        }""",control)
        try:
            page.locator("#"+control).click()
            expect(page.locator("#head")).to_have_value(candidate if confirm else previous,timeout=20000)
            expect(frame.locator("#studio-status")).to_contain_text("Сохранено" if confirm else "Отменено")
            expect(page.locator("#tx-preview")).not_to_be_visible()
            events=page.evaluate("window.__txTrace.events")
            trusted=[e["type"] for e in events if e["target"]==control and e["trusted"]]
            assert all(t in trusted for t in ("pointerdown","pointerup","click")),events
            print("KVM TX pointer witness",page.viewport_size,control,previous,candidate,head(),trusted)
        except Exception as exc:
            raise AssertionError((str(exc),{"source":previous,"candidate":candidate,"actual":head(),
                "host_status":page.locator("#status").text_content(),
                "entry_status":frame.locator("#studio-status").text_content(),"page_errors":errors,
                "preview_visible":page.locator("#tx-preview").is_visible(),
                "viewport":page.viewport_size,"control":control,
                "events":page.evaluate("window.__txTrace.events")})) from exc
        finally:
            page.evaluate("window.__txTrace.abort.abort();delete window.__txTrace")
    def confirm(): decide()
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
    frame.locator('[data-board-view-mode="placement"]').click()
    frame.locator("#studio-structure > summary").click()
    def create_structure(kind_,key_,parent_,origin_,size_):
        frame.locator("#studio-structure-mode").select_option("create")
        frame.locator("#studio-structure-kind").select_option(kind_)
        frame.locator("#studio-structure-key").fill(key_)
        frame.locator("#studio-structure-parent").select_option(parent_)
        frame.locator("#studio-structure-origin").fill(origin_)
        frame.locator("#studio-structure-size").fill(size_)
        frame.locator("#studio-structure-apply").click()
        confirm()
    create_structure("board","DB2","R","800000,100000,1000000","250000,200000,150000")
    p["physical"]["places"]["DB2"]={"kind":"board","parent":"R","originUm":[800000,100000,1000000],"sizeUm":[250000,200000,150000]}
    assert project()==p,(project(),p)
    page.set_viewport_size({"width":1280,"height":800})
    create_structure("rail","R2","DB2","20000,20000,10000","140000")
    p["physical"]["rails"]["R2"]={"place":"DB2","lengthUm":140000,"originUm":[20000,20000,10000]}
    assert project()==p,(project(),p)
    frame.locator("#studio-structure > summary").click()
    boards=frame.locator("#studio-board")
    boards.select_option("DB")
    print("S6C4DB-B00 integrated structure setup, exact document PASS")
    graph=frame.locator("#studio-board-svg")
    mounts=frame.locator("#studio-mount-node")
    mode=frame.locator("#studio-mount-mode")
    kind=frame.locator("#studio-mount-kind")
    new_node=frame.locator("#studio-mount-new-node")
    expect(frame.locator("#studio-mount-key")).to_have_count(0)
    board=frame.locator("#studio-mount-board")
    origin=frame.locator("#studio-mount-origin")
    rails=frame.locator("#studio-mount-rail")
    offset=frame.locator("#studio-mount-offset")
    apply=frame.locator("#studio-mount-apply")
    remove=frame.locator("#studio-mount-remove")
    status=frame.locator("#studio-status")
    mounts.select_option('/P/N')
    initial=head()
    remove.click()
    decide(False)
    assert head()==initial and project()==p
    remove.click();confirm()
    page.set_viewport_size({"width":1800,"height":1200})
    del p["physical"]["placements"]["/P/N"]
    assert project()==p
    expect(mode).to_have_value("edit")
    before=head()
    surface=graph.locator("[data-board-surface]")
    # Direct initial position on the known board; unknown Z is not inferred.
    boards.select_option("DB2")
    mode.select_option("create");new_node.select_option('["P","N"]')
    surface.scroll_into_view_if_needed()
    box=surface.bounding_box()
    page.mouse.click(box["x"]+box["width"]*.7,box["y"]+box["height"]*.7)
    expect(frame.locator("#studio-mount-info")).to_contain_text("Укажите глубину Z")
    assert origin.input_value().split(",")[-1].strip()=="" and head()==before and project()==p
    expect(apply).to_be_disabled()
    expect(boards).to_be_disabled()
    frame.locator("#studio-nav-scheme").click()
    expect(frame.locator("#studio-nav-physical")).to_have_attribute("aria-pressed","true")
    origin.fill("10000,10000,10000")
    apply.click();confirm()
    p["physical"]["placements"]["/P/N"]={"place":"DB2","originUm":[10000]*3}
    assert project()==p,(project(),p)
    expect(boards).to_have_value("DB2")
    expect(graph.locator("[data-board-node]")).to_have_count(1)
    print("S6C4DB-B01 remove/cancel, initial nested placement and exact document PASS")
    target=graph.locator("[data-board-node] rect").first
    target.scroll_into_view_if_needed()
    box=target.bounding_box()
    x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    before=head()
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+20,y+20,steps=6);page.mouse.up()
    expect(mounts).to_have_value('/P/N')
    expect(frame.locator("#studio-mount-info")).to_contain_text("запись не выполнена")
    xyz=[int(v.strip()) for v in origin.input_value().split(",")]
    assert xyz[0]>10000 and xyz[1]>10000 and xyz[2]==10000 and head()==before and project()==p
    origin.fill("30000,20000,10000")
    apply.click();confirm()
    p["physical"]["placements"]["/P/N"]["originUm"]=[30000,20000,10000]
    assert project()==p
    print("S6C4DB-B02 free XY drag, invariant Z, explicit exact commit PASS")
    mounts.select_option('/P/N')
    kind.select_option("rail")
    rails.select_option("R1");offset.fill("0")
    before=head();apply.click()
    expect(status).to_contain_text("RAIL_COLLISION")
    assert head()==before and project()==p
    offset.fill("35000");apply.click();confirm()
    p["physical"]["placements"]["/P/N"]={"rail":"R1","startUm":35000}
    assert project()==p
    expect(boards).to_have_value("DB")
    mounts.select_option('/P/N')
    source=graph.locator('[data-board-node][aria-pressed=true] > rect').first
    target=frame.locator('[data-studio-board-nav="DB2"]')
    source.scroll_into_view_if_needed();target.scroll_into_view_if_needed()
    a=source.bounding_box();b=target.bounding_box()
    x,y=a["x"]+a["width"]/2,a["y"]+a["height"]/2
    tx,ty=b["x"]+b["width"]/2,b["y"]+b["height"]/2
    before=head()
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(tx,ty,steps=8)
    expect(target).to_have_attribute("data-mount-drop","true")
    page.mouse.up()
    expect(target).not_to_have_attribute("data-mount-drop","true")
    expect(kind).to_have_value("free");expect(board).to_have_value("DB2")
    expect(origin).to_have_value("");expect(apply).to_be_disabled()
    assert project()==p and head()==before
    frame.locator("#studio-mount-discard").click()
    expect(kind).to_have_value("rail");expect(board).to_have_value("DB")
    assert project()==p and head()==before
    # The restored inspector and operation area scroll independently of the
    # cabinet; reacquire the visible hit targets after clicking discard.
    source.scroll_into_view_if_needed();target.scroll_into_view_if_needed()
    a=source.bounding_box();b=target.bounding_box()
    x,y=a["x"]+a["width"]/2,a["y"]+a["height"]/2
    tx,ty=b["x"]+b["width"]/2,b["y"]+b["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(tx,ty,steps=8)
    expect(target).to_have_attribute("data-mount-drop","true")
    page.mouse.up()
    expect(target).not_to_have_attribute("data-mount-drop","true")
    expect(board).to_have_value("DB2");expect(origin).to_have_value("")
    origin.fill("10000,10000,10000")
    apply.click();confirm()
    p["physical"]["placements"]["/P/N"]={"place":"DB2","originUm":[10000]*3}
    assert project()==p
    expect(boards).to_have_value("DB2")
    mounts.select_option('/P/N')
    before=head()
    expect(apply).to_be_disabled()
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert head()==before and project()==p
    select.select_option("P/2~x")
    assert project()==peer and head()==before
    expect(mode).to_have_value("edit");expect(mounts).to_have_value("")
    select.select_option("P1");assert project()==p
    print("S6C4DB-B03 both mount kinds, collision refusal, cross-board, no-op, isolation PASS")
    boards.select_option("DB")
    mounts.select_option('/P/M')
    hit=graph.locator('[data-rail-target=\'["rail","R1"]\']')
    expect(hit).to_have_count(1)
    hit.scroll_into_view_if_needed()
    box=hit.bounding_box()
    x=box["x"]+box["width"]*.85;y=box["y"]+box["height"]/2
    page.mouse.click(x,y)
    expect(frame.locator("#studio-mount-info")).to_contain_text("Выбрана позиция на рейке")
    assert int(offset.input_value())>70000 and head()==before and project()==p
    frame.locator("#studio-mount-discard").click()
    boards.select_option("DB2")
    print("UI-R2 direct rail position selection without implicit transaction PASS")
    # Two distinct rails on the same board, actual drag, no implicit commit.
    frame.locator("#studio-structure > summary").click()
    create_structure("rail","R3","DB2","20000,110000,10000","140000")
    p["physical"]["rails"]["R3"]={"place":"DB2","lengthUm":140000,"originUm":[20000,110000,10000]}
    frame.locator("#studio-structure > summary").click()
    mounts.select_option('/P/N');kind.select_option("rail");rails.select_option("R2");offset.fill("10000")
    apply.click();confirm();p["physical"]["placements"]["/P/N"]={"rail":"R2","startUm":10000}
    assert project()==p
    rect=graph.locator('[data-board-node] > rect').first
    target=graph.locator('[data-rail-target=\'["rail","R3"]\']')
    rect.scroll_into_view_if_needed()
    a=rect.bounding_box();b=target.bounding_box()
    # Align the top-left mounting origin with the target rail; preserve grab offset.
    x=a["x"]+a["width"]/2;y=a["y"]+a["height"]/2
    before=head()
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(b["x"]+b["width"]*.3+a["width"]/2,b["y"]+b["height"]/2+a["height"]/2,steps=8);page.mouse.up()
    expect(rails).to_have_value("R3")
    expect(frame.locator("#studio-mount-info")).to_contain_text("Выбрана рейка R3")
    start=int(offset.input_value());assert start>0 and project()==p and head()==before
    # A separate out-of-range command must still be refused by the existing validator.
    offset.fill("140000");apply.click();expect(status).to_contain_text("RAIL_BOUNDS");assert project()==p and head()==before
    offset.fill(str(start));apply.click();decide(False);assert project()==p and head()==before
    apply.click();confirm();p["physical"]["placements"]["/P/N"]={"rail":"R3","startUm":start}
    assert project()==p;before=head()
    print("UI-R2 actual rail-to-rail drag and explicit cancellation/commit PASS")
    saved=Path(tmp)/"placement.html"
    with page.expect_download() as download:
        page.locator("#save").click()
    download.value.save_as(saved)
    frame=launch(saved)
    frame.locator("#studio-project").select_option("P1")
    doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-nav-physical").click()
    frame.locator("#studio-board").select_option("DB2")
    expect(frame.locator("#studio-board-svg [data-board-node]")).to_have_count(1)
    assert not errors,errors
    print("S6C4DB-B04 offline reopen PASS")
    browser.close()

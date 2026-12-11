"""S6-C4g-B2: persisted detail layout and nonconducting visual bus."""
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
    peer=project();select.select_option("P1");p=project();before=head()
    frame.locator("#studio-nav-network").click()
    frame.locator("#studio-global-mode").select_option("detail")
    layout=frame.locator("#studio-detail-layout");layout.select_option("free")
    svg=frame.locator("#studio-detail-svg");card=svg.locator('[data-detail-card=\'["A","K"]\']')
    card.scroll_into_view_if_needed();oldx=int(card.get_attribute("x"));oldy=int(card.get_attribute("y"));box=card.bounding_box()
    x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+80,y,steps=8);page.mouse.up()
    expect(frame.locator("#studio-detail-status")).to_contain_text("черновик не сохранён")
    newx=int(card.get_attribute("x"));newy=int(card.get_attribute("y"));assert newx>oldx and newy==oldy
    expect(frame.locator("#studio-global-scale")).to_be_disabled();expect(layout).to_be_disabled()
    select.select_option("P/2~x");expect(select).to_have_value("P1")
    assert project()==p and head()==before
    frame.locator("#studio-detail-bus-tools > summary").click()
    busId=frame.locator("#studio-detail-bus-id");busMembers=frame.locator("#studio-detail-bus-members")
    busId.fill("BUS-1");members=['/core/C0/p','/external/W'];busMembers.select_option(members)
    frame.locator("#studio-detail-bus-apply").click();expect(svg.locator('[data-detail-bus="BUS-1"]')).to_have_count(1)
    expect(svg.locator('[data-bus-selected="true"]')).to_have_count(2)
    corridor=svg.locator('[data-detail-bus="BUS-1"]')
    cx,cy,cw,ch=[int(corridor.get_attribute(k)) for k in ("x","y","width","height")]
    tracks=set()
    for line in svg.locator('[data-bus-selected="true"]').all():
        points=[tuple(map(int,q.split(","))) for q in line.get_attribute("points").split()]
        track=[a[1] for a,b in zip(points,points[1:]) if a[0]==cx and b[0]==cx+cw and a[1]==b[1] and cy<a[1]<cy+ch]
        assert len(track)==1
        tracks.add(track[0])
    assert len(tracks)==2
    assert project()==p and head()==before
    save=frame.locator("#studio-detail-save");save.click();expect(page.locator("#tx-preview")).to_be_visible()
    cancel=page.locator("#tx-cancel")
    cancel.scroll_into_view_if_needed()
    page.evaluate("""() => {
      window.__cancelTrace=[];
      for(const type of ['pointerdown','pointerup','click'])
        document.addEventListener(type,e=>window.__cancelTrace.push([type,e.target.id,e.isTrusted]),{capture:true,once:true});
    }""")
    cancel.click()
    try:
        expect(page.locator("#tx-preview")).not_to_be_visible()
        expect(frame.locator("#studio-status")).to_contain_text("Отменено")
    finally:
        trace=page.evaluate("window.__cancelTrace");print("Network cancellation pointer witness",trace)
    assert all([t,"tx-cancel",True] in trace for t in ("pointerdown","pointerup","click")),trace
    assert project()==p and head()==before;expect(save).to_be_enabled();save.click();confirm(before)
    p["layout"]={"positions":{},"routes":{},"network":{"board":{"positions":{'/A/K':[newx,newy]},"buses":{"BUS-1":{x:True for x in members}}}}}
    assert project()==p
    expect(card).to_have_attribute("x",str(newx))
    print("S6C4GB2-B01 drag, switch protection, exact visual bus, cancel and commit PASS")
    before=head();layout.select_option("vertical");expect(card).to_have_attribute("x",str(oldx));assert project()==p
    frame.locator("#studio-detail-bus").select_option("BUS-1")
    expect(frame.locator("#studio-detail-members [data-detail-member]")).to_have_count(2)
    expect(svg.locator('[data-bus-selected="true"]')).to_have_count(2)
    expect(frame.locator("#studio-detail-info")).to_contain_text("НЕ электрическое объединение")
    layout.select_option("free");expect(card).to_have_attribute("x",str(newx))
    frame.locator("#studio-global-scale").select_option("building");expect(svg.locator("[data-detail-bus]")).to_have_count(0)
    frame.locator("#studio-global-scale").select_option("board");expect(card).to_have_attribute("x",str(newx))
    select.select_option("P/2~x");assert project()==peer and head()==before
    select.select_option("P1");assert project()==p and head()==before
    print("S6C4GB2-B02 vertical grouping, bus selection, independent scale/project PASS")
    saved=Path(tmp)/"network-layout.html"
    with page.expect_download() as download:page.locator("#save").click()
    download.value.save_as(saved);frame=launch(saved);frame.locator("#studio-project").select_option("P1");doc=frame.locator("#studio-document")
    assert project()==p and head()==before
    frame.locator("#studio-nav-network").click();frame.locator("#studio-global-mode").select_option("detail");frame.locator("#studio-detail-layout").select_option("free")
    svg=frame.locator("#studio-detail-svg");expect(svg.locator('[data-detail-card=\'["A","K"]\']')).to_have_attribute("x",str(newx))
    frame.locator("#studio-detail-bus-tools > summary").click();frame.locator("#studio-detail-bus").select_option("BUS-1")
    expect(svg.locator('[data-bus-selected="true"]')).to_have_count(2)
    frame.locator("#studio-detail-bus-remove").click();expect(svg.locator("[data-detail-bus]")).to_have_count(0)
    frame.locator("#studio-detail-discard").click();expect(svg.locator('[data-detail-bus="BUS-1"]')).to_have_count(1)
    assert project()==p and head()==before
    assert not errors,errors
    print("S6C4GB2-B03 offline reopen, exact persisted layout and bus removal draft/discard PASS")
    browser.close()

"""S6-C3b: free placement and actual pointer drags without engineering changes."""
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
pattern=r'<script id="db-store" type="application/json">([\s\S]*?)</script>'
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(accept_downloads=True,offline=True,viewport={'width':1800,'height':1200})
    page=ctx.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    def open_file(path):
        page.goto(path.as_uri())
        page.wait_for_function("document.getElementById('head').value.length===64")
        return page.locator("#head").input_value()
    def launch():
        page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
        page.locator("#launch-entry").click()
        frame=page.frame_locator("#entry-area iframe")
        expect(frame.locator("#studio-project option")).to_have_count(3,timeout=20000)
        return frame
    def save(name):
        p=Path(tmp)/name
        with page.expect_download() as download:
            page.locator("#save").click()
        download.value.save_as(p)
        return p
    def read(path,head):
        raw=re.search(pattern,path.read_text(encoding="utf-8")).group(1)
        return page.evaluate("""async ({raw,head})=>{
            const db=HTML_DBMS,s=db.parseStore(raw);
            if((await db.openDatabase(s,head)).status!=='complete')throw Error('invalid fixture');
            return {root:db.readState(s,head),count:db.storeInfo(s).count,store:db.snapshot(s)}
        }""",{"raw":raw,"head":head})
    initial=open_file(source)
    frame=launch()
    frame.locator("#studio-project").select_option("P1")
    graph=frame.locator("#studio-diagram")
    before=read(save("before.html"),initial)
    status=frame.locator("#studio-layout-status")
    def geometry():
        return graph.evaluate("""svg=>({
          boxes:[...svg.querySelectorAll('[data-occurrence]')].map(g=>{
            const r=g.querySelector('rect');return [g.getAttribute('data-occurrence'),...['x','y','width','height'].map(k=>Number(r.getAttribute(k)))]
          }),
          edges:[...svg.querySelectorAll('[data-connection]')].map(e=>[e.getAttribute('data-connection'),e.getAttribute('points')])
        })""")
    def drag(target,dx,dy):
        target.scroll_into_view_if_needed()
        box=target.bounding_box()
        assert box and box["width"]>0 and box["height"]>0
        x=box["x"]+box["width"]/2
        y=box["y"]+box["height"]/2
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+dx,y+dy,steps=6)
        page.mouse.up()
    original=geometry()
    grip=graph.locator("[data-layout-node]").first
    drag(grip,60,0)
    expect(status).to_contain_text("Раскладка изменена")
    moved=geometry()
    assert moved["boxes"][0][1]==original["boxes"][0][1]+60
    assert moved["boxes"][0][2:]==original["boxes"][0][2:]
    assert moved["edges"]!=original["edges"]
    drag(grip,0,30)
    expect(status).to_contain_text("перекрытие аппаратов")
    assert geometry()==moved
    print("S6C3B-BROWSER-01 apparatus drag, reroute, collision rejection PASS")
    frame.locator("#studio-edge-select").select_option("E1")
    handle=graph.locator('[data-layout-edge="E1"]')
    expect(handle).to_be_visible()
    drag(handle,40,0)
    expect(status).to_contain_text("Раскладка изменена")
    edited=geometry()
    old=dict(moved["edges"])
    new=dict(edited["edges"])
    def points(raw):
        return [tuple(map(float,p.split(","))) for p in raw.split()]
    a,b=points(old["E1"]),points(new["E1"])
    assert a[0]==b[0] and a[-1]==b[-1] and b[1][0]==a[1][0]+40 and b[2][0]==a[2][0]+40
    assert edited["boxes"]==moved["boxes"] and all(new[k]==v for k,v in old.items() if k!="E1")
    drag(handle,int(min(b[0][0],b[-1][0])-20-b[1][0]),0)
    expect(status).to_contain_text("Сегмент пересекает аппарат")
    assert geometry()==edited
    assert page.locator("#head").input_value()==initial
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert read(save("after-drags.html"),initial)==before
    print("S6C3B-BROWSER-02 segment drag, invalid lane refusal, unchanged physical store PASS")
    frame.locator("#studio-layout-reset").click()
    expect(status).to_have_text("Автоматическая раскладка")
    assert geometry()==original
    dy=original["boxes"][1][2]-original["boxes"][0][2]
    drag(grip,500,dy)
    expect(status).to_contain_text("Раскладка изменена")
    free=geometry()
    assert free["boxes"][0][1]==original["boxes"][0][1]+500
    assert free["boxes"][0][2]==free["boxes"][1][2]
    for i,(_,x,y,w,h) in enumerate(free["boxes"]):
        for _,u,v,r,t in free["boxes"][i+1:]:
            assert x+w<=u or u+r<=x or y+h<=v or v+t<=y
    for _,raw in free["edges"]:
        path=points(raw)
        for (x,y),(u,v) in zip(path,path[1:]):
            assert x==u or y==v
            for _,rx,ry,rw,rh in free["boxes"]:
                if y==v and ry<y<ry+rh:
                    assert max(min(x,u),rx)>=min(max(x,u),rx+rw)
                if x==u and rx<x<rx+rw:
                    assert max(min(y,v),ry)>=min(max(y,v),ry+rh)
    assert read(save("free.html"),initial)==before
    frame.locator("#studio-project").select_option("P/2~x")
    frame.locator("#studio-project").select_option("P1")
    assert geometry()==original
    assert read(save("reset.html"),initial)==before
    assert not errors,errors
    print("S6C3B-BROWSER-03 side-by-side placement, obstacle oracle, reset, project switch, no writes PASS")
    print("S6-C3b browser layout 3/3 PASS")
    browser.close()

"""S6-C3d-B: actual browser layout persistence, history and file transfer."""
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
pattern=r'(<script id="db-store" type="application/json">)([\s\S]*?)(</script>)'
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
        return page.frame_locator("#entry-area iframe")
    def save(name):
        path=Path(tmp)/name
        with page.expect_download() as download:
            page.locator("#save").click()
        download.value.save_as(path)
        return path
    def read_root(path,head):
        raw=re.search(pattern,path.read_text(encoding="utf-8")).group(2)
        return page.evaluate("""async ({raw,head})=>{
          const db=HTML_DBMS,s=db.parseStore(raw);
          if((await db.openDatabase(s,head)).status!=='complete')throw Error('invalid fixture');
          return {root:db.readState(s,head),count:db.storeInfo(s).count,store:db.snapshot(s)}
        }""",{"raw":raw,"head":head})
    def carrier(name,root):
        info=page.evaluate("""async root=>{
          const db=HTML_DBMS,s=db.newStore(),g=await db.genesis(s,root,{publish:true});
          db.commit(s,g.stage);return {head:g.head,store:JSON.stringify(db.snapshot(s))}
        }""",root)
        target=Path(tmp)/name
        data=info["store"].replace("<","\\u003c")
        target.write_text(re.sub(pattern,lambda m:m.group(1)+data+m.group(3),source.read_text(encoding="utf-8"),count=1),encoding="utf-8")
        return target,info["head"]
    def confirm(status):
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        page.locator("#tx-confirm").click()
        expect(status).to_contain_text("Сохранено")
    initial=open_file(source)
    frame=launch()
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P1")
    before=read_root(save("before.html"),initial)
    graph=frame.locator("#studio-diagram")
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
        x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+dx,y+dy,steps=6);page.mouse.up()
    original=geometry()
    def edge_ink(key):
        line=graph.locator("[data-connection="+json.dumps(key)+"]")
        return (line.get_attribute("stroke"),line.get_attribute("data-color-mode"))
    initial_ink=edge_ink("E1")
    assert initial_ink[1]=="auto"
    layout_status=frame.locator("#studio-layout-status")
    status=frame.locator("#studio-status")
    layout_save=frame.locator("#studio-layout-save")
    layout_discard=frame.locator("#studio-layout-discard")
    reset=frame.locator("#studio-layout-reset")
    expect(layout_save).to_be_disabled()
    drag(graph.locator("[data-layout-node]").first,60,0)
    expect(layout_status).to_contain_text("Раскладка изменена")
    frame.locator("#studio-edge-select").select_option("E1")
    drag(graph.locator('[data-layout-edge="E1"]:visible'),40,0)
    expect(layout_status).to_contain_text("Раскладка изменена")
    drafted=geometry()
    key,x,y,_,_=drafted["boxes"][0]
    path=[list(map(float,p.split(","))) for p in dict(drafted["edges"])["E1"].split()]
    color=frame.locator("#studio-connection-color")
    auto_color=frame.locator("#studio-connection-auto")
    color.fill("#123abc")
    expect(frame.locator("#studio-connection-color-mode")).to_have_text("Ручной цвет")
    assert edge_ink("E1")==("#123abc","manual")
    frame.locator("#studio-edge-select").select_option("E2")
    assert edge_ink("E1")==("#123abc","manual")
    frame.locator("#studio-edge-select").select_option("E1")
    expect(color).to_have_value("#123abc")
    auto_color.click()
    assert edge_ink("E1")==initial_ink and geometry()==drafted
    color.fill("#123abc")
    assert edge_ink("E1")==("#123abc","manual")
    address="/"+"/".join(s.replace("~","~0").replace("/","~1") for s in json.loads(key))
    layout={"positions":{address:[x,y]},"routes":{"E1":path[1:-1]},"colors":{"E1":"#123abc"}}
    candidate={**before["root"]["projects"]["P1"],"layout":layout}
    expect(layout_save).to_be_enabled()
    expect(frame.locator("#studio-export")).to_be_disabled()
    expect(frame.locator("#studio-node-add")).to_be_disabled()
    select.select_option("P/2~x")
    expect(select).to_have_value("P1")
    assert geometry()==drafted
    layout_save.click()
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    assert geometry()==drafted and edge_ink("E1")==("#123abc","manual") and read_root(save("cancelled.html"),initial)==before
    layout_save.click()
    confirm(status)
    current=page.locator("#head").input_value()
    saved=save("layout.html")
    exact=read_root(saved,current)
    expected={**before["root"],"projects":{**before["root"]["projects"],"P1":candidate}}
    assert exact["root"]==expected and exact["count"]==before["count"]+1
    assert geometry()==drafted
    expect(layout_save).to_be_disabled()
    historical=read_root(saved,initial)
    assert historical['root']==before['root']
    assert historical['store']==exact['store'] and historical['count']==exact['count']
    print("S6C3D-BROWSER-01 draft, navigation guard, trusted cancel/save, exact one commit and history PASS")
    select.select_option("P/2~x")
    assert edge_ink("E1")==initial_ink
    select.select_option("P1")
    assert geometry()==drafted and edge_ink("E1")==("#123abc","manual")
    assert open_file(saved)==current
    frame=launch();select=frame.locator("#studio-project")
    select.select_option("P1",timeout=20000)
    graph=frame.locator("#studio-diagram")
    status=frame.locator("#studio-status")
    assert geometry()==drafted and edge_ink("E1")==("#123abc","manual")
    layout_save=frame.locator("#studio-layout-save")
    layout_discard=frame.locator("#studio-layout-discard")
    reset=frame.locator("#studio-layout-reset")
    expect(layout_save).to_be_disabled()
    reset.click()
    assert geometry()==original and edge_ink("E1")==initial_ink
    expect(layout_save).to_be_enabled()
    layout_save.click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    assert read_root(save("cancel-reset.html"),current)==exact
    layout_discard.click()
    assert geometry()==drafted and edge_ink("E1")==("#123abc","manual")
    expect(layout_save).to_be_disabled()
    # Real file export, not a synthetic reserialization.
    frame.locator("#studio-view").select_option("project")
    frame.locator("#studio-export").click()
    expect(page.locator("#json-export-preview")).to_be_visible()
    with page.expect_download() as download:
        page.locator("#json-export-confirm").click()
    portable=Path(tmp)/"layout-project.json";download.value.save_as(portable)
    expect(status).to_contain_text("Скачивание инициировано")
    assert json.loads(portable.read_bytes())=={"projects":{"P1":candidate}}
    assert read_root(save("after-export.html"),current)==exact
    frame.locator("#studio-view").select_option("scheme")
    reset.click();layout_save.click();confirm(status)
    final=page.locator("#head").input_value()
    reset_file=save("reset.html")
    after=read_root(reset_file,final)
    assert after["root"]==before["root"] and after["count"]==before["count"]+2
    assert read_root(reset_file,current)["root"]==expected
    assert geometry()==original and edge_ink("E1")==initial_ink
    print("S6C3D-BROWSER-02 switch/reopen, reset draft/cancel/discard, real export and confirmed reset PASS")
    dest_root={**before["root"],"projects":{"P1":before["root"]["projects"]["P1"]}}
    dest,dest_head=carrier("destination.html",dest_root)
    assert open_file(dest)==dest_head
    frame=launch();select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(1,timeout=20000)
    status=frame.locator("#studio-status")
    frame.locator("#studio-view").select_option("project")
    frame.locator("#studio-import-file").set_input_files(portable)
    expect(frame.locator("#studio-import-info")).to_contain_text("Идентификатор занят")
    frame.locator("#studio-import-id").fill("Imported/2~x")
    frame.locator("#studio-import").click()
    confirm(status)
    expect(select).to_have_value("Imported/2~x")
    frame.locator("#studio-view").select_option("scheme")
    graph=frame.locator("#studio-diagram")
    assert geometry()==drafted and edge_ink("E1")==("#123abc","manual")
    imported_head=page.locator("#head").input_value()
    imported_file=save("imported.html")
    imported=read_root(imported_file,imported_head)
    assert imported["root"]=={**dest_root,"projects":{**dest_root["projects"],"Imported/2~x":candidate}}
    assert imported["count"]==2 and read_root(imported_file,dest_head)["root"]==dest_root
    assert open_file(imported_file)==imported_head
    frame=launch();frame.locator("#studio-project").select_option("Imported/2~x",timeout=20000)
    graph=frame.locator("#studio-diagram")
    assert geometry()==drafted and edge_ink("E1")==("#123abc","manual")
    print("S6C3D-BROWSER-03 actual file import into independent carrier, exact geometry, manual color and offline reopen PASS")
    # Only auto-color reset, not a geometry reset. Other layout preferences stay.
    status=frame.locator("#studio-status")
    frame.locator("#studio-edge-select").select_option("E1")
    frame.locator("#studio-connection-auto").click()
    assert geometry()==drafted and edge_ink("E1")==initial_ink
    frame.locator("#studio-layout-save").click()
    confirm(status)
    uncolored_head=page.locator("#head").input_value()
    uncolored=read_root(save("auto-color.html"),uncolored_head)
    expected_uncolored={**candidate,"layout":{"positions":layout["positions"],"routes":layout["routes"]}}
    assert uncolored["root"]["projects"]["Imported/2~x"]==expected_uncolored
    assert uncolored["root"]["projects"]["P1"]==dest_root["projects"]["P1"]
    assert uncolored["count"]==3 and geometry()==drafted
    # A preference in isolation needs neither positions nor manual paths.
    frame.locator("#studio-project").select_option("P1")
    graph=frame.locator("#studio-diagram")
    frame.locator("#studio-edge-select").select_option("E1")
    frame.locator("#studio-connection-color").fill("#010203")
    assert edge_ink("E1")==("#010203","manual")
    frame.locator("#studio-layout-save").click();confirm(status)
    color_head=page.locator("#head").input_value()
    color_root=read_root(save("color-only.html"),color_head)
    assert color_root["root"]["projects"]["P1"]=={**dest_root["projects"]["P1"],"layout":{"positions":{},"routes":{},"colors":{"E1":"#010203"}}}
    assert color_root["root"]["projects"]["Imported/2~x"]==expected_uncolored
    assert color_root["count"]==4 and geometry()==original
    assert not errors,errors
    print("S6C4A-BROWSER-04 selected color, auto reset preserves geometry, color-only commit and project isolation PASS")
    print("S6-C4a browser persistence and color 4/4 PASS")
    browser.close()

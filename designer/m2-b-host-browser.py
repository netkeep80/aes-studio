"""M2-B: original GUI actions with trusted native compensation; no entry-side history API."""
import copy,json,os,re,shutil,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(viewport={"width":1800,"height":1200},offline=True,accept_downloads=True)
    page=ctx.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    frame=page.frame_locator("#entry-area iframe");dialog=frame.locator("#dialog")
    page.goto(source.as_uri())
    def launch():
        expect(page.locator("#launch-entry")).to_be_visible(timeout=20000)
        page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
        page.locator("#launch-entry").click()
        page.locator("#entry-area iframe").evaluate("(e)=>{e.style.cssText='width:1600px;height:900px;max-width:none;border:0'}")
        expect(frame.locator(".projectcard")).to_be_visible(timeout=20000)
    def head():return page.locator("#head").input_value()
    def snap(name):
        out=Path(tmp)/(name+".html")
        with page.expect_download() as downloaded:page.locator("#save").click()
        downloaded.value.save_as(out)
        raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',out.read_text("utf8"))[1]
        return json.loads(page.evaluate("""async ({raw,head})=>{const db=HTML_DBMS,s=db.parseStore(raw);
          if((await db.openDatabase(s,head)).status!=='complete')throw Error('proof');
          return JSON.stringify({root:db.readState(s,head),store:db.snapshot(s)})}""",{"raw":raw,"head":head()}))
    def act(name,id=None,scope=None):
        sel='[data-act="'+name+'"]'
        if id is not None:sel+='[data-id="'+id+'"]'
        return (scope or frame).locator(sel)
    def nav(name):frame.locator('[data-act="nav"][data-page="'+name+'"]').click()
    def submit(name):dialog.get_by_role("button",name=name,exact=True).click()
    def retain(before,after):
        a,b=before["store"]["records"],after["store"]["records"]
        assert len(b)==len(a)+1 and all(b[k]==v for k,v in a.items())
    key="P/2~x"
    def commit(before,name,button=None,cancel=True,isolated=True):
        if button:submit(button)
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        assert head()==before["store"]["head"],name
        expect(dialog).to_have_attribute("inert","")
        if cancel:
            page.locator("#tx-cancel").click()
            expect(page.locator("#tx-preview")).to_have_count(0)
            if button:
                expect(dialog.locator(".formerror")).to_contain_text("Отменено")
            else:
                expect(frame.locator("#toast")).to_contain_text("Отменено")
            assert snap(name+"-cancel")==before,name
            if button:submit(button)
            else:raise AssertionError("non-form cancellation requires explicit gesture retry")
            expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        page.locator("#tx-confirm").click()
        expect(page.locator("#tx-preview")).to_have_count(0)
        if button:expect(dialog).not_to_be_visible()
        expect(frame.locator("#dialog")).not_to_have_attribute("inert","")
        page.wait_for_function("(old)=>document.getElementById('head').value!==old",arg=before["store"]["head"])
        after=snap(name);retain(before,after)
        if isolated:
            expected=expected_edit(before,after,name)
            def differences(a,b,path=()):
                if a==b:return []
                if isinstance(a,dict) and isinstance(b,dict):
                    return [(path+(k,),a.get(k,"<absent>"),b.get(k,"<absent>")) for k in a.keys()^b.keys()]+[d for k in a.keys()&b.keys() for d in differences(a[k],b[k],path+(k,))]
                return [(path,a,b)]
            assert expected==after["root"],(name,differences(expected,after["root"]))
            # Negative control: an unintended edit in the active project must
            # fail even when the expected operation and peer project are intact.
            corrupt=copy.deepcopy(after["root"]);corrupt["projects"][key]["title"]+=" (unrequested)"
            assert expected!=corrupt,name
        print("M2-B native exact append:",name,"PASS",flush=True)
        return after
    def project(s):return s["root"]["projects"][key]
    def new_key(before,after,collection):
        delta=set(project(after)[collection])-set(project(before)[collection]);assert len(delta)==1
        return delta.pop()
    def drop_ranked(collection,item):
        rank=collection[item]["rank"];del collection[item]
        for record in collection.values():
            if record["rank"]>rank:record["rank"]-=1
    def points(value):
        assert isinstance(value,list) and 0<len(value)<=64
        for pt in value:
            assert set(pt)=={"x","y"} and all(isinstance(v,(int,float)) and abs(v)<=100000 for v in pt.values())
        return value
    def xy(value):
        assert isinstance(value,dict) and set(value)=={"x","y"}
        assert all(isinstance(v,(int,float)) and abs(v)<=100000 for v in value.values())
        return value
    def expected_edit(before,after,name):
        # Independent expected root: only generated keys and geometric
        # coordinates from the witnessed pointer gesture are taken from output.
        root=copy.deepcopy(before["root"]);p=root["projects"][key];actual=project(after)
        def new(collection,record):
            k=new_key(before,after,collection)
            p[collection][k]={**record,"rank":len(p[collection])}
        def wire():return p["links"][lid]["wires"][wid]
        def actual_wire():return actual["links"][lid]["wires"][wid]
        def style(view,k,prop,value):
            by_view=p.setdefault("diagramRoutes",{}).setdefault(view,{})
            record=by_view.setdefault(k,{})
            if value is None:del record[prop]
            else:record[prop]=value
            if not record:del by_view[k]
            if not by_view:del p["diagramRoutes"][view]
            if not p["diagramRoutes"]:del p["diagramRoutes"]
        if name=="area-add":new("areas",{"name":"M2B здание","type":"building","parent":""})
        elif name=="area-edit":p["areas"][aid]["name"]="M2B здание 2"
        elif name=="area-delete":drop_ranked(p["areas"],aid)
        elif name=="cable-add":new("cables",{"mark":"","material":"Cu","section":None,"length":None,"name":"M2B cable","cores":3})
        elif name=="cable-edit":p["cables"][cid]["length"]=12
        elif name=="circuit":p["cables"][cid]["design"]={"method":"B2","factor":0.8,"drop":3,"members":{}}
        elif name=="link-add":new("links",{"from":{"node":"q4","port":"out"},"to":{"node":"q3","port":"in"},"label":"M2B link","wires":{}})
        elif name=="link-edit":p["links"][lid]["label"]="M2B link 2"
        elif name=="wire-add":
            wires=p["links"][lid]["wires"];keys=set(actual["links"][lid]["wires"])-set(wires);assert len(keys)==1
            wires[keys.pop()]={"name":"M2B cable wire","role":"L","color":"brown","a":"out","b":"in","cable":cid,"core":1,"routes":{},"rank":0}
        elif name=="wire-edit":wire()["name"]="M2B cable wire 2"
        elif name=="wire-color":wire()["color"]=chosen
        elif name in ("wire-route","wire-direct-drag"):
            wire().setdefault("routes",{})["main"]=points(actual_wire()["routes"]["main"])
        elif name=="wire-reset":del wire()["routes"]["main"]
        elif name=="wire-delete":drop_ranked(p["links"][lid]["wires"],wid)
        elif name=="link-delete":drop_ranked(p["links"],lid)
        elif name=="cable-delete":drop_ranked(p["cables"],cid)
        elif name=="map-color":style("panels",bundle,"color",ink)
        elif name=="map-auto-color":style("panels",bundle,"color",None)
        elif name=="map-segment":style("panels",chosen_segment,"points",points(actual["diagramRoutes"]["panels"][chosen_segment]["points"]))
        elif name=="map-auto-route":style("panels",chosen_segment,"points",None)
        elif name=="plan-card":p["areas"]["house"]["xy"]=xy(actual["areas"]["house"]["xy"])
        elif name=="free-card":p["nodes"]["q1"]["freeXY"]=xy(actual["nodes"]["q1"]["freeXY"])
        elif name=="board-edit":p["boards"]["main"]["name"]="M2B щит"
        elif name=="board-delete":
            assert not p.get("diagramRoutes"),"fixture must have no remaining diagram routes"
            board=p["boards"]["main"];drop_ranked(p["boards"],"main")
            for node in p["nodes"].values():
                if node["place"] and node["place"]["board"]=="main":
                    node["place"]=None;node["area"]=board.get("area") or node.get("area") or ""
            for link in p["links"].values():
                for w in link["wires"].values():w.get("routes",{}).pop("main",None)
        elif name=="node-edit":p["nodes"]["q1"]["name"]="M2B аппарат"
        elif name=="node-delete":
            assert not p.get("diagramRoutes"),"fixture must have no remaining diagram routes"
            for stock in [*p["cables"].values(),*(w for link in p["links"].values() for w in link["wires"].values())]:
                if "q1" in stock.get("design",{}).get("members",{}):stock["design"]["members"]={}
            drop_ranked(p["nodes"],"q1")
            for lk,link in list(p["links"].items()):
                if any(link[end]["node"]=="q1" for end in ("from","to")):drop_ranked(p["links"],lk)
        else:raise AssertionError("Missing independent oracle: "+name)
        return root
    def remove(action,button):
        act(action,scope=dialog).click()
        return button
    launch();initial=snap("initial");current=initial
    # G152 D05: existing assigned W17 has stored stock attributes. An unchanged
    # form is not a request to normalize them or append history.
    nav("network");frame.locator('button[data-link="line17"]').click()
    act("editWire","w17",dialog).click()
    original_wire=initial["root"]["projects"][key]["links"]["line17"]["wires"]["w17"]
    assert original_wire["cable"]=="c16" and all(k in original_wire for k in ("mark","material","length","section"))
    submit("Сохранить провод")
    expect(dialog).not_to_be_visible(timeout=3000)
    assert snap("w17-noop")==initial
    print("G152 D05 unchanged assigned W17: zero native append PASS",flush=True)

    nav("overview");act("addArea").click()
    dialog.locator('[name="title"]').fill("M2B здание")
    after=commit(current,"area-add","Сохранить место");aid=new_key(current,after,"areas");current=after
    act("editArea",aid).click();dialog.locator('[name="title"]').fill("M2B здание 2")
    current=commit(current,"area-edit","Сохранить место");assert project(current)["areas"][aid]["name"]=="M2B здание 2"
    act("editArea",aid).click();submit("Сохранить место")
    expect(dialog).not_to_be_visible();assert snap("area-noop")==current
    print("M2-B unchanged form no native append PASS",flush=True)
    act("editArea",aid).click();current=commit(current,"area-delete",remove("removeArea","Удалить"));assert aid not in project(current)["areas"]
    # Cable CRUD, existing native calculation form (the executor is unchanged).
    nav("inventory");frame.locator('[data-act="stockMode"][data-key="wires"]').click()
    act("addCable").click()
    dialog.locator('[name="name"]').fill("M2B cable")
    after=commit(current,"cable-add","Сохранить кабель");cid=new_key(current,after,"cables");current=after
    act("editCable",cid).click();dialog.locator('[name="length"]').fill("12")
    current=commit(current,"cable-edit","Сохранить кабель");assert project(current)["cables"][cid]["length"]==12
    act("designCircuit",cid).click();dialog.locator('[name="method"]').select_option("B2")
    dialog.locator('[name="factor"]').fill("0.8")
    current=commit(current,"circuit","Сохранить условия");assert project(current)["cables"][cid]["design"]["factor"]==0.8
    # Native link and wire forms, assignment to the new cable.
    nav("network");frame.get_by_role("button",name="Связь",exact=True).click()
    dialog.locator('[name="from"]').select_option("q4:out")
    dialog.locator('[name="to"]').select_option("q3:in")
    dialog.locator('[name="label"]').fill("M2B link")
    after=commit(current,"link-add","Создать связь");lid=new_key(current,after,"links");current=after
    def edit_link():frame.locator('button[data-link="'+lid+'"]').click()
    edit_link();dialog.locator('[name="label"]').fill("M2B link 2")
    current=commit(current,"link-edit","Применить");assert project(current)["links"][lid]["label"]=="M2B link 2"
    edit_link();act("addWireTo",lid,dialog).click()
    dialog.locator('[name="wireName"]').fill("M2B cable wire")
    dialog.locator('[name="cable"]').select_option(cid)
    dialog.locator('[name="startTerminal"]').select_option("out")
    dialog.locator('[name="endTerminal"]').select_option("in")
    after=commit(current,"wire-add","Сохранить провод")
    wid=next(iter(project(after)["links"][lid]["wires"]));assert project(after)["links"][lid]["wires"][wid]["cable"]==cid;current=after
    edit_link();act("editWire",wid,dialog).click()
    dialog.locator('[name="wireName"]').fill("M2B cable wire 2")
    current=commit(current,"wire-edit","Сохранить провод");assert project(current)["links"][lid]["wires"][wid]["name"]=="M2B cable wire 2"
    # Direct color and native board-route reset on a physically attached wire.
    frame.locator('[data-board="main"]').click()
    frame.locator(".wirecatalog summary").click()
    act("wireOptions",wid).click()
    chip=dialog.locator('[data-act="wireColor"][aria-pressed="false"]').first
    chosen=chip.get_attribute("data-color");chip.click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click();expect(dialog.locator(".formerror")).to_contain_text("Отменено")
    assert snap("wire-color-cancel")==current
    dialog.locator('[data-act="wireColor"][data-color="'+chosen+'"]').click()
    current=commit(current,"wire-color",cancel=False)
    assert project(current)["links"][lid]["wires"][wid]["color"]==chosen
    act("startRoute",wid,dialog).click()
    frame.locator(".wiringsvg").click(position={"x":81,"y":40})
    act("saveRoute").click()
    current=commit(current,"wire-route",cancel=False)
    assert len(project(current)["links"][lid]["wires"][wid]["routes"]["main"])==1
    # Direct physical conductor segment drag: the other async pointerup
    # path must await native confirmation, not update the model early.
    path=frame.locator('.boarddrawing .drawedge[data-wire="'+wid+'"] .visiblewire')
    path.scroll_into_view_if_needed()
    def endpoints():
        return path.evaluate("""p=>[0,p.getTotalLength()].map(n=>{const v=p.getPointAtLength(n);return [v.x,v.y]})""")
    ends=endpoints()
    def drag_wire():
        point=path.evaluate("""p=>{const g=p.closest('.drawedge'),m=p.getScreenCTM(),len=p.getTotalLength();
          for(let f=.5,step=0;step<90;step++,f=.05+step*.01){
            const q=p.getPointAtLength(f*len).matrixTransform(m);
            if(document.elementFromPoint(q.x,q.y)?.closest('.drawedge')===g)return [q.x,q.y];
          }throw Error('No visible conductor drag target')}""")
        carrier=page.locator("#entry-area iframe").bounding_box()
        x,y=carrier["x"]+point[0],carrier["y"]+point[1]
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+26,y+21,steps=8);page.mouse.up()
    drag_wire();expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-cancel").click();expect(frame.locator("#toast")).to_contain_text("Отменено")
    assert snap("wire-drag-cancel")==current and endpoints()==ends
    old_route=project(current)["links"][lid]["wires"][wid]["routes"]["main"]
    drag_wire();current=commit(current,"wire-direct-drag",cancel=False)
    assert project(current)["links"][lid]["wires"][wid]["routes"]["main"]!=old_route and endpoints()==ends
    # Open the catalogue if it was collapsed by the render.
    options=act("wireOptions",wid)
    if not options.is_visible():frame.locator(".wirecatalog summary").click()
    options.click();act("resetRoute",wid,dialog).click()
    current=commit(current,"wire-reset",cancel=False)
    expect(dialog).not_to_be_visible()
    assert not project(current)["links"][lid]["wires"][wid].get("routes",{}).get("main")
    nav("network")
    edit_link();act("editWire",wid,dialog).click()
    current=commit(current,"wire-delete",remove("removeWire","Удалить"));assert not project(current)["links"][lid]["wires"]
    edit_link();current=commit(current,"link-delete",remove("deleteLink","Удалить"));assert lid not in project(current)["links"]
    nav("inventory");frame.locator('[data-act="stockMode"][data-key="wires"]').click()
    act("editCable",cid).click();current=commit(current,"cable-delete",remove("removeCable","Удалить"));assert cid not in project(current)["cables"]
    print("M2-B area, cable, circuit, link, wire native async forms PASS",flush=True)
    # Plan diagram route style: keyboard selection of the real SVG route,
    # native color input, retry after cancellation, and reset.
    nav("overview")
    edge=frame.locator(".mapsvg [data-bundle]").first
    bundle=edge.get_attribute("data-bundle")
    edge.press("Enter")
    color=frame.locator("#groupcolor")
    expect(color).to_be_visible()
    ink="#123456" if color.input_value()!="#123456" else "#654321"
    color.fill(ink)
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(frame.locator("#toast")).to_contain_text("Отменено")
    assert snap("map-color-cancel")==current
    frame.locator("#groupcolor").fill(ink)
    current=commit(current,"map-color",cancel=False)
    assert project(current)["diagramRoutes"]["panels"][bundle]["color"]==ink
    act("diagramAutoColor").click()
    current=commit(current,"map-auto-color",cancel=False)
    assert "color" not in project(current).get("diagramRoutes",{}).get("panels",{}).get(bundle,{})
    # Pick a visible long SVG segment and drag it perpendicular to its path.
    # A rejected geometric gesture must not write; try another visible segment.
    chosen_segment=None
    for i in range(frame.locator(".mapsvg .seghit").count()):
        seg=frame.locator(".mapsvg .seghit").nth(i)
        if not seg.evaluate("""e=>{const p=e.getPointAtLength(e.getTotalLength()/2).matrixTransform(e.getScreenCTM());return e.getTotalLength()>45&&document.elementFromPoint(p.x,p.y)===e}"""):
            continue
        box=seg.bounding_box()
        if not box:continue
        edge_key=seg.evaluate("e=>e.closest('[data-bundle]').dataset.bundle")
        x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
        dx,dy=(20,0) if box["height"]>box["width"] else (0,20)
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+dx,y+dy,steps=8);page.mouse.up()
        try:expect(page.locator("#tx-preview")).to_be_visible(timeout=900)
        except AssertionError:
            assert head()==current["store"]["head"]
            continue
        chosen_segment=edge_key;break
    assert chosen_segment is not None,"No valid visible route segment gesture"
    current=commit(current,"map-segment",cancel=False)
    assert project(current)["diagramRoutes"]["panels"][chosen_segment]["points"]
    act("diagramAuto").click()
    current=commit(current,"map-auto-route",cancel=False)
    assert "points" not in project(current).get("diagramRoutes",{}).get("panels",{}).get(chosen_segment,{})
    # Move a rendered card with actual pointer events; no direct model mutation.
    frame.locator('[data-act="mapMode"][data-key="buildings"]').click()
    card=frame.locator('.mapsvg [data-mapid="house"]')
    card.scroll_into_view_if_needed();box=card.bounding_box()
    x,y=box["x"]+30,box["y"]+25
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+37,y+40,steps=7);page.mouse.up()
    current=commit(current,"plan-card",cancel=False)
    assert "xy" in project(current)["areas"]["house"]
    print("M2-B diagram route color/reset and real plan card move PASS",flush=True)
    # The free-network position path writes freeXY, not the plan's xy.
    nav("network");frame.locator('[data-act="networkMode"][data-key="free"]').click()
    free_card=frame.locator('.orthoSvg g[data-node="q1"] rect').first
    free_card.scroll_into_view_if_needed();box=free_card.bounding_box()
    x,y=box["x"]+30,box["y"]+20
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+15,y+20,steps=8);page.mouse.up()
    current=commit(current,"free-card",cancel=False)
    assert "freeXY" in project(current)["nodes"]["q1"]
    print("M2-B free-network actual pointer position PASS",flush=True)
    # One physical project edit, then host cancellation, compensation and redo.
    frame.locator('[data-board="main"]').click()
    act("editBoard").click();dialog.locator('[name="name"]').fill("M2B щит")
    renamed=commit(current,"board-edit","Применить");assert project(renamed)["boards"]["main"]["name"]=="M2B щит"
    def move(direction,before,target,name,confirm=True):
        page.locator("#history-"+direction).click();expect(page.locator("#tx-preview")).to_be_visible(timeout=30000)
        assert head()==before["store"]["head"]
        expect(page.locator("#tx-history-warning")).to_contain_text("несохранённый ввод")
        page.locator("#tx-confirm" if confirm else "#tx-cancel").click()
        if not confirm:
            expect(page.locator("#status")).to_contain_text("Отменено")
            assert snap(name)==before
            return before
        expect(page.locator("#launch-entry")).to_be_visible(timeout=20000)
        after=snap(name);retain(before,after);assert after["root"]==target["root"],name
        return after
    # G152 D03: actual unsaved form input, not a synthetic model change.
    act("editBoard").click();dialog.locator('[name="name"]').fill("draft-2026")
    move("undo",renamed,current,"undo-cancel",False)
    expect(dialog.locator('[name="name"]')).to_have_value("draft-2026")
    expect(frame.locator(".projectcard")).to_be_visible()
    undone=move("undo",renamed,current,"undone")
    # Cold reopen builds the cursor solely from authenticated native history.
    page.goto((Path(tmp)/"undone.html").as_uri());launch()
    expect(frame.locator('[data-board="main"]')).to_contain_text(project(current)["boards"]["main"]["name"])
    redone=move("redo",undone,renamed,"redone");launch()
    expect(frame.locator('[data-board="main"]')).to_contain_text("M2B щит")
    # Physical node and board deletion via original GUI, preserving the other project.
    frame.locator('[data-board="main"]').click()
    act("editBoard").click();current=commit(redone,"board-delete",remove("deleteBoard","Удалить щит"))
    assert "main" not in project(current)["boards"] and project(current)["nodes"]["q1"]["place"] is None
    nav("inventory");frame.locator('[data-act="stockMode"][data-key="devices"]').click()
    frame.locator('button[data-node="q1"]').click()
    dialog.locator('[name="name"]').fill("M2B аппарат")
    current=commit(current,"node-edit","Применить")
    assert project(current)["nodes"]["q1"]["name"]=="M2B аппарат"
    frame.locator('button[data-node="q1"]').click();submit("Применить")
    expect(dialog).not_to_be_visible(timeout=3000)
    assert snap("node-noop")==current
    print("G152 exact no-op apparatus edit, optional fields remain absent PASS",flush=True)

    frame.locator('button[data-node="q1"]').click()
    current=commit(current,"node-delete",remove("deleteNode","Удалить"))
    assert "q1" not in project(current)["nodes"]
    # Multiproject compensation also covers removal of the final project.
    # The host must restore the exact KVM keys and original project value.
    def select_project(project_key):
        frame.locator(".brand").click()
        dialog.locator('[name="project"]').select_option(project_key)
        submit("Открыть проект");expect(dialog).not_to_be_visible()
    def delete_project(before,name,project_key):
        select_project(project_key)
        frame.locator(".topfile[data-act=files]").click()
        frame.get_by_role("button",name="Удалить проект",exact=True).click()
        after=commit(before,name,"Удалить",isolated=False)
        exp=copy.deepcopy(before["root"]);del exp["projects"][project_key]
        assert after["root"]==exp,name
        return after
    remaining=delete_project(current,"delete-peer","__proto__")
    empty=delete_project(remaining,"delete-final",key)
    expect(frame.get_by_role("heading",name="Нет проектов",exact=True)).to_be_visible()
    restored=move("undo",empty,remaining,"restore-final");launch()
    expect(frame.locator(".projectcard")).to_have_text(project(remaining)["title"])
    reempty=move("redo",restored,empty,"redo-empty")
    # Equivalent cold reopen of an empty native collection after Redo.
    page.goto((Path(tmp)/"redo-empty.html").as_uri())
    expect(page.locator("#launch-entry")).to_be_visible()
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    expect(frame.get_by_role("heading",name="Нет проектов",exact=True)).to_be_visible(timeout=20000)
    assert snap("redo-empty-reopened")==reempty
    print("M2-B last project compensation / redo empty / cold reopen PASS",flush=True)
    assert not errors,errors
    print("M2-B board edit/delete, node delete and host compensation/reopen PASS",flush=True)
    ctx.close();browser.close()

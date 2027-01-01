"""M2-A: native asynchronous edits and project operations, real host confirmation."""
import copy, json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(viewport={"width":1800,"height":1200},offline=True,accept_downloads=True)
    page=ctx.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(source.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    page.locator("#entry-area iframe").evaluate("(e)=>{e.style.cssText='width:1600px;height:900px;max-width:none;border:0'}")
    frame=page.frame_locator("#entry-area iframe")
    expect(frame.locator(".boarddrawing")).to_be_visible(timeout=20000)
    dialog=frame.locator("#dialog")
    def button(name):return frame.get_by_role("button",name=name,exact=True)
    def head():return page.locator("#head").input_value()
    def snapshot(name):
        out=Path(tmp)/name
        with page.expect_download() as downloaded:page.locator("#save").click()
        downloaded.value.save_as(out)
        raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',out.read_text(encoding="utf-8")).group(1)
        # Playwright's object serializer can omit special dictionary keys.
        # Return JSON text and parse in Python; assert exact KVM keys.
        return json.loads(page.evaluate("""async ({raw,head})=>{const db=HTML_DBMS,s=db.parseStore(raw);
          if((await db.openDatabase(s,head)).status!=='complete')throw Error('proof');
          return JSON.stringify({root:db.readState(s,head),count:db.storeInfo(s).count,store:db.snapshot(s)})}""",{"raw":raw,"head":head()}))
    initial=head();before=snapshot("before.html")
    assert set(before["root"]["projects"])=={"P/2~x","__proto__"}
    button("Добавить щит").click()
    dialog.locator('input[name="name"]').fill("M2 щит")
    dialog.get_by_role("button",name="Добавить щит",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    assert head()==initial
    expect(dialog).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(dialog.locator(".formerror")).to_contain_text("Отменено")
    expect(dialog.locator('input[name="name"]')).to_have_value("M2 щит")
    assert snapshot("cancelled.html")==before
    dialog.get_by_role("button",name="Добавить щит",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(dialog).not_to_be_visible()
    expect(frame.get_by_role("heading",name="M2 щит",exact=True)).to_be_visible()
    added=snapshot("added.html");assert added["count"]==before["count"]+1
    key="P/2~x"
    old=before["root"]["projects"][key];new=added["root"]["projects"][key]
    newkeys=set(new["boards"])-set(old["boards"]);assert len(newkeys)==1
    bid=newkeys.pop();assert new["boards"][bid]["name"]=="M2 щит"
    expected=copy.deepcopy(before["root"]);expected["projects"][key]["boards"][bid]={"tag":"ЩР-"+str(len(old["boards"])+1).zfill(2),"name":"M2 щит","location":"","rows":2,"slots":12,"area":"","rank":len(old["boards"])}
    assert expected==added["root"],"other root members changed"
    def commit(before, name, submit=None):
        if submit is not None:dialog.get_by_role("button",name=submit,exact=True).click()
        expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
        assert head()==before["store"]["head"],name
        page.locator("#tx-confirm").click()
        expect(dialog).not_to_have_attribute("inert","")
        if submit is not None:expect(dialog).not_to_be_visible()
        after=snapshot(name+".html")
        assert after["count"]==before["count"]+1,name
        assert all(after["store"]["records"][k]==v for k,v in before["store"]["records"].items()),name
        return after
    def select_project(project):
        h=head()
        frame.locator(".brand").click()
        dialog.locator('select[name="project"]').select_option(project)
        dialog.get_by_role("button",name="Открыть проект",exact=True).click()
        expect(dialog).not_to_be_visible()
        assert head()==h
    # Original physical-pin gesture on the independent project; no synthetic object mutation.
    peer="__proto__"
    select_project(peer)
    expect(frame.locator(".projectcard")).to_have_text("Независимый проект")
    frame.locator('[data-board="main"]').click()
    start=frame.locator('.wiringsvg [data-pin="/nodes/q4/terminals/out"] .terminalentry')
    end=frame.locator('.wiringsvg [data-pin="/nodes/q3/terminals/in"] .terminalentry')
    start.scroll_into_view_if_needed();end.scroll_into_view_if_needed()
    a,b=start.bounding_box(),end.bounding_box()
    page.mouse.move(a["x"]+a["width"]/2,a["y"]+a["height"]/2);page.mouse.down()
    page.mouse.move(b["x"]+b["width"]/2,b["y"]+b["height"]/2,steps=12);page.mouse.up()
    expect(dialog.get_by_role("heading",name="Проложить провод")).to_be_visible()
    dialog.locator('input[name="wireName"]').fill("M2 физический провод")
    dialog.locator('select[name="color"]').select_option("grey")
    wired=commit(added,"wire","Сохранить провод")
    lid,wid,wire=next((lk,wk,w) for lk,l in wired["root"]["projects"][peer]["links"].items()
                      for wk,w in l["wires"].items() if w["name"]=="M2 физический провод")
    assert wire["a"]=="out" and wire["b"]=="in" and wire["color"]=="grey"
    expected=copy.deepcopy(added["root"]);links=expected["projects"][peer]["links"]
    if lid not in links:
        links[lid]={"from":{"node":"q4","port":"out"},"to":{"node":"q3","port":"in"},"label":"","wires":{},"rank":len(links)}
    assert links[lid]["from"]=={"node":"q4","port":"out"} and links[lid]["to"]=={"node":"q3","port":"in"}
    wires=links[lid]["wires"];assert wid not in wires
    wires[wid]={"name":"M2 физический провод","role":"L","color":"grey","a":"out","b":"in","cable":"","core":None,
                 "routes":{},"mark":"","material":"Cu","section":None,"length":None,"rank":len(wires)}
    assert expected==wired["root"],"wire operation changed unrelated data"

    frame.locator(".wirecatalog summary").click()
    frame.locator('[data-act="wireOptions"][data-id="'+wid+'"]').click()
    button("Ручная прокладка").click()
    frame.locator(".wiringsvg").click(position={"x":81,"y":40})
    button("Сохранить трассу").click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(button("Сохранить трассу")).to_be_visible()
    expect(frame.locator("#toast")).to_contain_text("Отменено")
    assert snapshot("route-cancel.html")==wired
    # G152 D01: do not silently discard the route when choosing a peer.
    points=frame.locator(".wiringsvg [data-bend]").evaluate_all("(els)=>els.map(e=>[e.getAttribute('cx'),e.getAttribute('cy')])")
    assert len(points)==1
    frame.locator(".brand").click()
    dialog.locator('[name="project"]').select_option(key)
    dialog.get_by_role("button",name="Открыть проект",exact=True).click()
    expect(dialog.locator(".formerror")).to_contain_text("Сохраните или отмените трассу")
    assert snapshot("route-switch-refused.html")==wired
    dialog.get_by_role("button",name="Отмена",exact=True).click()
    expect(button("Сохранить трассу")).to_be_visible()
    assert frame.locator(".wiringsvg [data-bend]").evaluate_all("(els)=>els.map(e=>[e.getAttribute('cx'),e.getAttribute('cy')])")==points

    button("Сохранить трассу").click()
    routed=commit(wired,"route")
    expected=copy.deepcopy(wired["root"]);expected["projects"][peer]["links"][lid]["wires"][wid]["routes"]["main"]=[{"x":int(float(x)),"y":int(float(y))} for x,y in points]
    assert expected==routed["root"],"route operation changed unrelated data"
    assert len(routed["root"]["projects"][peer]["links"][lid]["wires"][wid]["routes"]["main"])==1
    expect(button("Сохранить трассу")).not_to_be_visible()
    select_project(key)
    frame.locator('[data-board="'+bid+'"]').click()
    button("Устройство").click()
    dialog.locator('input[name="name"]').fill("M2 аппарат")
    expected_node={"kind":dialog.locator('[name="kind"]').input_value(),"tag":dialog.locator('[name="tag"]').input_value(),
                   "name":"M2 аппарат","rating":"","note":"","width":int(dialog.locator('[name="width"]').input_value()),
                   "place":{"board":bid,"row":int(dialog.locator('[name="row"]').input_value()),"slot":int(dialog.locator('[name="slot"]').input_value())},
                   "location":"","area":"","power":None,"terminals":{}}
    placed=commit(routed,"node","Добавить")
    nid,node=next((k,n) for k,n in placed["root"]["projects"][key]["nodes"].items() if n["name"]=="M2 аппарат")
    assert node["place"]["board"]==bid
    expected=copy.deepcopy(routed["root"]);nodes=expected["projects"][key]["nodes"]
    assert nid not in nodes;nodes[nid]={**expected_node,"rank":len(nodes)}
    assert expected==placed["root"],"node operation changed unrelated data"

    added=placed
    print("M2-A physical terminals, route cancel/retry and apparatus creation across projects PASS",flush=True)
    # Create and copy via native host, with distinct KVM keys.
    def menu(name):
        frame.locator(".topfile[data-act=files]").click()
        button(name).click()
    menu("Новый проект")
    dialog.locator('input[name="title"]').fill("M2 пустой проект")
    dialog.get_by_role("button",name="Создать",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(dialog).not_to_be_visible()
    expect(frame.locator(".projectcard")).to_have_text("M2 пустой проект")
    created=snapshot("created.html");assert created["count"]==added["count"]+1
    created_keys=set(created["root"]["projects"])-set(added["root"]["projects"]);assert len(created_keys)==1
    created_key=created_keys.pop()
    assert created["root"]["projects"][created_key]["format"]=="AES/5"
    expected=copy.deepcopy(added["root"])
    expected["projects"][created_key]={"format":"AES/5","title":"M2 пустой проект","boards":{},"nodes":{},"links":{},"areas":{},"cables":{}}
    assert expected==created["root"]

    menu("Копировать проект")
    dialog.locator('input[name="title"]').fill("M2 копия")
    dialog.get_by_role("button",name="Копировать",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(frame.locator(".projectcard")).to_have_text("M2 копия")
    copied=snapshot("copied.html");assert copied["count"]==created["count"]+1
    copied_keys=set(copied["root"]["projects"])-set(created["root"]["projects"]);assert len(copied_keys)==1
    copy_key=copied_keys.pop()
    assert copied["root"]["projects"][copy_key]=={**created["root"]["projects"][created_key],"title":"M2 копия"}
    expected=copy.deepcopy(created["root"]);expected["projects"][copy_key]={**created["root"]["projects"][created_key],"title":"M2 копия"}
    assert expected==copied["root"]

    menu("Удалить проект")
    dialog.get_by_role("button",name="Удалить",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(dialog.locator(".formerror")).to_contain_text("Отменено")
    assert snapshot("delete-cancel.html")==copied
    dialog.get_by_role("button",name="Удалить",exact=True).click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-confirm").click()
    expect(dialog).not_to_be_visible()
    deleted=snapshot("deleted.html");assert deleted["count"]==copied["count"]+1
    expected=copy.deepcopy(copied["root"]);del expected["projects"][copy_key]
    assert expected==deleted["root"]
    # Remove all remaining projects, including the last: no placeholder model.
    current=deleted
    for i in range(len(current["root"]["projects"])):
        active=sorted(current["root"]["projects"])[0]
        select_project(active)
        menu("Удалить проект")
        if len(current["root"]["projects"])==1:
            dialog.get_by_role("button",name="Удалить",exact=True).click()
            expect(page.locator("#tx-preview")).to_be_visible()
            page.locator("#tx-cancel").click()
            expect(dialog.locator(".formerror")).to_contain_text("Отменено")
            assert snapshot("last-cancel.html")==current
        after=commit(current,"remove-"+str(i),"Удалить")
        expected=copy.deepcopy(current["root"]);del expected["projects"][active]
        assert expected==after["root"]
        current=after
    assert current["root"]["projects"]=={}
    expect(frame.get_by_role("heading",name="Нет проектов",exact=True)).to_be_visible()
    expect(frame.locator('[data-act="tools"]')).to_be_disabled()
    expect(frame.locator(".projectcard")).to_have_count(0)
    # Native save and cold reopen at empty collection.
    snapshot("empty.html")
    page.goto((Path(tmp)/"empty.html").as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    page.locator("#entry-area iframe").evaluate("(e)=>{e.style.cssText='width:1600px;height:900px;max-width:none;border:0'}")
    expect(frame.get_by_role("heading",name="Нет проектов",exact=True)).to_be_visible(timeout=20000)
    assert snapshot("empty-reopened.html")==current
    frame.locator(".brand").click()
    expect(dialog.locator(".dialogbody .empty")).to_contain_text("Нет проектов.")
    expect(dialog.locator('select[name="project"]')).to_have_count(0)
    expect(dialog.get_by_role("button",name="Новый проект",exact=True)).to_be_visible()
    dialog.get_by_role("button",name="Новый проект",exact=True).click()
    dialog.locator('input[name="title"]').fill("Первый после пустого")
    recreated=commit(current,"recreated","Создать")
    expect(frame.locator(".projectcard")).to_have_text("Первый после пустого")
    assert len(recreated["root"]["projects"])==1
    first=next(iter(recreated["root"]["projects"].values()))
    assert first=={"format":"AES/5","title":"Первый после пустого","boards":{},"nodes":{},"links":{},"areas":{},"cables":{}}
    expected=copy.deepcopy(current["root"]);expected["projects"]=recreated["root"]["projects"]
    assert expected==recreated["root"]
    print("M2-A deletion of last project, cancellation, cold empty reopen, and create-first PASS")
    # Reopen the independently saved placed fixture after empty-state verification.
    # This ensures earlier CRUD evidence is not hidden by a gesture failure.
    page.goto((Path(tmp)/"node.html").as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    page.locator("#entry-area iframe").evaluate("(e)=>{e.style.cssText='width:1600px;height:900px;max-width:none;border:0'}")
    expect(frame.locator(".projectcard")).to_be_visible(timeout=20000)
    frame.locator('[data-board="'+bid+'"]').click()
    assert snapshot("placement-reopen.html")==placed
    # Actual pointer drag: same rendered device and destination cell,
    # no synthetic events or runtime write.
    button("Перестановка аппаратов").click()
    device=frame.locator('.device[data-node="'+nid+'"]')
    target=frame.locator('[data-slot="5"][data-row="1"]')
    assert node["place"]["slot"]!=5
    device.scroll_into_view_if_needed();target.scroll_into_view_if_needed()
    a,b=device.bounding_box(),target.bounding_box()
    page.mouse.move(a["x"]+a["width"]/2,a["y"]+a["height"]/2);page.mouse.down()
    page.mouse.move(b["x"]+b["width"]/2,b["y"]+b["height"]/2,steps=12);page.mouse.up()
    moved=commit(placed,"move")
    expected=copy.deepcopy(placed["root"]);expected["projects"][key]["nodes"][nid]["place"]={"board":bid,"row":1,"slot":5}
    assert expected==moved["root"],"placement changed unrelated data"
    assert moved["root"]["projects"][key]["nodes"][nid]["place"]=={"board":bid,"row":1,"slot":5}
    print("M2-A real pointer placement in opaque host PASS",flush=True)
    assert not errors,errors
    print("M2-A native GUI PASS: cancelled board form retained, confirmed board, create/copy/delete project, cancel deletion, exact isolated native history")
    # Same release in the explicitly granted session, desktop and small viewport.
    page.goto(source.as_uri())
    page.set_viewport_size({"width":1920,"height":955})
    expect(page.locator("#launch-session")).to_contain_text("/projects")
    page.evaluate("""() => {
      window.panels=0;
      new MutationObserver(list=>{for(const r of list)for(const e of r.addedNodes)
        if(e.id==='tx-preview')window.panels++}).observe(document.body,{subtree:true,childList:true});
    }""")
    prompts=[]
    allow=[False]
    def decision(d):
        prompts.append(d.message)
        if allow[0] and d.message.startswith("Удалить запись "):d.accept()
        else:d.dismiss()
    page.on("dialog",decision)
    page.locator("#launch-session").click()
    expect(frame.locator(".projectcard")).to_be_visible()
    original=page.frames[1]
    def idle():
        expect(frame.locator("#app")).not_to_have_attribute("inert","")
        expect(dialog).not_to_be_visible()
        assert page.frames[1]==original and page.evaluate("panels")==0
    def appended(previous,want,label):
        page.wait_for_function("h=>document.getElementById('head').value!==h",arg=previous["store"]["head"])
        idle()
        now=snapshot(label+".html")
        assert now["root"]==want,label
        assert now["count"]==previous["count"]+1
        assert all(now["store"]["records"][k]==v for k,v in previous["store"]["records"].items())
        return now
    base=snapshot("grant.html")
    button("Перестановка аппаратов").click()
    device=frame.locator('.device[data-node="q1"]')
    target=frame.locator('[data-slot="10"][data-row="1"]')
    device.scroll_into_view_if_needed();target.scroll_into_view_if_needed()
    a,b=device.bounding_box(),target.bounding_box()
    page.mouse.move(a["x"]+a["width"]/2,a["y"]+a["height"]/2);page.mouse.down()
    page.mouse.move(b["x"]+b["width"]/2,b["y"]+b["height"]/2,steps=12);page.mouse.up()
    wanted=copy.deepcopy(base["root"])
    wanted["projects"]["P/2~x"]["nodes"]["q1"]["place"]["slot"]=10
    current=appended(base,wanted,"granted-move")
    print("Session QF1 pointer move: zero previews, exact isolated slot PASS",flush=True)
    frame.locator('[data-act="editBoard"]').click()
    draft=dialog.locator('[name="name"]');draft.fill("Не терять ввод")
    page.locator("#history-undo").click()
    expect(page.locator("#status")).to_contain_text("Сначала завершите")
    expect(draft).to_have_value("Не терять ввод")
    assert snapshot("draft-safe.html")==current
    dialog.locator('[data-act="close"]').first.click()
    page.locator("#history-undo").click()
    current=appended(current,base["root"],"granted-undo")
    page.locator("#history-redo").click()
    current=appended(current,wanted,"granted-redo")
    print("Session dirty form preserved, Undo/Redo in same iframe PASS",flush=True)
    page.set_viewport_size({"width":1280,"height":720})
    newkey="import/~key"
    imported=copy.deepcopy(wanted["projects"]["__proto__"])
    imported["title"]="Независимый импорт"
    menu("Импортировать JSON")
    dialog.locator('input[name="file"]').set_input_files({"name":"import.json","mimeType":"application/json","buffer":json.dumps({"projects":{newkey:imported}}).encode()})
    button("Импортировать").click()
    with_import=copy.deepcopy(wanted);with_import["projects"][newkey]=imported
    current=appended(current,with_import,"granted-import")
    expect(frame.locator(".projectcard")).to_have_text(imported["title"])
    assert not prompts
    print("Session JSON import: zero prompts and zero preview mounts PASS",flush=True)
    menu("Удалить проект")
    expect(dialog.locator(".formerror")).to_contain_text("Отменено")
    assert len(prompts)==1 and newkey in prompts[0] and snapshot("kept.html")==current
    allow[0]=True
    dialog.locator('[data-act="removeProject"]').click()
    current=appended(current,wanted,"granted-delete")
    assert len(prompts)==2 and prompts[1]==prompts[0]
    page.goto((Path(tmp)/"granted-delete.html").as_uri())
    expect(page.locator("#launch-session")).to_be_visible()
    assert not page.locator("iframe").count() and not errors,errors
    print("Session one short delete confirmation, cancel, append and cold revocation PASS",flush=True)
    browser.close()

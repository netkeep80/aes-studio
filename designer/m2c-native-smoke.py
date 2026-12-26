"""Native product regression of the original cross-panel smoke and real host viewport."""
import copy,json,os,re,shutil,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
source=Path(sys.argv[1]).resolve()

with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium"))
    ctx=browser.new_context(offline=True,accept_downloads=True,viewport={"width":1800,"height":1200})
    p=ctx.new_page();errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
    frame=p.frame_locator("#entry-area iframe");dialog=frame.locator("#dialog")
    def launch(path):
        p.goto(path.as_uri());expect(p.locator("#launch-entry")).to_be_visible(timeout=20000)
        p.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
        p.locator("#launch-entry").click()
        expect(frame.locator(".boarddrawing")).to_be_visible(timeout=20000)
    def snap(name):
        out=Path(tmp)/(name+".html")
        with p.expect_download() as e:p.locator("#save").click()
        e.value.save_as(out);raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',out.read_text())[1]
        data=json.loads(p.evaluate("""async raw=>{
          const db=HTML_DBMS,s=db.parseStore(raw),h=db.storeInfo(s).head;
          if((await db.openDatabase(s,h)).status!=='complete')throw Error('proof');
          return JSON.stringify({root:db.readState(s,h),store:db.snapshot(s)});
        }""",raw))
        return out,data
    def click(name):frame.get_by_role("button",name=name,exact=True).click()
    def submit(name):dialog.get_by_role("button",name=name,exact=True).click()
    def commit(before,name,button):
        submit(button);expect(p.locator("#tx-preview")).to_be_visible()
        assert p.locator("#head").input_value()==before["store"]["head"]
        p.locator("#tx-confirm").click();expect(dialog).not_to_be_visible()
        result=snap(name)[1];old=before["store"]["records"];new=result["store"]["records"]
        assert len(new)==len(old)+1 and all(new[k]==v for k,v in old.items())
        return result
    key="P/2~x"
    def project(s):return s["root"]["projects"][key]
    def exact_new(before,after,collection,expected_fields):
        new=set(project(after)[collection])-set(project(before)[collection]);assert len(new)==1
        k=new.pop();record=project(after)[collection][k]
        assert record==expected_fields,(record,expected_fields)
        expected=copy.deepcopy(before["root"]);expected["projects"][key][collection][k]=expected_fields
        assert expected==after["root"]
        return k,record
    launch(source);_,initial=snap("initial")
    expect(frame.get_by_role("heading",name="Главный щит",exact=True)).to_be_visible()
    click("Добавить щит");dialog.get_by_label("Название",exact=True).fill("Тестовый щит")
    s=commit(initial,"board","Добавить щит")
    bid,_=exact_new(initial,s,"boards",{"name":"Тестовый щит","tag":"ЩР-04","location":"","area":"","rows":2,"slots":12,"rank":len(project(initial)["boards"])})
    click("Перестановка аппаратов");click("Рейка 2, добавить в позицию 4")
    dialog.get_by_role("combobox",name="Тип",exact=True).select_option("custom")
    dialog.get_by_label("Название",exact=True).fill("Лабораторный модуль")
    dialog.get_by_label("Обозначение").fill("ZZ1")
    added=commit(s,"apparatus","Добавить")
    nid,_=exact_new(s,added,"nodes",{"kind":"custom","name":"Лабораторный модуль","tag":"ZZ1","rating":"","note":"","width":1,"place":{"board":bid,"row":2,"slot":4},"location":"","area":"","power":None,"terminals":{},"ports":{"in":{"label":"Вход","medium":"AC","dir":"in"},"out":{"label":"Выход","medium":"AC","dir":"out"}},"rank":len(project(s)["nodes"])})
    click("Соединить")
    dialog.get_by_role("combobox",name="Откуда",exact=True).select_option("q1:out")
    assert dialog.get_by_role("combobox",name="Куда",exact=True).locator("option:checked").inner_text().startswith("ZZ1")
    dialog.get_by_label("Кабель / метка").fill("Межщитовая линия")
    linked=commit(added,"link","Создать связь")
    lid,_=exact_new(added,linked,"links",{"from":{"node":"q1","port":"out"},"to":{"node":nid,"port":"in"},"label":"Межщитовая линия","wires":{},"rank":len(project(added)["links"])})
    click("Свойства");dialog.get_by_role("combobox",name="Размещение",exact=True).select_option("reserve")
    dialog.get_by_label("DIN-рейка").fill("1");dialog.get_by_label("Первое место").fill("1")
    submit("Применить");expect(dialog.get_by_role("alert")).to_contain_text("занято")
    assert snap("collision")[1]==linked
    dialog.get_by_label("Первое место").fill("8")
    moved=commit(linked,"move","Применить")
    expected=copy.deepcopy(linked["root"]);expected["projects"][key]["nodes"][nid]["place"]={"board":"reserve","row":1,"slot":8}
    assert expected==moved["root"]
    expect(frame.get_by_role("heading",name="Щит резерва",exact=True)).to_be_visible()
    click("Сеть связей");expect(frame.get_by_role("row").filter(has_text="Межщитовая линия")).to_contain_text("ZZ1")
    saved,_=snap("saved")
    launch(saved);click("Ведомость");expect(frame.get_by_role("row").filter(has_text="ZZ1")).to_contain_text("ЩР-02")
    assert snap("reopen")[1]==moved
    assert not errors,errors
    ctx.close()
    # Do not alter the actual host or iframe dimensions. Test mobile navigation.
    mobile=browser.new_context(offline=True,viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    p=mobile.new_page();frame=p.frame_locator("#entry-area iframe");launch(source)
    expect(frame.locator(".hamburger")).to_be_visible()
    frame.locator(".hamburger").click();expect(frame.get_by_role("button",name="Ведомость",exact=True)).to_be_visible()
    frame.get_by_role("button",name="Ведомость",exact=True).click()
    expect(frame.get_by_role("heading",name="Ведомость проекта",exact=True)).to_be_visible()
    assert frame.locator("html").evaluate("(e)=>e.scrollWidth<=e.clientWidth"),"entry overflow"
    mobile.close();browser.close()
    print("M2-C native smoke PASS: unmodified host, cross-panel link, collision, exact placement, full offline save/reopen, real mobile navigation")

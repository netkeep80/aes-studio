"""S6-B: exact /5 host, shared gate, raw project edit, real trusted transactions."""
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    context=browser.new_context(accept_downloads=True,offline=True)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.goto(source.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    initial=page.locator("#head").input_value()
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    frame=page.frame_locator("#entry-area iframe")
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P1")
    frame.locator("#studio-view").select_option("json")
    frame.get_by_text("Составная правка JSON",exact=True).click()
    raw=frame.locator("#studio-edit-text")
    apply=frame.locator("#studio-apply-json")
    status=frame.locator("#studio-status")
    original=raw.input_value()
    p=json.loads(original)
    # A bad reference in the same edit as a valid rename must stop before RPC.
    bad=json.loads(original)
    bad["name"]="Не сохранять"
    bad["cables"]["C0"]["assignments"]["p"]["ends"][0]=["Missing","x"]
    raw.fill(json.dumps(bad,ensure_ascii=False))
    apply.click()
    expect(status).to_contain_text(re.compile("REFERENCE|SCOPE"))
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert page.locator("#head").input_value()==initial
    assert raw.input_value()==json.dumps(bad,ensure_ascii=False)
    expect(frame.locator("#studio-name")).to_have_value(p["name"])
    select.select_option("P/2~x")
    expect(select).to_have_value("P1")
    frame.locator("#studio-discard").click()
    expect(raw).to_have_value(original)
    print("S6B-BROWSER-01 dangling reference and atomic refusal PASS")
    for value in ['{"name":"a","name":"b"}','{"name":"a","\\u006eame":"b"}']:
        raw.fill(value)
        apply.click()
        expect(status).to_contain_text(re.compile("duplicate",re.I))
        expect(page.locator("#tx-preview")).not_to_be_visible()
        assert page.locator("#head").input_value()==initial
        frame.locator("#studio-discard").click()
    print("S6B-BROWSER-02 strict JSON literal and Unicode duplicates PASS")
    # Negative cases are exercised on the SAME HTML that will be published.
    for field in ("nodes","cables","connections","conductors"):
        bad=json.loads(original)
        bad[field]=[dict(value,id=key) for key,value in bad[field].items()]
        raw.fill(json.dumps(bad,ensure_ascii=False));apply.click()
        expect(status).to_contain_text(re.compile("DICT|SHAPE|REFERENCE"))
        expect(page.locator("#tx-preview")).not_to_be_visible()
        assert page.locator("#head").input_value()==initial
        frame.locator("#studio-discard").click()
    bad=json.loads(original);first=next(iter(bad["nodes"]));bad["nodes"][first]["id"]=first
    raw.fill(json.dumps(bad,ensure_ascii=False));apply.click()
    expect(status).to_contain_text(re.compile("SHAPE|DICT"))
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert page.locator("#head").input_value()==initial
    frame.locator("#studio-discard").click()
    print("KVM-BROWSER-01 arrays with id and duplicate own id refused without transaction PASS")
    # Actual mode/limit FAIL in the synthetic model is not a structural error.
    good=json.loads(original)
    good["name"]="Составная правка"
    good["cables"]["C0"]["lengthM"]=3
    candidate=json.dumps(good,ensure_ascii=False)
    raw.fill(candidate)
    apply.click()
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    expect(raw).to_have_value(candidate)
    assert page.locator("#head").input_value()==initial
    apply.click()
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-confirm").click()
    expect(status).to_contain_text("Сохранено")
    current=page.locator("#head").input_value()
    assert current!=initial
    expect(frame.locator("#studio-name")).to_have_value(good["name"])
    print("S6B-BROWSER-03 cancel and one valid composite commit PASS")
    saved=Path(tmp)/"saved.html"
    with page.expect_download() as download:
        page.locator("#save").click()
    download.value.save_as(saved)
    store=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',saved.read_text(encoding="utf-8")).group(1)
    result=page.evaluate("""async ({raw,initial,current})=>{
      const db=HTML_DBMS,s=db.parseStore(raw),hist=db.adoptStore(db.snapshot(s));
      const a=await db.openDatabase(s,current),b=await db.openDatabase(hist,initial);
      return {statuses:[a.status,b.status],count:db.storeInfo(s).count,before:db.readState(hist,initial),after:db.readState(s,current)}
    }""",{"raw":store,"initial":initial,"current":current})
    assert result["statuses"]==["complete","complete"] and result["count"]==2
    assert result["before"]["projects"]["P1"]==p
    result["before"]["projects"]["P1"]=good
    assert result["before"]==result["after"]
    page.goto(saved.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    assert page.locator("#head").input_value()==current
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    frame=page.frame_locator("#entry-area iframe")
    frame.locator("#studio-project").select_option("P1",timeout=20000)
    expect(frame.locator("#studio-name")).to_have_value(good["name"])
    frame.locator("#studio-project").select_option("P/2~x")
    expect(frame.locator("#studio-name")).to_have_value("Контрольный проект")
    assert not errors,errors
    print("S6B-BROWSER-04 exact root, historical IDH and offline reopen PASS")
    # Build two independent, authenticated /5 carriers through the released
    # platform API. The subject gate is deliberately bypassed ONLY to prepare
    # the negative opening fixture and to install the test entry probe.
    def variant(name,operations):
        info=page.evaluate("""async ({raw,current,operations})=>{
          const db=HTML_DBMS,s=db.parseStore(raw);
          if((await db.openDatabase(s,current)).status!=='complete')throw Error('fixture base');
          const stage=await db.preparePatch(s,current,operations);
          const head=db.commit(s,stage.stage);db.publish(s,head);
          return {head,store:JSON.stringify(db.snapshot(s))}
        }""",{"raw":store,"current":current,"operations":operations})
        html=saved.read_text(encoding="utf-8")
        data=info["store"].replace("<","\\u003c")
        path=Path(tmp)/name
        path.write_text(re.sub(r'(<script id="db-store" type="application/json">)[\s\S]*?(</script>)',lambda m:m.group(1)+data+m.group(2),html,count=1),encoding="utf-8")
        return path,info["head"]
    invalid,invalid_head=variant("invalid.html",[{"op":"replace","path":"/projects/P~12~0x/cables/C0/assignments/p/ends/0","value":["Missing","x"]}])
    page.goto(invalid.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    assert page.locator("#head").input_value()==invalid_head
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    frame=page.frame_locator("#entry-area iframe")
    expect(frame.locator("#studio-status")).to_contain_text(re.compile(r'PROJECT "P/2~x": .*?(REFERENCE|SCOPE)'),timeout=20000)
    expect(frame.locator("#studio-project").locator("option")).to_have_count(0)
    expect(frame.locator("#studio-rename")).to_be_disabled()
    expect(frame.locator("#studio-apply-json")).to_be_disabled()
    assert page.locator("#head").input_value()==invalid_head
    print("S6B-BROWSER-05 reject authenticated carrier with invalid peer PASS")
    page.goto(saved.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    bad_library,bad_library_head=variant("invalid-library.html",[{"op":"remove","path":"/library/sources/SYN"}])
    page.goto(bad_library.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    frame=page.frame_locator("#entry-area iframe")
    expect(frame.locator("#studio-status")).to_contain_text("REFERENCE",timeout=20000)
    expect(frame.locator("#studio-project").locator("option")).to_have_count(0)
    expect(frame.locator("#studio-apply-json")).to_be_disabled()
    assert page.locator("#head").input_value()==bad_library_head
    print("KVM-B browser refuses unresolved shared catalogue without mutation PASS")
    # Same shared gate and real RPC: commit once, retain the previous view and
    # attempt a second write from it. The probe is NOT in the production entry.
    # Load saved good carrier to construct the independent fixture.
    page.goto(saved.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    assert page.locator("#head").input_value()==current
    probe="""
export async function gateProbe(db,mount){
 const status=document.createElement('p');status.id='probe-status';mount.append(status);
 const view=await readProjects(db),q={...view.projects['P/2~x'],name:'Новая ревизия'};
 await gate.replaceProject(db,view,'P/2~x',q);
 const after=await db.getHead();
 try{await gate.replaceText(db,view,'P1',JSON.stringify({...view.projects.P1,name:'Устаревшая правка'}));status.textContent='UNEXPECTED_WRITE'}
 catch(e){status.textContent=e.message+' '+after+' '+await db.getHead()}
}
"""
    probe_entry=dict(result["after"]["entry"])
    probe_entry["source"]+=probe
    probe_entry["export"]="gateProbe"
    probe_file,probe_head=variant("probe.html",[{"op":"replace","path":"/entry","value":probe_entry}])
    page.goto(probe_file.as_uri())
    page.wait_for_function("document.getElementById('head').value.length===64")
    assert page.locator("#head").input_value()==probe_head
    page.once("dialog",lambda d:d.accept() if d.message.startswith("Запустить JavaScript приложения") else d.dismiss())
    page.locator("#launch-entry").click()
    expect(page.locator("#tx-preview")).to_be_visible(timeout=20000)
    page.locator("#tx-confirm").click()
    new_head=page.locator("#head").input_value()
    assert new_head!=probe_head
    frame=page.frame_locator("#entry-area iframe")
    expect(frame.locator("#probe-status")).to_have_text("STALE_PROJECT_VIEW "+new_head+" "+new_head,timeout=20000)
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert page.locator("#head").input_value()==new_head
    assert not errors,errors
    print("S6B-BROWSER-06 real RPC stale view after one commit PASS")
    print("S6-B browser subject gate 6/6 PASS")
    browser.close()

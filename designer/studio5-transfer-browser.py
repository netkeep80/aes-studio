"""MPR-D: offline JSON text export, real file import, independent /5 carriers."""
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
source=Path(sys.argv[1]).resolve()
pattern=r'(<script id="db-store" type="application/json">)([\s\S]*?)(</script>)'
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    chrome=os.environ.get("AES_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    browser=pw.chromium.launch(executable_path=chrome)
    ctx=browser.new_context(accept_downloads=True,offline=True)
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
    genesis=open_file(source)
    frame=launch()
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(3,timeout=20000)
    select.select_option("P1")
    project=json.loads(frame.locator("#studio-document").text_content())
    project["cables"]["C0"]["lengthM"]=None
    frame.get_by_text("Составная правка JSON",exact=True).click()
    frame.locator("#studio-edit-text").fill(json.dumps(project,ensure_ascii=False))
    frame.locator("#studio-apply-json").click()
    status=frame.locator("#studio-status")
    confirm(status)
    current=page.locator("#head").input_value()
    assert current!=genesis
    before=read_root(save("before-export.html"),current)
    frame.locator("#studio-export").click()
    expect(status).to_contain_text("Подготовлен переносимый JSON")
    exported=frame.locator("#studio-export-text").input_value()
    assert json.loads(exported)=={"projects":{"P1":project}}
    assert page.locator("#head").input_value()==current
    after=read_root(save("after-export.html"),current)
    assert before==after and before["count"]==2
    portable=Path(tmp)/"project.json"
    # This is deliberately manual text-to-file in the test. The sandbox
    # cannot itself deliver a download with the pinned release.
    portable.write_text(exported,encoding="utf-8")
    print("MPRD-BROWSER-01 export exact project JSON text and unchanged store PASS")
    dest_project=json.loads(json.dumps(project))
    dest_project["name"]="Приёмник"
    dest_project["conductorTypes"]["Cu4"]["limits"]["L1"]["max"]=41
    dest_catalog=json.loads(json.dumps(project["moduleTypes"]["Pin"]))
    dest_catalog["sizeUm"]=[30000,20000,20000]
    root={"entry":before["root"]["entry"],"settings":{"display":"destination"},"library":{"moduleTypes":{"Pin":dest_catalog}},"projects":{"P1":dest_project}}
    dest,dest_head=carrier("destination.html",root)
    assert open_file(dest)==dest_head and dest_head!=current
    frame=launch()
    select=frame.locator("#studio-project")
    expect(select.locator("option")).to_have_count(1,timeout=20000)
    status=frame.locator("#studio-status")
    file=frame.locator("#studio-import-file")
    target=frame.locator("#studio-import-id")
    apply=frame.locator("#studio-import")
    def bad_file(name,bytes_,message):
        p=Path(tmp)/name;p.write_bytes(bytes_)
        file.set_input_files(p)
        expect(status).to_contain_text(re.compile(message,re.I))
        expect(apply).to_be_disabled()
        expect(page.locator("#tx-preview")).not_to_be_visible()
        assert page.locator("#head").input_value()==dest_head
    bad_file("utf8.json",b'\xc3\x28',"INVALID_UTF8")
    bad_file("duplicate.json",b'{"projects":{"P1":{},"\\u00501":{}}}',"duplicate")
    bad_file("extra.json",json.dumps({"projects":{"P1":project},"settings":{}}).encode(),"PROJECT_ENVELOPE")
    broken=json.loads(json.dumps(project));broken["moduleTypes"]={}
    bad_file("missing.json",json.dumps({"projects":{"P1":broken}}).encode(),"REFERENCE|SCOPE")
    print("MPRD-BROWSER-02 invalid UTF8, duplicate, extra root and missing dependency refusal PASS")
    file.set_input_files(portable)
    expect(frame.locator("#studio-import-info")).to_contain_text("Идентификатор занят")
    expect(target).to_have_value("P1")
    apply.click()
    expect(status).to_contain_text("PROJECT_ID_OCCUPIED")
    expect(page.locator("#tx-preview")).not_to_be_visible()
    assert page.locator("#head").input_value()==dest_head
    target.fill("Imported/2~x")
    apply.click()
    expect(page.locator("#tx-preview")).to_be_visible()
    page.locator("#tx-cancel").click()
    expect(status).to_contain_text("Отменено")
    assert page.locator("#head").input_value()==dest_head
    assert read_root(save("cancelled.html"),dest_head)["root"]==root
    apply.click()
    confirm(status)
    expect(select).to_have_value("Imported/2~x")
    imported=json.loads(frame.locator("#studio-document").text_content())
    assert imported==project
    new_head=page.locator("#head").input_value()
    saved=save("imported.html")
    exact=read_root(saved,new_head)
    expected={**root,"projects":{**root["projects"],"Imported/2~x":project}}
    assert exact["root"]==expected and exact["count"]==2
    assert read_root(saved,dest_head)["root"]==root
    print("MPRD-BROWSER-03 collision, cancel, single commit and full semantic equality PASS")
    assert open_file(saved)==new_head
    frame=launch()
    frame.locator("#studio-project").select_option("Imported/2~x",timeout=20000)
    frame.locator("#studio-export").click()
    expect(frame.locator("#studio-status")).to_contain_text("Подготовлен переносимый JSON")
    assert json.loads(frame.locator("#studio-export-text").input_value())=={"projects":{"Imported/2~x":project}}
    assert page.locator("#head").input_value()==new_head
    print("MPRD-BROWSER-04 independent offline reopen and roundtrip PASS")
    # Negative capability witness, using a synthetic file in a separate
    # temporary carrier. Do not change sandbox restrictions or install RPC.
    probe="""export async function main(db,mount){
      const b=document.createElement('button');b.id='probe-download';b.textContent='Проверка';
      b.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['{}'],{type:'application/json'}));a.download='probe.json';mount.append(a);a.click();a.remove()};mount.append(b)
    }"""
    probe_root={**root,"entry":{"type":"application/javascript","export":"main","source":probe}}
    probe_file,probe_head=carrier("download-probe.html",probe_root)
    assert open_file(probe_file)==probe_head
    frame=launch()
    assert page.locator("#entry-area iframe").get_attribute("sandbox")=="allow-scripts"
    downloads=[];messages=[]
    page.on("download",lambda d:downloads.append(d.suggested_filename))
    page.on("console",lambda m:messages.append(m.text))
    frame.locator("#probe-download").click()
    page.wait_for_timeout(500)
    assert not downloads
    print("MPRD-BROWSER-05 pinned sandbox denies direct download; sandbox=allow-scripts, no download event")
    assert not errors,errors
    print("MPR-D browser transfer 4/4 PASS; direct file export BLOCKED")
    browser.close()

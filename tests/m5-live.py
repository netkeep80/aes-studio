"""M5 final live HTTPS comparison of pinned old and published archive builds, no deploy."""
import hashlib
import json
import shutil
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

old_path, stage_path = map(Path, sys.argv[1:3])
old, stage = old_path.read_bytes(), stage_path.read_bytes()
assert hashlib.sha256(old).hexdigest() == "340e3076517b71c4fb62c1b89fd3211f40de4fb44863fcebbc726b60fe9bb81b"
assert hashlib.sha256(stage).hexdigest() == "99cb84e18e23d2b4c736e67fca9e55100c5d31a1f4f61aff421be05135036a99"
origin = "https://netkeep80.github.io"
old_url, new_url = origin+"/aes/", origin+"/aes-studio/"
other_url = "https://isolated.example/aes/"
def route(r):
    url=r.request.url.split("?")[0].split("#")[0]
    content = {old_url: old, new_url: stage, other_url: stage}.get(url)
    if content is None:
        r.abort()
    else:
        r.fulfill(status=200, content_type="text/html; charset=utf-8", body=content)
def ctx(browser):
    c=browser.new_context(viewport={"width":1440,"height":960},device_scale_factor=1,locale="ru-RU")
    c.route(other_url,route)
    return c
def open_page(c,url):
    p=c.new_page()
    response=p.goto(url)
    assert response and response.ok and p.url==url
    expected=old if url.startswith(old_url) else stage
    assert response.body()==expected, "browser received different HTML at "+url
    expect(p.get_by_role("button",name="Версия студии 2.2.0 · выбрать проект",exact=True)).to_be_visible()
    return p
def button(p,name):
    return p.get_by_role("button",name=name,exact=True)
def export(p,label,path):
    button(p,"Сохранить").click()
    with p.expect_download() as e:
        p.get_by_role("dialog").get_by_role("button",name=label,exact=True).click()
    e.value.save_as(path)
def load(p,path):
    p.locator("#importfile").set_input_files(path)
    p.get_by_role("dialog").get_by_role("button",name="Открыть",exact=True).click()
def snapshot(p):
    p.evaluate("document.fonts.ready")
    return p.evaluate("""() => ({model:JSON.stringify(model), body:document.body.innerText, svgs:[...document.querySelectorAll('svg')].map(e=>e.outerHTML), calculations:model.cables.map(c=>calculateCircuit(model,c,['AC'])), inventory:physicalRows(model)})"""),p.screenshot(animations="disabled")
with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
    d=Path(d)
    browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    c=ctx(browser)
    a,b=open_page(c,old_url),open_page(c,new_url)
    common=b.evaluate("JSON.stringify(makeDemo())")
    (d/"common.json").write_text(common,encoding="utf-8")
    errors=[]
    for p in (a,b):
        p.on("pageerror",lambda e: errors.append(str(e)))
        load(p,d/"common.json")
        assert p.evaluate("JSON.stringify(model)")==common
    assert a.evaluate("storageKey")!=b.evaluate("storageKey")
    # UI views on a single common synthetic input, exact semantic and pixel output.
    for view in ["Конструктор щита","Сеть связей","План объектов","Ведомость","Расчёты"]:
        for p in (a,b):
            button(p,view).click()
        sa,pa=snapshot(a);sb,pb=snapshot(b)
        assert sa==sb,view+" semantic divergence"
        assert pa==pb,view+" pixel divergence"
        print("PASS common view",view)
    for p in (a,b):
        button(p,"Конструктор щита").click()
        before=p.evaluate("JSON.stringify(model)")
        result=p.evaluate("""() => {try {change(m=>{m.links[0].to.node='missing'});return 'accepted'} catch(e){return e.message}}""")
        assert result!="accepted" and p.evaluate("JSON.stringify(model)")==before
        p.evaluate("change(m=>{m.title='M5 common edit'})")
        assert p.evaluate("model.title")=="M5 common edit"
        p.evaluate("undo()")
        assert p.evaluate("JSON.stringify(model)")==before
        p.evaluate("undo(true)")
        assert p.evaluate("model.title")=="M5 common edit"
    assert a.evaluate("JSON.stringify(model)")==b.evaluate("JSON.stringify(model)")
    for i,p in enumerate((a,b)):
        export(p,"JSON · только модель",d/f"common-{i}.json")
        export(p,"HTML · редактор и модель",d/f"common-{i}.html")
    assert (d/"common-0.json").read_bytes()==(d/"common-1.json").read_bytes()
    for i in range(2):
        offline=browser.new_context(offline=True)
        p=offline.new_page()
        p.goto((d/f"common-{i}.html").as_uri())
        expect(p.locator("#savestate")).to_have_text("Снимок HTML")
        export(p,"JSON · только модель",d/f"offline-{i}.json")
        assert (d/f"offline-{i}.json").read_bytes()==(d/f"common-{i}.json").read_bytes()
        button(p,"Версия студии 2.2.0 · выбрать проект").click()
        urls=p.locator(".launch[href]").evaluate_all("els=>els.map(e=>e.href)")
        assert urls and all(u.startswith((old_url,new_url)[i]) for u in urls)
        offline.close()
    print("PASS common rejection, edit, undo/redo, JSON exact, offline HTML and portable target URLs")
    # Same origin, different path. Explicitly seed only a disposable synthetic profile.
    old_keys=["aes-studio:AES2:work:/aes/","aes-studio:AES2:demo:wiring-1:/aes/","aes-studio:AES2:work:/aes/:recovery","aes-studio:v1:/aes/"]
    new_key="aes-studio:AES2:work:/aes-studio/"
    raw_valid="  "+common+"\n"
    old_values=[raw_valid,"", "{broken", "not-json\n"]
    a.evaluate("pairs=>pairs.forEach(([k,v])=>localStorage.setItem(k,v))",list(zip(old_keys,old_values)))
    a.reload()
    assert a.evaluate("JSON.stringify(model)")==common
    # Raw retrieval from original path, including malformed/empty bytes.
    for i,k in enumerate(old_keys):
        with a.expect_download() as e:
            a.evaluate("""k=>{const s=localStorage.getItem(k);if(s===null)throw Error('missing');const x=document.createElement('a');x.href=URL.createObjectURL(new Blob([s]));x.download='old-raw.txt';x.click()}""",k)
        e.value.save_as(d/f"raw-{i}")
        assert (d/f"raw-{i}").read_bytes()==old_values[i].encode()
    b.reload()
    b.evaluate("change(m=>{m.title='Stage-only edit'})")
    demo=open_page(c,new_url+"?project=demo")
    demo.evaluate("change(m=>{m.title='Stage demo only'})")
    b.reload()
    assert b.evaluate("model.title")=="Stage-only edit"
    assert b.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",old_keys)==old_values
    # Conflict between two stage tabs, with original keys protected.
    twin=open_page(c,new_url)
    b.evaluate("change(m=>{m.title='Winner'})")
    twin.evaluate("change(m=>{m.title='Stale'})")
    assert twin.evaluate("persistState")=="Конфликт вкладок"
    assert b.evaluate("JSON.parse(localStorage.getItem(storageKey)).title")=="Winner"
    # Inject a write failure, not a physical disk exhaustion claim.
    b.evaluate("() => {Storage.prototype.setItem=function(){throw new DOMException('quota','QuotaExceededError')};}")
    b.evaluate("change(m=>{m.title='Memory only'})")
    assert b.evaluate("persistState")=="Только в памяти"
    assert b.evaluate("JSON.parse(localStorage.getItem(storageKey)).title")=="Winner"
    b.reload()
    # Corrupted/empty new path drafts must not overwrite old raw data.
    for bad in ["","{invalid"]:
        b.evaluate("([k,v])=>localStorage.setItem(k,v)",[new_key,bad])
        b.reload()
        assert b.evaluate("previousDraft")==bad
        assert b.evaluate("k=>localStorage.getItem(k)",new_key)==bad
    other=open_page(c,other_url)
    assert other.evaluate("ks=>ks.every(k=>localStorage.getItem(k)===null)",old_keys)
    assert a.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",old_keys)==old_values
    a.reload()
    assert a.evaluate("JSON.stringify(model)")==common
    assert not errors,errors
    print("PASS raw old work/demo/recovery/v1 bytes, path isolation, demo isolation, conflict, injected quota, corrupt/empty, different origin and old rollback")
    browser.close()

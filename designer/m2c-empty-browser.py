import json,re,tempfile,os,shutil,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
source=Path(sys.argv[1]).resolve()
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path=os.environ.get('AES_CHROME') or shutil.which('google-chrome') or shutil.which('chromium'))
    ctx=browser.new_context(offline=True,accept_downloads=True,viewport={"width":1800,"height":1200})
    p=ctx.new_page()
    def launch(path):
        p.goto(path.as_uri());expect(p.locator('#launch-entry')).to_be_visible(timeout=20000)
        p.once('dialog',lambda d:d.accept() if d.message.startswith('Запустить JavaScript приложения') else d.dismiss())
        p.locator('#launch-entry').click()
        return p.frame_locator('#entry-area iframe')
    def snap(name):
        out=Path(tmp)/name
        with p.expect_download() as e:p.locator('#save').click()
        e.value.save_as(out);raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',out.read_text())[1]
        return out,json.loads(p.evaluate("""async raw=>{const db=HTML_DBMS,s=db.parseStore(raw),h=db.storeInfo(s).head;await db.openDatabase(s,h);return JSON.stringify({root:db.readState(s,h),store:db.snapshot(s)})}""",raw))
    f=launch(source);expect(f.get_by_role('heading',name='Нет проектов',exact=True)).to_be_visible()
    _,before=snap('empty.html');assert before['root']['projects']=={} and before['root']['library']=={}
    f.get_by_role('button',name='Новый проект',exact=True).click()
    d=f.locator('#dialog');d.locator('[name=title]').fill('Native first')
    d.get_by_role('button',name='Создать',exact=True).click();expect(p.locator('#tx-preview')).to_be_visible()
    p.locator('#tx-cancel').click();expect(d.locator('.formerror')).to_contain_text('Отменено')
    assert snap('cancel.html')[1]==before
    d.get_by_role('button',name='Создать',exact=True).click();expect(p.locator('#tx-preview')).to_be_visible()
    p.locator('#tx-confirm').click();expect(f.locator('.projectcard')).to_have_text('Native first')
    out,after=snap('first.html');assert len(after['store']['records'])==len(before['store']['records'])+1
    assert all(after['store']['records'][k]==v for k,v in before['store']['records'].items())
    pr=next(iter(after['root']['projects'].values()));assert pr=={'format':'AES/5','title':'Native first','boards':{},'nodes':{},'links':{},'areas':{},'cables':{}}
    expected={**before['root'],'projects':after['root']['projects']};assert expected==after['root']
    f=launch(out);expect(f.locator('.projectcard')).to_have_text('Native first');assert snap('reopen.html')[1]==after
    f=launch(source);expect(f.get_by_role('heading',name='Нет проектов',exact=True)).to_be_visible();assert snap('independent.html')[1]==before
    ctx.close();browser.close();print('M2-C empty native source packaging: fresh empty / cancel / append / cold reopen / independent original PASS')

"""M3-B: real isolated file picker, trusted host export and transaction."""
import copy,json,os,re,shutil,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
empty,demo=map(lambda s:Path(s).resolve(),sys.argv[1:3])
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path=os.environ.get('AES_CHROME') or shutil.which('google-chrome') or shutil.which('chromium'))
    ctx=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1800,'height':1200})
    p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    frame=p.frame_locator('#entry-area iframe');dialog=frame.locator('#dialog')
    def start():
        expect(p.locator('#launch-entry')).to_be_visible(timeout=20000)
        p.once('dialog',lambda d:d.accept() if d.message.startswith('Запустить JavaScript приложения') else d.dismiss())
        p.locator('#launch-entry').click()
        expect(frame.locator('#savestate')).to_have_text('HTML_DBMS',timeout=20000)
    def launch(path):
        p.goto(path.as_uri());start()
    def head():return p.locator('#head').input_value()
    def snap(name):
        out=Path(tmp)/(name+'.html')
        with p.expect_download() as e:p.locator('#save').click()
        e.value.save_as(out);raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',out.read_text())[1]
        data=json.loads(p.evaluate("""async ({raw,head})=>{
          const db=HTML_DBMS,s=db.parseStore(raw);
          if((await db.openDatabase(s,head)).status!=='complete')throw Error('proof');
          return JSON.stringify({root:db.readState(s,head),store:db.snapshot(s),view:head});
        }""",{'raw':raw,'head':head()}))
        return out,data
    def retain(before,after,expected):
        assert after['root']==expected
        a,b=before['store']['records'],after['store']['records']
        assert len(b)==len(a)+1 and all(b[k]==v for k,v in a.items())
        assert after['view']!=before['view']
    def menu(action):
        frame.locator('.topfile[data-act=files]').click()
        dialog.locator('[data-act="'+action+'"]').click()
    def select_project(key):
        h=head();frame.locator('.brand').click()
        dialog.locator('[name=project]').select_option(key)
        dialog.get_by_role('button',name='Открыть проект').click()
        expect(dialog).not_to_be_visible();assert head()==h
    def export(key,before,name,cancel=False):
        menu('exportProject')
        expect(p.locator('#json-export-preview')).to_be_visible()
        assert head()==before['view']
        assert not p.locator('#tx-preview').count()
        if cancel:
            p.locator('#json-export-cancel').click();expect(dialog.locator('.formerror')).to_contain_text('Экспорт отменён')
            assert snap(name)[1]==before
            dialog.locator('[data-act=close]').first.click();return
        with p.expect_download() as e:p.locator('#json-export-confirm').click()
        out=Path(tmp)/(name+'.json');assert e.value.suggested_filename=='aes-project.json'
        e.value.save_as(out);expect(dialog).not_to_be_visible(timeout=10000)
        # Expected project is from the independently read original revision.
        assert json.loads(out.read_bytes())=={'projects':{key:before['root']['projects'][key]}}
        assert snap(name+'-after')[1]==before
        return out
    def open_import(file,key=''):
        menu('importProject')
        dialog.locator('[name=file]').set_input_files(file)
        if key:dialog.locator('[name=key]').fill(key)
    def submit():dialog.get_by_role('button',name='Импортировать',exact=True).click()
    def refusal(before,name,contains=None):
        submit()
        if contains:expect(dialog.locator('.formerror')).to_contain_text(contains,timeout=20000)
        else:expect(dialog.locator('.formerror')).not_to_be_empty(timeout=20000)
        assert not p.locator('#tx-preview').count()
        assert snap(name)[1]==before
    def add(before,name,key,value,cancel=False):
        submit();expect(p.locator('#tx-preview')).to_be_visible(timeout=20000)
        assert head()==before['view']
        if cancel:
            p.locator('#tx-cancel').click();expect(dialog.locator('.formerror')).to_contain_text('Отменено')
            assert snap(name)[1]==before
            return before
        # The host preview has testing and addition only; no root/entry replacement.
        expect(p.locator('#tx-flags')).to_contain_text('Замена корня: нет; entry затронут: нет')
        p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible(timeout=20000)
        expect(frame.locator('.projectcard')).to_have_text(value['title'])
        out,after=snap(name)
        expected=copy.deepcopy(before['root']);expected['projects'][key]=value
        retain(before,after,expected)
        return out,after
    launch(demo);_,original=snap('original')
    keys=['P/2~x','__proto__']
    a,b=[original['root']['projects'][k] for k in keys]
    export(keys[0],original,'cancel-export',True)
    exported=export(keys[0],original,'export')
    select_project(keys[1]);exported_peer=export(keys[1],original,'export-peer')
    # Collision explicitly refused; file & new key retained after native cancel.
    open_import(exported);refusal(original,'occupied','Ключ проекта занят')
    key='new/~'
    dialog.locator('[name=key]').fill(key);add(original,'cancel-import',key,a,True)
    expect(dialog.locator('[name=key]')).to_have_value(key)
    assert dialog.locator('[name=file]').evaluate('(e)=>e.files.length')==1
    occupied_file,with_copy=add(original,'copy',key,a)
    assert with_copy['root']['projects'][key]==a and len(with_copy['root']['projects'])==3
    # Export copied project equals original document, but external key is new.
    export(key,with_copy,'export-copy')
    launch(occupied_file);assert snap('copy-cold')[1]==with_copy
    # A historical revision has an occupied physical successor. App cannot
    # overwrite it even with an otherwise valid free destination key.
    p.locator('#head').fill(original['view']);p.locator('#open-head').click();start()
    _,historic=snap('historic');assert historic['root']==original['root'] and historic['store']==with_copy['store']
    open_import(exported,'other');refusal(historic,'history-occupied','SUCCESSOR_OCCUPIED')
    dialog.locator('[data-act=close]').first.click()
    launch(occupied_file)
    p.locator('#history-undo').click();expect(p.locator('#tx-preview')).to_be_visible()
    p.locator('#tx-confirm').click();expect(p.locator('#launch-entry')).to_be_visible()
    undo_file,undone=snap('undo-import');retain(with_copy,undone,original['root'])
    launch(undo_file);p.locator('#history-redo').click();expect(p.locator('#tx-preview')).to_be_visible()
    p.locator('#tx-confirm').click();expect(p.locator('#launch-entry')).to_be_visible()
    _,redone=snap('redo-import');retain(undone,redone,with_copy['root'])
    print('M3-B demo: native export cancel/download exact, collision, native import cancel/retry/append, historical refusal/Undo/Redo PASS',flush=True)
    # Independent empty container, file admission failures are exact no-ops.
    launch(empty);_,blank=snap('empty')
    expect(frame.get_by_role('heading',name='Нет проектов',exact=True)).to_be_visible()
    bad_cases={
        'duplicate':b'{"projects":{"P":'+json.dumps(a,ensure_ascii=False).encode()+b',"\\u0050":'+json.dumps(a,ensure_ascii=False).encode()+b'}}',
        'wrong-format':json.dumps({'projects':{'P':{**a,'format':'AES/4'}}}).encode(),
        'foreign-fields':json.dumps({'projects':{'P':a},'entry':None}).encode(),
        'dangling':json.dumps({'projects':{'P':{**a,'boards':{}}}}).encode(),
        'multiple':json.dumps({'projects':{'P':a,'Q':b}}).encode(),
        'utf8':b'\xc3\x28',
        'bom':b'\xef\xbb\xbf'+exported.read_bytes(),
        'oversize':b' '*((8*1024*1024)+1),
    }
    for name,payload in bad_cases.items():
        open_import({'name':name+'.json','mimeType':'application/json','buffer':payload})
        refusal(blank,'bad-'+name)
        dialog.locator('[data-act=close]').first.click()
    # Direct empty-state action (not only the menu).
    frame.locator('#main [data-act=importProject]').click()
    dialog.locator('[name=file]').set_input_files(exported)
    first_file,first=add(blank,'first',keys[0],a)
    open_import(exported_peer)
    second_file,second=add(first,'second',keys[1],b)
    assert set(second['root']['projects'])==set(keys)
    assert second['root']['settings']==blank['root']['settings'] and second['root']['library']==blank['root']['library']
    launch(second_file);assert snap('reopened-both')[1]==second
    select_project(keys[1]);export(keys[1],second,'export-reopened-peer')
    launch(empty);assert snap('original-empty-unchanged')[1]==blank
    assert not errors,errors
    ctx.close();browser.close()
    print('M3-B empty: 8 bad files exact no-op, first/second original keys, independent round-trip/cold reopen PASS',flush=True)

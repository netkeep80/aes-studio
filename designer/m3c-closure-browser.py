"""M3-C: unchanged baseline versus exact candidate, original Chromium GUI."""
import copy,json,os,re,shutil,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
control,empty,demo,fixtures=map(lambda s:Path(s).resolve(),sys.argv[1:5])
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path=os.environ.get('AES_CHROME') or shutil.which('google-chrome') or shutil.which('chromium'))
    ctx=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1800,'height':1200})
    ctx.set_default_timeout(30000)
    p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    frame=p.frame_locator('#entry-area iframe');dialog=frame.locator('#dialog')
    def start():
        expect(p.locator('#launch-entry')).to_be_visible(timeout=90000)
        p.once('dialog',lambda d:d.accept() if d.message.startswith('Запустить JavaScript приложения') else d.dismiss())
        p.locator('#launch-entry').click()
        expect(frame.locator('#savestate')).to_have_text('HTML_DBMS',timeout=90000)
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
    def exact(x,y):
        assert json.dumps(x,ensure_ascii=False,sort_keys=True)==json.dumps(y,ensure_ascii=False,sort_keys=True)
    def retain(before,after,expected):
        exact(after['root'],expected)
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
            exact(snap(name)[1],before)
            dialog.locator('[data-act=close]').first.click();return
        with p.expect_download() as e:p.locator('#json-export-confirm').click()
        out=Path(tmp)/(name+'.json');assert e.value.suggested_filename=='aes-project.json'
        e.value.save_as(out);expect(dialog).not_to_be_visible(timeout=10000)
        # Expected project is from the independently read original revision.
        exact(json.loads(out.read_bytes()),{'projects':{key:before['root']['projects'][key]}})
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
        exact(snap(name)[1],before)
    def add(before,name,key,value,cancel=False):
        submit();expect(p.locator('#tx-preview')).to_be_visible(timeout=20000)
        assert head()==before['view']
        if cancel:
            p.locator('#tx-cancel').click();expect(dialog.locator('.formerror')).to_contain_text('Отменено')
            exact(snap(name)[1],before)
            return before
        # The host preview has testing and addition only; no root/entry replacement.
        expect(p.locator('#tx-flags')).to_contain_text('Замена корня: нет; entry затронут: нет')
        p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible(timeout=20000)
        expect(frame.locator('.projectcard')).to_have_text(value['title'])
        out,after=snap(name)
        expected=copy.deepcopy(before['root']);expected['projects'][key]=value
        retain(before,after,expected)
        return out,after
    def payload(key,value):
        return {'name':'project.json','mimeType':'application/json','buffer':json.dumps({'projects':{key:value}},ensure_ascii=False,separators=(',',':')).encode()}
    def blank_project(title):
        return {'format':'AES/5','title':title,'boards':{},'nodes':{},'links':{},'areas':{},'cables':{}}
    def close():
        dialog.locator('[data-act=close]').first.click()
    keys=['A\x00Z','A\rZ','A\nZ','A\r\nZ','__proto__','A/~Z','é','e\u0301']
    values={k:blank_project('Key '+str(i)) for i,k in enumerate(keys)}
    def populate(path,ks,prefix):
        launch(path);_,before=snap(prefix+'-initial')
        for i,k in enumerate(ks):
            open_import(payload(k,values[k]))
            saved,before=add(before,prefix+str(i),k,values[k])
        return saved,before
    def picker():
        frame.locator('.brand').click()
        opts=dialog.locator('[name=project] option')
        expect(opts).to_have_count(len(keys) if head()==candidate_head else 4)
        return opts,opts.evaluate_all('(opts)=>opts.map(o=>({value:o.value,label:o.textContent}))')
    # Exact M3-B control: four valid distinct keys committed through the GUI,
    # then demonstrate non-injective values and wrong project selection.
    _,old=populate(control,keys[:4],'baseline')
    candidate_head=None
    opts,actual=picker()
    assert sum(o['value']=='A\nZ' for o in actual)==3 and any(o['value']=='A\ufffdZ' for o in actual),actual
    # Match the original distinct human-readable title, not a normalized key.
    index=next(i for i,o in enumerate(actual) if values[keys[1]]['title'] in o['label'])
    opts.nth(index).evaluate('(o)=>{o.selected=true;o.parentElement.dispatchEvent(new Event("change",{bubbles:true}))}')
    dialog.get_by_role('button',name='Открыть проект').click()
    expect(frame.locator('.projectcard')).to_have_text(values[keys[2]]['title'])
    exact(snap('baseline-alias')[1],old)
    print('F02 RED: exact M3-B actual Chromium NUL/CR/LF/CRLF alias; wrong-project selection, no write',flush=True)
    # Candidate must admit and select each exact native key, export the
    # selected document, and edit precisely one whole-root field.
    saved,current=populate(empty,keys,'candidate');candidate_head=current['view']
    launch(saved);exact(snap('keys-cold')[1],current)
    for k in keys:
        opts,actual=picker()
        assert {o['value'] for o in actual}==set(keys),actual
        index=next(i for i,o in enumerate(actual) if o['value']==k)
        assert values[k]['title'] in actual[index]['label']
        dialog.locator('[name=project]').select_option(index=index)
        dialog.get_by_role('button',name='Открыть проект').click()
        expect(frame.locator('.projectcard')).to_have_text(values[k]['title'])
        export(k,current,'exact-export-'+str(keys.index(k)))
    k=keys[1]
    opts,actual=picker()
    dialog.locator('[name=project]').select_option(index=next(i for i,o in enumerate(actual) if o['value']==k))
    dialog.get_by_role('button',name='Открыть проект').click()
    expect(frame.locator('.projectcard')).to_have_text(values[k]['title'])
    menu('projectTitle');dialog.locator('[name=title]').fill('Edited CR only')
    dialog.get_by_role('button',name='Применить').click()
    expect(p.locator('#tx-preview')).to_be_visible();p.locator('#tx-confirm').click()
    expect(dialog).not_to_be_visible()
    saved,edited=snap('edit-cr')
    expected=copy.deepcopy(current['root']);expected['projects'][k]['title']='Edited CR only';retain(current,edited,expected)
    launch(saved);exact(snap('edit-cold')[1],edited)
    print('F02 GREEN: eight exact native identities including NUL, CR/LF/CRLF, own/special and Unicode; export after selection; precise sole edit, records, cold reopen PASS',flush=True)
    # Independently constructed containers: different settings, library and
    # occupied keys. Use actual file picker, native host export and preview.
    launch(demo);_,a=snap('A');key='P/2~x';value=a['root']['projects'][key]
    first=export(key,a,'A-export')
    launch(fixtures/'B.html');_,b=snap('B')
    assert a['root']['settings']!=b['root']['settings'] and a['root']['library']!=b['root']['library']
    open_import(first);refusal(b,'B-conflict','Ключ проекта занят')
    remap='remap/~';dialog.locator('[name=key]').fill(remap)
    add(b,'B-cancel',remap,value,True)
    bfile,bafter=add(b,'B-import',remap,value)
    launch(bfile);exact(snap('B-cold')[1],bafter);select_project(remap)
    second=export(remap,bafter,'B-export')
    launch(fixtures/'C.html');_,c=snap('C')
    assert b['root']['settings']!=c['root']['settings'] and b['root']['library']!=c['root']['library']
    open_import(second);refusal(c,'C-conflict','Ключ проекта занят')
    dialog.locator('[name=key]').fill('__proto__')
    cfile,cafter=add(c,'C-import','__proto__',value)
    launch(cfile);exact(snap('C-cold')[1],cafter);select_project('__proto__')
    export('__proto__',cafter,'C-export')
    print('Actual A→B→C, distinct settings/library, collisions, native cancel/append, exact entire root and cold export PASS',flush=True)
    # Actual malformed imports: no preview and unchanged exact native history.
    launch(demo);_,original=snap('route-baseline')
    bad=copy.deepcopy(value);bad['links']['line2']['wires']['w2']['routes']={'solar':[{'x':11,'y':22},{'x':11,'y':33}]}
    open_import(payload('foreign',bad));refusal(original,'foreign-route','/links/line2/wires/w2/routes/solar')
    expect(dialog.locator('.formerror')).to_contain_text('/boards/solar');close()
    for lid,target in [('line1','missing-A/~'),('line2','missing-B')]:
        bad=copy.deepcopy(value);bad['links'][lid]['from']['node']=target
        open_import(payload('bad-ref',bad));refusal(original,'bad-ref-'+lid,'/links/'+lid+'/from/node')
        expect(dialog.locator('.formerror')).to_contain_text('/nodes/'+target.replace('~','~0').replace('/','~1'));close()
    good=copy.deepcopy(value);good['links']['line2']['wires']['w2']['routes']={'main':[{'x':11,'y':22},{'x':11,'y':33}]}
    open_import(payload('route',good));_,routed=add(original,'valid-route','route',good)
    # Unknown physical geometry through an actual unsaved apparatus form.
    frame.locator('[data-act="nav"][data-page="inventory"]').click()
    frame.locator('[data-act="stockMode"][data-key="devices"]').click()
    frame.locator('button[data-node="q1"]').click()
    terminal=dialog.locator('.terminalrow:has(input[aria-label="Ключ клеммы"][value="out"])')
    terminal.locator('select').select_option('')
    dialog.locator('[name=name]').fill('Unsaved terminal draft')
    dialog.get_by_role('button',name='Применить').click()
    expect(dialog.locator('.formerror')).to_contain_text('/links/line2/wires/w2/routes/main')
    expect(dialog.locator('[name=name]')).to_have_value('Unsaved terminal draft')
    expect(terminal.locator('select')).to_have_value('')
    assert not p.locator('#tx-preview').count();exact(snap('geometry-refused')[1],routed);close()
    frame.locator('[data-board="main"]').click()
    frame.locator('[data-act=editBoard]').click();dialog.locator('[data-act=deleteBoard]').click()
    dialog.get_by_role('button',name='Удалить щит').click()
    expect(dialog.locator('.formerror')).to_contain_text('/links/line2/wires/w2/routes/main')
    assert not p.locator('#tx-preview').count();exact(snap('board-refused')[1],routed);close()
    if not frame.locator('[data-act=wireOptions][data-id=w2]').is_visible():frame.locator('.wirecatalog summary').click()
    frame.locator('[data-act=wireOptions][data-id=w2]').click()
    dialog.locator('[data-act=resetRoute][data-id=w2]').click()
    expect(p.locator('#tx-preview')).to_be_visible();p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible()
    _,reset=snap('route-reset');expected=copy.deepcopy(routed['root']);del expected['projects']['route']['links']['line2']['wires']['w2']['routes']['main'];retain(routed,reset,expected)
    frame.locator('[data-act=editBoard]').click();dialog.locator('[data-act=deleteBoard]').click()
    dialog.get_by_role('button',name='Удалить щит').click()
    expect(p.locator('#tx-preview')).to_be_visible();p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible()
    _,deleted=snap('board-deleted');expected=copy.deepcopy(reset['root']);m=expected['projects']['route'];b=m['boards'].pop('main')
    for i,br in enumerate(sorted(m['boards'].values(),key=lambda x:x['rank'])):br['rank']=i
    for node in m['nodes'].values():
        if node['place'] and node['place']['board']=='main':node['place']=None;node['area']=b.get('area') or node.get('area') or ''
    retain(reset,deleted,expected)
    print('F01/F04 actual invalid file/refusal, exact unchanged history, valid route, explicit reset then board CRUD PASS',flush=True)
    # Larger-than-portable native project is not shrunk or prohibited.
    launch(fixtures/'large.html');_,large=snap('large-before');h=head()
    frame.locator('.topfile[data-act=files]').click()
    expect(dialog).to_contain_text('8388609 Б')
    expect(dialog.locator('[data-act=exportProject]')).to_be_disabled()
    assert head()==h and not p.locator('#json-export-preview').count() and not p.locator('#tx-preview').count()
    exact(snap('large-after')[1],large)
    assert not errors,errors
    ctx.close();browser.close()
    print('F03 actual large-project GUI preflight, export disabled, native HEAD unchanged PASS',flush=True)

"""M3-C R3: actual original forms on immutable R2 RED and candidate GREEN.
No runtime hooks: use UI import/export, host preview and downloaded native store.
Expected roots are independently derived from the supplied JSON, never actual edited records.
"""
import copy,json,os,re,shutil,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
control,demo,third_container=map(lambda x:Path(x).resolve(),sys.argv[1:4])
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path=os.environ.get('AES_CHROME') or shutil.which('google-chrome') or shutil.which('chromium'))
    ctx=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1800,'height':1200})
    ctx.set_default_timeout(30000)
    p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    frame=p.frame_locator('#entry-area iframe');dialog=frame.locator('#dialog');key='imported/~'
    def start():
        expect(p.locator('#launch-entry')).to_be_visible(timeout=90000)
        p.once('dialog',lambda d:d.accept() if d.message.startswith('Запустить JavaScript приложения') else d.dismiss())
        p.locator('#launch-entry').click()
        p.locator('#entry-area iframe').evaluate("e=>{e.style.cssText='width:1600px;height:900px;max-width:none;border:0'}")
        expect(frame.locator('#savestate')).to_have_text('HTML_DBMS',timeout=90000)
    def launch(path):p.goto(path.as_uri());start()
    def head():return p.locator('#head').input_value()
    def snap(name):
        out=Path(tmp)/(name+'.html')
        with p.expect_download() as e:p.locator('#save').click()
        e.value.save_as(out);raw=re.search(r'<script id="db-store" type="application/json">([\s\S]*?)</script>',out.read_text())[1]
        state=json.loads(p.evaluate("""async ({raw,head})=>{const db=HTML_DBMS,s=db.parseStore(raw);
          if((await db.openDatabase(s,head)).status!=='complete')throw Error('proof');
          return JSON.stringify({root:db.readState(s,head),store:db.snapshot(s),view:head});}""",{'raw':raw,'head':head()}))
        return out,state
    def exact(actual,expected,label):
        if json.dumps(actual,ensure_ascii=False,sort_keys=True)!=json.dumps(expected,ensure_ascii=False,sort_keys=True):
            def diff(a,b,path=()):
                if a==b:return []
                if isinstance(a,dict) and isinstance(b,dict):
                    return [(path+(k,),a.get(k,'<absent>'),b.get(k,'<absent>')) for k in a.keys()^b.keys()]+[d for k in a.keys()&b.keys() for d in diff(a[k],b[k],path+(k,))]
                return [(path,a,b)]
            raise AssertionError((label,diff(actual,expected)[:10]))
    def retain(before,after,expected,label):
        exact(after['root'],expected,label)
        a,b=before['store']['records'],after['store']['records']
        assert len(b)==len(a)+1 and all(b[k]==v for k,v in a.items()),label
        assert after['view']!=before['view'],label
    def act(name,id=None,scope=None):
        return (scope or frame).locator('[data-act="'+name+'"]'+('' if id is None else '[data-id="'+id+'"]'))
    def nav(name):frame.locator('[data-act="nav"][data-page="'+name+'"]').click()
    def menu(action):frame.locator('.topfile[data-act=files]').click();act(action,scope=dialog).click()
    def field(name):return dialog.locator('[name="'+name+'"]')
    def submit(button):dialog.get_by_role('button',name=button,exact=True).click()
    def close():act('close',scope=dialog).first.click();expect(dialog).not_to_be_visible()
    def select_project(k):
        h=head();frame.locator('.brand').click();field('project').select_option(k);submit('Открыть проект');expect(dialog).not_to_be_visible();assert head()==h
    def import_project(k,value,before,label):
        menu('importProject');field('file').set_input_files({'name':'project.json','mimeType':'application/json','buffer':json.dumps({'projects':{k:value}},ensure_ascii=False).encode()})
        submit('Импортировать');expect(p.locator('#tx-preview')).to_be_visible();assert head()==before['view'];p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible()
        saved,after=snap(label);expected=copy.deepcopy(before['root']);expected['projects'][k]=value;retain(before,after,expected,label);return saved,after
    def export(k,before,label):
        menu('exportProject');expect(p.locator('#json-export-preview')).to_be_visible();assert head()==before['view']
        with p.expect_download() as e:p.locator('#json-export-confirm').click()
        path=Path(tmp)/(label+'.json');e.value.save_as(path);expect(dialog).not_to_be_visible();value=json.loads(path.read_bytes());exact(value,{'projects':{k:before['root']['projects'][k]}},label);exact(snap(label+'-unchanged')[1],before,label);return value['projects'][k]
    def open_form(kind,k=None,link=None):
        if kind=='title':menu('projectTitle');return 'Применить'
        if kind=='board':frame.locator('[data-board="'+k+'"]').click();act('editBoard').click();return 'Применить'
        if kind=='node':nav('inventory');frame.locator('[data-act="stockMode"][data-key="devices"]').click();frame.locator('button[data-node="'+k+'"]').click();return 'Применить'
        if kind=='area':nav('overview');act('editArea',k).click();return 'Сохранить место'
        if kind in ('cable','circuit'):nav('inventory');frame.locator('[data-act="stockMode"][data-key="wires"]').click();act('editCable' if kind=='cable' else 'designCircuit',k).click();return 'Сохранить кабель' if kind=='cable' else 'Сохранить условия'
        if kind in ('link','wire'):
            nav('network');frame.locator('button[data-link="'+(k if kind=='link' else link)+'"]').click()
            if kind=='link':return 'Применить'
            act('editWire',k,dialog).click();return 'Сохранить провод'
        raise AssertionError(kind)
    def commit(before,button,label,mutate,cancel=False):
        expected=copy.deepcopy(before['root']);mutate(expected['projects'][key]);submit(button);expect(p.locator('#tx-preview')).to_be_visible();assert head()==before['view'],label
        if cancel:
            p.locator('#tx-cancel').click();expect(dialog.locator('.formerror')).to_contain_text('Отменено');exact(snap(label+'-cancel')[1],before,label);submit(button);expect(p.locator('#tx-preview')).to_be_visible()
        p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible();saved,after=snap(label);retain(before,after,expected,label);print(label,'exact append PASS',flush=True);return saved,after
    def noop(before,button,label):
        submit(button);expect(dialog).not_to_be_visible(timeout=15000);assert not p.locator('#tx-preview').count();exact(snap(label)[1],before,label);print(label,'zero native write PASS',flush=True)
    def setpath(target,path,value):
        for k in path[:-1]:target=target[k]
        target[path[-1]]=value
    def edit(before,kind,k,control,val,path,value,link=None,cancel=False):
        button=open_form(kind,k,link);field(control).fill(val);return commit(before,button,'edit-'+kind+'-'+str(k)+'-'+control,lambda m:setpath(m,path,value),cancel)
    # Exact old candidate, same real fixture that uncovered F05a/b/c.
    launch(control);_,before=snap('red-before');red=copy.deepcopy(before['root']['projects']['P/2~x'])
    red['title']='  Imported metadata  ';red['boards']['main']['location']='  Zone A  ';red['boards']['main'].pop('area',None)
    red['nodes']['q1'].update(note='  Imported note  ',xy=None,freeXY=None);_,current=import_project(key,red,before,'red-import')
    button=open_form('title');_,current=commit(current,button,'F05a-RED',lambda m:m.update(title='Imported metadata'))
    button=open_form('board','main');field('name').fill('Only name changed');_,current=commit(current,button,'F05b-RED',lambda m:m['boards']['main'].update(name='Only name changed',location='Zone A',area=''))
    def red_node(m):
        n=m['nodes']['q1'];n['note']='Imported note';del n['xy'];del n['freeXY']
    button=open_form('node','q1');_,current=commit(current,button,'F05c-RED',red_node)
    print('F05 RED exact R2 actual Chromium: three unintended native appends reproduced',flush=True)
    # Candidate: same portable fixture plus broader valid admitted variants.
    launch(demo);_,before=snap('green-before');green=copy.deepcopy(red)
    green['title']='  Imported\r\nmeta\x00data  ';green['boards']['main']['tag']='  Q\r\nX  ';green['boards']['main']['location']='  Zone\r\nA\x00  ';green['boards']['main']['xy']=None
    green['nodes']['q1'].update(note='\n  imported\r\nnote\x00  ',rating='  2P  ',power=None)
    green['nodes']['lights']['power'].update(pf=.6,watts=.0001,volts=2000000000)
    green['nodes']['lights']['location']='  Location\r\nX  '
    green['nodes']['r3custom']={'rank':len(green['nodes']),'kind':'custom','tag':' U7 ','name':'  Custom\r\nname  ','rating':'  R  ','note':'\r\nraw\x00','width':0,'place':None,'xy':None,'freeXY':{'x':0,'y':0},'ports':{'p':{'label':'  P\r\nlabel\x00  ','medium':'DC','dir':'both'},'q':{'label':' Q ','medium':'DC','dir':'in'}},'terminals':{'a/b~c':{'ports':{'p':True},'entry':None},'__proto__':{'ports':{'q':True},'entry':{'side':'top','x':0}}}}
    green['areas']['house']['name']='  Building\r\nA  ';green['areas']['house'].pop('parent',None);green['areas']['house']['xy']=None
    green['areas']['living']['name']='  Room\x00 A  '
    green['links']['line2']['label']='  Link\r\nlabel\x00  '
    green['links']['line2']['wires']['w2'].update(name='  W2\r\nraw  ',mark='  Mark\x00  ',section=.0001,length=2000000000,routes=None,design=None)
    green['links']['line17']['wires']['w17'].update(name='  W17  ',mark='  Cable stock  ',design=None)
    green['cables']['c16'].update(name='  Cable16  ',mark='  cable\r\nmark\x00  ',section=None,length=.0001,design={'method':'B1','factor':.8,'drop':3,'members':{'lights':True,'q1':True}})
    green['cables']['c19']['design']=None;green['cables']['c21'].pop('design',None)
    saved,current=import_project(key,green,before,'GREEN-import')
    for kind,k,link in [('title',None,None),('board','main',None),('node','q1',None),('node','lights',None),('node','r3custom',None),('area','house',None),('area','living',None),('link','line2',None),('wire','w2','line2'),('wire','w17','line17'),('cable','c16',None),('circuit','c16',None),('circuit','c19',None),('circuit','c21',None),('circuit','w2',None)]:
        noop(current,open_form(kind,k,link),'GREEN-noop-'+kind+'-'+str(k))
    # True isolated edits. Still compare full native root and all old records.
    _,current=edit(current,'title',None,'title','New title',('title',),'New title',cancel=True)
    _,current=edit(current,'board','main','name','Board name',('boards','main','name'),'Board name',cancel=True)
    _,current=edit(current,'node','q1','name','Apparatus name',('nodes','q1','name'),'Apparatus name')
    button=open_form('node','lights');dialog.locator('details.settingsfold summary').click() if not dialog.locator('details.settingsfold').evaluate('(e)=>e.open') else None
    field('watts').fill('0.0002');_,current=commit(current,button,'GREEN-power-watts',lambda m:setpath(m,('nodes','lights','power','watts'),.0002))
    button=open_form('node','r3custom');row=dialog.locator('.portrow:has(input[aria-label="ID порта"][value="q"])');row.locator('[aria-label="Название порта"]').fill('Q changed');_,current=commit(current,button,'GREEN-custom-port',lambda m:setpath(m,('nodes','r3custom','ports','q','label'),'Q changed'))
    button=open_form('node','r3custom');row=dialog.locator('.terminalrow:has(input[aria-label="Ключ клеммы"][value="__proto__"])');row.locator('[aria-label="Координата ввода"]').fill('0.2');_,current=commit(current,button,'GREEN-terminal-entry',lambda m:setpath(m,('nodes','r3custom','terminals','__proto__','entry','x'),.2))
    _,current=edit(current,'area','house','title','Building name',('areas','house','name'),'Building name')
    _,current=edit(current,'link','line2','label','New link',('links','line2','label'),'New link')
    _,current=edit(current,'wire','w2','wireName','New wire',('links','line2','wires','w2','name'),'New wire','line2')
    _,current=edit(current,'wire','w17','wireName','New cable wire',('links','line17','wires','w17','name'),'New cable wire','line17')
    _,current=edit(current,'cable','c16','length','0.0002',('cables','c16','length'),.0002)
    before_last=current
    saved,current=edit(current,'circuit','c16','factor','0.9',('cables','c16','design','factor'),.9,cancel=True)
    # Independent reference, unpowered member and mismatched admitted method survive.
    assert current['root']['projects'][key]['cables']['c16']['design']['members']=={'lights':True,'q1':True}
    assert current['root']['projects'][key]['cables']['c16']['design']['method']=='B1'
    def move(direction,before,target,name):
        p.locator('#history-'+direction).click();expect(p.locator('#tx-preview')).to_be_visible();assert head()==before['view'];p.locator('#tx-confirm').click();expect(p.locator('#launch-entry')).to_be_visible();saved,after=snap(name);retain(before,after,target['root'],name);return saved,after
    # Cancellation of history while an original form is open preserves the draft.
    button=open_form('title');field('title').fill('unsaved draft');p.locator('#history-undo').click();expect(p.locator('#tx-preview')).to_be_visible();p.locator('#tx-cancel').click();expect(field('title')).to_have_value('unsaved draft');exact(snap('history-cancel')[1],current,'history-cancel');close()
    saved,undone=move('undo',current,before_last,'undo');launch(saved);select_project(key);saved,redone=move('redo',undone,current,'redo');launch(saved);select_project(key);exact(snap('cold-redo')[1],redone,'cold-redo')
    exported=export(key,redone,'B-edited-export')
    launch(third_container);_,third=snap('C-before');assert third['root']['settings']!=redone['root']['settings'] and third['root']['library']!=redone['root']['library'];saved,third=import_project(key,exported,third,'C-import');launch(saved);select_project(key);exact(export(key,third,'C-export'),redone['root']['projects'][key],'A-B-C edited semantic roundtrip')
    assert not errors,errors
    print('F05 GREEN: all original persisted edit form families, exact isolated edits and no-op, cancel, native undo/redo/cold, A-B-C PASS',flush=True)
    ctx.close();browser.close()

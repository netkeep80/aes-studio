"""M4-A native browser: exact root and immutable records, no application hooks."""
import copy,json,os,re,shutil,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
control,demo=map(lambda x:Path(x).resolve(),sys.argv[1:3])
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path=os.environ.get('AES_CHROME') or shutil.which('google-chrome') or shutil.which('chromium'))
    ctx=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1800,'height':1200})
    ctx.set_default_timeout(30000)
    p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    frame=p.frame_locator('#entry-area iframe');dialog=frame.locator('#dialog');key='P/2~x'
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

    def open_types():act('tools').click();act('typeList').click()
    def new_type(k,name,width):
        open_types();act('typeNew',scope=dialog).click()
        field('typeKey').fill(k);field('name').fill(name);field('width').fill(str(width))
    def add_port():
        act('addPort',scope=dialog).click()
        row=dialog.locator('.portrow').last
        row.locator('input').nth(0).fill('p');row.locator('input').nth(1).fill('Port')
        row.locator('select').nth(1).select_option('both')
    def add_terminal(k,side='',x=''):
        act('addTerminal',scope=dialog).click();row=dialog.locator('.terminalrow').last
        row.locator('input').nth(0).fill(k);row.locator('input').nth(1).fill('p')
        row.locator('select').select_option(side)
        if side:row.locator('input').nth(2).fill(x)
    def row(group,values):
        dialog.locator('[data-act=typeAddRow][data-group="'+group+'"]').click()
        r=dialog.locator('[data-typegroup="'+group+'"] .typerow').last
        for i,v in enumerate(values):
            el=r.locator('input,select').nth(i)
            if el.evaluate('(e)=>e.tagName')=='SELECT':el.select_option(v)
            else:el.fill(v)
    def save_type(before,k,value,label,cancel=False):
        expected=copy.deepcopy(before['root']);expected['projects'][key].setdefault('moduleTypes',{})[k]=value
        submit('Сохранить тип');expect(p.locator('#tx-preview')).to_be_visible();assert head()==before['view']
        if cancel:
            p.locator('#tx-cancel').click();expect(dialog.locator('.formerror')).to_contain_text('Отменено')
            exact(snap(label+'-cancel')[1],before,label);exact(field('name').input_value(),value['name'],label)
            submit('Сохранить тип');expect(p.locator('#tx-preview')).to_be_visible()
        p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible()
        saved,after=snap(label);retain(before,after,expected,label);print(label,'PASS',flush=True);return saved,after
    leaf={'name':'Клемма','width':1,'ports':{'p':{'label':'Port','medium':'AC','dir':'both'}},'terminals':{'a/b':{'ports':{'p':True},'entry':{'side':'top','x':0}},'a~b':{'ports':{'p':True},'entry':{'side':'bottom','x':1}}},'fixed':{'F':{'a':'/terminals/a~1b','b':'/terminals/a~0b'}}}
    # RED: original M3 product refuses the complete new declaration in a
    # portable project and has no type constructor.
    launch(control);_,old=snap('red');act('tools').click();assert not act('typeList').count();act('tools').click()
    project=copy.deepcopy(old['root']['projects'][key]);project['moduleTypes']={'Leaf/~':leaf}
    menu('importProject');field('file').set_input_files({'name':'project.json','mimeType':'application/json','buffer':json.dumps({'projects':{'new':project}}).encode()})
    submit('Импортировать');expect(dialog.locator('.formerror')).to_contain_text('Некорректные поля');assert not p.locator('#tx-preview').count();exact(snap('red-refusal')[1],old,'RED')
    print('M3 baseline RED: GUI and strict gate do not admit local types',flush=True)
    launch(demo);_,before=snap('initial')
    new_type('Leaf/~','Клемма',1);add_port();add_terminal('a/b','top','0');add_terminal('a~b','bottom','1');row('fixed',['F','/terminals/a~1b','/terminals/a~0b'])
    _,one=save_type(before,'Leaf/~',leaf,'simple',True)
    new_type('constructor','Сборка',2);add_port();add_terminal('outer')
    row('parts',['__proto__','Leaf/~']);row('parts',['a/b','Leaf/~'])
    row('bindings',['outer','/parts/__proto__/terminals/a~1b']);row('bindings',['outer','/parts/a~1b/terminals/a~1b'])
    row('wires',['W','/parts/__proto__/terminals/a~0b','/parts/a~1b/terminals/missing'])
    submit('Сохранить тип');expect(dialog.locator('.formerror')).to_contain_text('/parts/a~1b/terminals/missing');assert not p.locator('#tx-preview').count();exact(snap('bad')[1],one,'bad reference')
    r=dialog.locator('[data-typegroup=wires] .typerow').last;r.locator('input').nth(2).fill('/parts/a~1b/terminals/a~0b')
    pack={'name':'Сборка','width':2,'ports':copy.deepcopy(leaf['ports']),'terminals':{'outer':{'ports':{'p':True},'entry':None}},'parts':{'__proto__':{'type':'Leaf/~'},'a/b':{'type':'Leaf/~'}},'bindings':{'outer':{'/parts/__proto__/terminals/a~1b':True,'/parts/a~1b/terminals/a~1b':True}},'wires':{'W':{'a':'/parts/__proto__/terminals/a~0b','b':'/parts/a~1b/terminals/a~0b'}}}
    saved,two=save_type(one,'constructor',pack,'composed')
    open_types();act('typeEdit','constructor',dialog).click();submit('Сохранить тип');expect(dialog).not_to_be_visible();assert not p.locator('#tx-preview').count();exact(snap('noop')[1],two,'no-op')
    open_types();act('typeDelete','Leaf/~',dialog).click();submit('Удалить');expect(dialog.locator('.formerror')).to_contain_text('Не найден локальный тип');exact(snap('dependent-delete-refused')[1],two,'dependency');close()
    # Failed cycle edit cannot replace existing type or discard input.
    open_types();act('typeEdit','Leaf/~',dialog).click();row('parts',['K','constructor']);submit('Сохранить тип');expect(dialog.locator('.formerror')).to_contain_text('Цикл композиции');exact(snap('cycle')[1],two,'cycle');close()
    launch(saved);exact(snap('cold')[1],two,'cold')
    # Compensations are new native records and keep exact root/old records.
    for direction,target in [('undo',one),('redo',two)]:
        old_state=snap('before-'+direction)[1]
        p.locator('#history-'+direction).click();expect(p.locator('#tx-preview')).to_be_visible();p.locator('#tx-confirm').click();expect(p.locator('#launch-entry')).to_be_visible();start()
        _,current=snap(direction);retain(old_state,current,target['root'],direction)
    print('native Undo/Redo exact append and cold reopen PASS',flush=True)
    exported=export(key,current,'export')
    exact(exported,two['root']['projects'][key],'portable exact')
    # Explicit import to distinct project; both definition maps and unused
    # definitions remain native, no shared library or history duplication.
    _,imported=import_project('new/~',exported,current,'import')
    select_project(key)
    open_types();act('typeEdit','constructor',dialog).click();field('name').fill('Новая сборка')
    changed=copy.deepcopy(pack);changed['name']='Новая сборка'
    _,final=save_type(imported,'constructor',changed,'local-isolation')
    # Delete the imported copy only, dependency-first, and omit the empty
    # optional collection. Both native commits leave the original intact.
    select_project('new/~')
    for k in ['constructor','Leaf/~']:
        expected=copy.deepcopy(final['root']);m=expected['projects']['new/~']
        del m['moduleTypes'][k]
        if not m['moduleTypes']:del m['moduleTypes']
        open_types();act('typeDelete',k,dialog).click();submit('Удалить')
        expect(p.locator('#tx-preview')).to_be_visible();p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible()
        _,after=snap('deleted-'+str(len(m.get('moduleTypes',{}))));retain(final,after,expected,'delete '+k);final=after
    print('dependency-first deletion and empty optional map omission PASS',flush=True)
    # M4-B. Start from the complete local definitions authored above.
    key='A'
    doc={'format':'AES/5','title':'Instances','nodes':{},'areas':{},'links':{},'cables':{},
         'boards':{'B':{'name':'B','rank':0,'tag':'B','location':'','rows':1,'slots':4}},
         'moduleTypes':{'Leaf/~':copy.deepcopy(leaf),'constructor':copy.deepcopy(pack)}}
    doc['moduleTypes']['constructor']['terminals']['outer']['entry']={'side':'top','x':.5}
    def instance(i,k):
        return {'type':'constructor','rank':i,'tag':k,'name':'Device '+k,'rating':'','note':'','location':'','area':'','power':None,
                'place':{'board':'B','row':1,'slot':1+2*i}}
    launch(Path(sys.argv[3]).resolve());_,before=snap('m4b-red')
    refused=copy.deepcopy(doc);refused['nodes']['P']=instance(0,'P')
    menu('importProject');field('file').set_input_files({'name':'test.json','mimeType':'application/json','buffer':json.dumps({'projects':{key:refused}}).encode()})
    submit('Импортировать');expect(dialog.locator('.formerror')).to_contain_text('Некорректные поля');exact(snap('m4b-refused')[1],before,'RED')
    print('M4-B RED exact M4-A refuses instance PASS',flush=True)
    launch(demo);_,before=snap('b-start');_,state=import_project(key,doc,before,'types-only')
    def append(before,button,label,mutate,cancel=False):
        submit(button);expect(p.locator('#tx-preview')).to_be_visible();assert head()==before['view']
        if cancel:
            p.locator('#tx-cancel').click();expect(dialog.locator('.formerror')).to_contain_text('Отменено')
            exact(snap('b-cancel')[1],before,label);submit(button);expect(p.locator('#tx-preview')).to_be_visible()
        p.locator('#tx-confirm').click();expect(dialog).not_to_be_visible()
        saved,after=snap(label);expected=copy.deepcopy(before['root']);mutate(expected['projects'][key],after['root']['projects'][key])
        retain(before,after,expected,label);print(label,'PASS',flush=True);return saved,after
    d={'quantity':'fixture','unit':'u','min':0,'max':100,'default':80,'nullable':True,'source':'test'}
    for t in ['Leaf/~','constructor']:
        open_types();act('typeEdit',t,dialog).click()
        dialog.locator('[data-act=addScalar][data-group=parameters]').click()
        inputs=dialog.locator('[data-scalars=parameters] input')
        for i,v in enumerate(['x','fixture','u','0','100','80',None,'test']):
            if v is None:inputs.nth(i).check()
            else:inputs.nth(i).fill(v)
        rec=copy.deepcopy(doc['moduleTypes'][t]);rec['parameters']={'x':d}
        if t=='constructor':
            dialog.locator('[data-act=addScalar][data-group=assignments]').click()
            for i,v in enumerate(['a/b','x','/parameters/x']):dialog.locator('[data-scalars=assignments] input').nth(i).fill(v)
            rec['parts']['a/b']['parameters']={'x':{'from':'/parameters/x'}}
        _,state=save_type(state,t,rec,'param-'+str(t=='constructor'))
    for i,k in enumerate(['P','Q']):
        open_types();act('instantiate','constructor',dialog).click()
        field('instanceKey').fill(k);field('tag').fill(k);field('name').fill('Device '+k)
        expect(field('slot')).to_have_value(str(1+2*i));expect(field('width')).to_have_value('2')
        if i:
            field('slot').fill('1');submit('Добавить');expect(dialog.locator('.formerror')).to_contain_text('уже занято')
            exact(snap('collision')[1],state,'collision');field('slot').fill('3')
        _,state=append(state,'Добавить','insert-'+k,lambda m,_:m['nodes'].update({k:instance(i,k)}),not i)
    open_types();act('typeEdit','Leaf/~',dialog).click();expect(dialog.locator('summary')).to_contain_text('4')
    submit('Сохранить тип');expect(dialog).not_to_be_visible();exact(snap('decl-noop')[1],state,'declaration no-op')
    open_types();act('typeEdit','constructor',dialog).click();field('width').fill('3');submit('Сохранить тип')
    expect(dialog.locator('.formerror')).to_contain_text('DIN');exact(snap('width')[1],state,'width');close()
    def occurrence(k,child=False):
        open_types();act('occurrence','/nodes/'+k,dialog).click()
        if child:act('occurrence','/nodes/'+k+'/parts/a~1b',dialog).click()
        return act('overrideValue','x',dialog)
    for k,child,value,old in [('P',False,85,80),('P',True,None,85),('Q',True,0,80)]:
        btn=occurrence(k,child);expect(btn).to_contain_text(str(old)+' u');btn.click()
        field('override').fill(json.dumps(value))
        ref='/nodes/'+k+('/parts/a~1b' if child else '')
        _,state=append(state,'Применить','override-'+k+str(child),lambda m,_:m.setdefault('overrides',{}).update({ref:{'x':value}}))
    expect(occurrence('P',True)).to_contain_text('неизвестно');close()
    expect(occurrence('Q',True)).to_contain_text('0 u');close()
    frame.locator('[data-act=boardMode][data-key=placement]').click()
    expect(frame.locator('.device[data-kind=module]')).to_have_count(2)
    frame.locator('[data-act=boardMode][data-key=wiring]').click()
    expect(frame.locator('.physicalpin')).to_have_count(2)
    for k in ['P','Q']:frame.locator('[data-pin="/nodes/'+k+'/terminals/outer"]').press('Enter')
    submit('Выбрать');field('wireName').fill('Test')
    def wire(m,actual):
        # Only the two random keys are observed. All values are independently fixed.
        lid,=actual['links'];wid,=actual['links'][lid]['wires']
        assert lid!=wid
        w={'rank':0,'name':'Test','role':'L','color':'brown','a':'outer','b':'outer','material':'Cu','mark':'','length':None,'section':None,'cable':'','core':None,'routes':{}}
        m['links'][lid]={'rank':0,'from':{'node':'P','port':'p'},'to':{'node':'Q','port':'p'},'label':'','wires':{wid:w}}
    saved,wired=append(state,'Сохранить провод','physical-wire',wire)
    expect(frame.locator('.visiblewire')).to_have_count(1)
    nav('network');expect(frame.locator('button[data-link]')).to_have_count(1)
    nav('inventory');frame.locator('button[data-node=P]').click();submit('Применить')
    expect(dialog).not_to_be_visible();exact(snap('node-noop')[1],wired,'instance no-op')
    launch(saved);exact(snap('instance-cold')[1],wired,'instance cold')
    current=wired
    for direction,target in [('undo',state),('redo',wired)]:
        p.locator('#history-'+direction).click();expect(p.locator('#tx-preview')).to_be_visible()
        p.locator('#tx-confirm').click();expect(p.locator('#launch-entry')).to_be_visible();start()
        _,after=snap('B-'+direction);retain(current,after,target['root'],direction);current=after
    shared=export(key,current,'instance-export');_,again=import_project('B/~',shared,current,'instance-import')
    select_project(key);nav('inventory');frame.locator('button[data-node=P]').click();act('deleteNode',scope=dialog).click()
    def remove(m,_):
        del m['nodes']['P'];m['nodes']['Q']['rank']=0;m['links']={}
        del m['overrides']['/nodes/P'];del m['overrides']['/nodes/P/parts/a~1b']
    _,after=append(again,'Удалить','delete-only-P',remove)
    print('M4-B Chromium instances, parameters, DIN, physical wire, no-op, cold, Undo/Redo, transfer and isolation PASS',flush=True)
    assert not errors,errors
    browser.close()
    print('M4-A actual Chromium: RED/GREEN, exact isolated native forms, dependency refusal, no-op, history, portable roundtrip PASS',flush=True)

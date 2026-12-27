"""Independent HTML parser witness for markup emitted by exact Studio renderer.
Not a Chromium run; lxml is an independent tokenizer of HTML attribute text.
"""
import json,sys
from pathlib import Path
from lxml import html
x=json.loads(Path(sys.argv[1]).read_text())
opts={}
for case in x['cases']:
    key=case['key']; value=html.fromstring(case['markup']).xpath('//option')[0].get('value')
    opts[key]=value
    print(json.dumps({'key':key,'parsed':value,'exact':key==value},ensure_ascii=True))
assert opts['A\0Z']=='A\ufffdZ'
assert opts['A\rZ']==opts['A\r\nZ']==opts['A\nZ']=='A\nZ'
assert opts['__proto__']=='__proto__' and opts['A/~Z']=='A/~Z'
actual=html.fromstring(x['actualPicker']).xpath('//option')
values=[el.get('value') for el in actual]
assert len(values)==7 and values.count('A\nZ')==3 and 'A\0Z' not in values and 'A\rZ' not in values
print('F02 CONFIRMED: 3 distinct native keys become one selectable value, NUL key altered; ordinary special names survive. Actual picker options='+str(len(values)))

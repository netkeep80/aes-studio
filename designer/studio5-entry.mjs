// S6-B: both entry and native operations share the subject gate.
import gate from './studio5-gate.cjs';
const VERSION='/*{{VERSION}}*/',STYLE='/*{{STYLE}}*/';
const own=(o,k)=>Object.hasOwn(o,k);
// Icon paths recovered verbatim from 2.2.57 designer/editor.js.
const glyphs={
  bolt:'m13 2-9 12h7l-1 8 10-13h-8z',folder:'M3 7V5h6l2 2h10v12H3z',down:'m6 9 6 6 6-6',download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',menu:'M3 6h18M3 12h18M3 18h18',
  box:'M4 3h16v18H4zM7 8h10M7 14h10M9 6v4m5-4v4m-5 2v4m5-4v4',net:'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4M5 16v-4h14v4',list:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',plus:'M12 5v14M5 12h14',house:'m2 11 10-8 10 8M5 10v11h14V10M9 21v-7h6v7',pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0zM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',arrow:'m9 5 7 7-7 7',undo:'m8 4-5 5 5 5M3 9h11a6 6 0 0 1 0 12',redo:'m16 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12',edit:'m4 16 12-12 4 4L8 20l-5 1zM13 7l4 4',
  rail:'M3 5h18M3 19h18M6 3v18m12-18v18M10 9h4v6h-4z',sliders:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 3v6m5 0v6M6 15v6',chip:'M6 5h12v14H6zM9 2v3m6-3v3M9 19v3m6-3v3M3 8h3m-3 8h3m12-8h3m-3 8h3',link:'m10 14 4-4m-6 2-2 2a3 3 0 0 0 4 5l4-4m-4-6 4-4a3 3 0 0 1 5 4l-2 2',x:'m6 6 12 12M18 6 6 18',upload:'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',file:'M5 3h9l5 5v13H5zM14 3v6h5',settings:'M4 7h16M4 17h16M8 4v6m8 4v6',info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6m0-10v.1'
};

export const readProjects=gate.readView;
export function renameOperations(view,id,name){
 if(!own(view.projects,id)||typeof name!=='string')throw Error('Некорректное переименование');
 if(view.projects[id].name===name){gate.admitProject(view.projects[id]);return []}
 const candidate={...view.projects[id],name},ops=gate.planReplacement(view,id,candidate);
 return [ops[0],{op:'replace',path:ops[1].path+'/name',value:name}]
}
export async function renameProject(db,view,id,name){
 const head=view.head,operations=renameOperations(view,id,name);
 if(await db.getHead()!==head)throw Error('Ревизия изменилась; обновите список проектов');
 if(!operations.length)return {head};
 return db.patch(operations)
}
export const {electricalProjection,electricalSegments,slideElectricalSegment}=gate;
export async function main(db,mount){
 const el=(tag,id,text)=>{const n=document.createElement(tag);if(id)n.id=id;if(text!==undefined)n.textContent=text;return n};
 const heading=el('h1',null,'AES Studio '+VERSION);
 function uiIcon(k){const n=document.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');n.setAttribute('fill','none');n.setAttribute('stroke','currentColor');n.setAttribute('stroke-width','1.7');n.setAttribute('stroke-linecap','round');n.setAttribute('stroke-linejoin','round');const path=document.createElementNS(n.namespaceURI,'path');path.setAttribute('d',glyphs[k]);n.append(path);return n}
 const withIcon=(n,k)=>{n.prepend(uiIcon(k));return n};
 const about=el('button','studio-about','О Studio'),aboutDialog=el('dialog','studio-about-dialog'),aboutClose=el('button','studio-about-close','Закрыть');
 aboutDialog.append(el('h2',null,'AES Studio '+VERSION),el('p',null,'HTML_DBMS/5 · единственный целевой редактор'),aboutClose);
 about.onclick=()=>aboutDialog.showModal();aboutClose.onclick=()=>aboutDialog.close();
 const label=el('label',null,'Проект (имя и идентификатор) '),select=el('select','studio-project');label.htmlFor=select.id;
 const nameLabel=el('label',null,'Название проекта '),name=el('input','studio-name');nameLabel.htmlFor=name.id;
 const rename=el('button','studio-rename','Переименовать'),discard=el('button','studio-discard','Отменить правку'),refresh=el('button','studio-refresh','Обновить список');
 const actions=el('fieldset'),legend=el('legend',null,'Управление проектами'),idLabel=el('label',null,'Новый идентификатор '),newId=el('input','studio-new-id'),newNameLabel=el('label',null,'Название нового проекта '),newName=el('input','studio-new-name');
 idLabel.htmlFor=newId.id;newNameLabel.htmlFor=newName.id;
 const create=el('button','studio-create','Создать пустой проект'),copy=el('button','studio-copy','Копировать выбранный проект'),remove=el('button','studio-remove','Удалить выбранный проект');
 actions.append(legend,idLabel,newId,newNameLabel,newName,create,copy,remove);
 const transfer=el('fieldset'),transferTitle=el('legend',null,'Перенос проекта JSON');
 const exportButton=el('button','studio-export','Экспортировать выбранный проект в JSON'),exportInfo=el('p',null,'Имя файла: project.json. Перед скачиванием HTML_DBMS покажет содержимое для подтверждения.');
 const fileLabel=el('label',null,'Файл проекта JSON '),file=el('input','studio-import-file');file.type='file';file.accept='.json,application/json';fileLabel.htmlFor=file.id;
 const importInfo=el('p','studio-import-info','Файл не выбран'),targetLabel=el('label',null,'Идентификатор импортируемого проекта '),importId=el('input','studio-import-id');targetLabel.htmlFor=importId.id;
 const importButton=el('button','studio-import','Импортировать проект'),cancelImport=el('button','studio-import-cancel','Отменить импорт');
 transfer.append(transferTitle,exportButton,exportInfo,el('br'),fileLabel,file,importInfo,targetLabel,importId,importButton,cancelImport);
 const scheme=el('section','studio-scheme'),schemeTitle=el('h2',null,'Электрическая схема'),schemeNote=el('p',null,'Выберите два порта. Линии показывают электрические намерения, а не физические проводники. Положение условное. Выберите связь и её сегмент. Перетаскивайте маркер перпендикулярно сегменту или перемещайте аппарат. Цвет линии — графическое предпочтение, не маркировка жилы. Раскладка и цвета редактируются в одном черновике. Сохраните или отмените правку перед переходом к другим операциям.');
 const diagramHost=el('div','studio-diagram-host'),diagram=document.createElementNS('http://www.w3.org/2000/svg','svg');
 diagram.id='studio-diagram';diagram.setAttribute('role','group');diagram.setAttribute('aria-label','Электрические намерения проекта');diagramHost.append(diagram);
 const connectionLabel=el('label',null,'Идентификатор новой связи '),connectionId=el('input','studio-connection-id');connectionLabel.htmlFor=connectionId.id;
 const graphAdd=el('button','studio-connection-add','Создать электрическую связь'),graphClear=el('button','studio-port-clear','Снять выбор портов'),graphSelection=el('p','studio-port-selection','Порты не выбраны');
 graphSelection.setAttribute('aria-live','polite');scheme.append(schemeTitle,schemeNote,diagramHost,graphSelection,connectionLabel,connectionId,graphAdd,graphClear);
 const nodeTools=el('fieldset'),nodeLegend=el('legend',null,'Аппараты и связи');
 const nodeTypeLabel=el('label',null,'Локальный тип '),nodeType=el('select','studio-node-type'),nodeIdLabel=el('label',null,'Ключ аппарата '),nodeId=el('input','studio-node-id');
 nodeTypeLabel.htmlFor=nodeType.id;nodeIdLabel.htmlFor=nodeId.id;
 const nodeAdd=el('button','studio-node-add','Добавить аппарат'),nodeRemove=el('button','studio-node-remove','Удалить выбранный аппарат'),nodeSelection=el('p','studio-node-selection','Аппарат не выбран');
 const edgeLabel=el('label',null,'Электрическая связь '),edgeSelect=el('select','studio-edge-select'),edgeRemove=el('button','studio-edge-remove','Удалить выбранную связь');
 edgeLabel.htmlFor=edgeSelect.id;nodeSelection.setAttribute('aria-live','polite');
 nodeTools.append(nodeLegend,nodeTypeLabel,nodeType,nodeIdLabel,nodeId,nodeAdd,nodeSelection,nodeRemove,el('br'),edgeLabel,edgeSelect,edgeRemove,el('p',null,'Удаление не удаляет зависимости автоматически. Аппарат с обязательным начальным состоянием требует составной правки.'));
 const colorLabel=el('label',null,'Цвет линии '),colorInput=el('input','studio-connection-color'),colorAuto=el('button','studio-connection-auto','Автоцвет');
 colorLabel.htmlFor=colorInput.id;colorInput.type='color';
 const colorMode=el('span','studio-connection-color-mode','Автоматический цвет');
 const segmentLabel=el('label',null,'Сегмент связи '),segmentSelect=el('select','studio-segment-select');
 segmentLabel.htmlFor=segmentSelect.id;
 const layoutSave=el('button','studio-layout-save','Сохранить раскладку'),layoutDiscard=el('button','studio-layout-discard','Отменить правку раскладки');
 const layoutArrange=el('button','studio-layout-arrange','Авторасстановка'),layoutDensity=el('select','studio-layout-density'),layoutReset=el('button','studio-layout-reset','Сбросить раскладку'),layoutStatus=el('p','studio-layout-status','Автоматическая раскладка');
 layoutStatus.setAttribute('role','status');scheme.append(nodeTools,colorLabel,colorInput,colorAuto,colorMode,el('br'),segmentLabel,segmentSelect,layoutSave,layoutDiscard,layoutReset,layoutStatus);
 diagram.style.touchAction='none';
 const physicalView=el('section','studio-physical'),physicalTitle=el('h2',null,'Конструктор щита');
 const boardLabel=el('label',null,'Щит '),boardSelect=el('select','studio-board'),boardInfo=el('p','studio-board-info'),boardList=el('ul','studio-board-list');
 boardLabel.htmlFor=boardSelect.id;boardInfo.setAttribute('role','status');
 const boardSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 boardSvg.id='studio-board-svg';boardSvg.setAttribute('role','img');boardSvg.setAttribute('aria-label','Локальная проекция щита XY');boardSvg.setAttribute('viewBox','0 0 640 460');boardSvg.setAttribute('width','640');boardSvg.style.maxWidth='100%';
 const mountTools=el('fieldset'),mountLegend=el('legend',null,'Размещение оборудования');
 const mountLabel=el('label',null,'Аппарат '),mountSelect=el('select','studio-mount-node'),railLabel=el('label',null,'Целевая рейка '),railSelect=el('select','studio-mount-rail'),offsetLabel=el('label',null,'Смещение вдоль рейки, мкм '),mountOffset=el('input','studio-mount-offset'),mountApply=el('button','studio-mount-apply','Применить размещение'),mountInfo=el('p','studio-mount-info');
 mountLabel.htmlFor=mountSelect.id;railLabel.htmlFor=railSelect.id;offsetLabel.htmlFor=mountOffset.id;mountOffset.type='number';mountOffset.min='0';mountOffset.step='1';mountInfo.setAttribute('role','status');
 boardSvg.style.touchAction='none';
 const mountDiscard=el('button','studio-mount-discard','Отменить монтажный черновик');let mountDirty=false;
 const mountMode=el('select','studio-mount-mode'),mountNewNode=el('select','studio-mount-new-node'),mountKind=el('select','studio-mount-kind'),mountBoard=el('select','studio-mount-board'),mountOrigin=el('input','studio-mount-origin'),mountRemove=el('button','studio-mount-remove','Снять с монтажа');
 mountOrigin.placeholder='X, Y, Z';
 // The shared option/label helpers are initialized below, before assembly.
 const structure=el('details','studio-structure'),structureTitle=el('summary',null,'Корпуса и монтажные рейки');
 const structureForm=el('fieldset'),structureLegend=el('legend',null,'Несущая конструкция');
 const structureMode=el('select','studio-structure-mode'),structureKind=el('select','studio-structure-kind'),structureExisting=el('select','studio-structure-existing'),structureKey=el('input','studio-structure-key'),structureParent=el('select','studio-structure-parent');
 const structureOrigin=el('input','studio-structure-origin'),structureSize=el('input','studio-structure-size'),structureApply=el('button','studio-structure-apply','Применить конструкцию'),structureInfo=el('p','studio-structure-info');
 const labelled=(text,n)=>{const label=el('label',null,text+' ');label.htmlFor=n.id;return label};
 const option=(value,text=value)=>{const n=el('option',null,text);n.value=value;return n};
 mountMode.append(option('edit','Изменить'),option('create','Первичное размещение'));
 mountKind.append(option('rail','На рейке'),option('free','Свободное'));
 const mountExistingRow=el('span'),mountNewRow=el('span'),mountRailRow=el('span'),mountFreeRow=el('span');
 mountExistingRow.append(mountLabel,mountSelect);
 mountNewRow.append(labelled('Аппарат без размещения',mountNewNode),mountNewNode);
 mountRailRow.append(railLabel,railSelect,offsetLabel,mountOffset);
 mountFreeRow.append(labelled('Целевой щит',mountBoard),mountBoard,labelled('Начало XYZ, мкм',mountOrigin),mountOrigin);
 mountTools.append(mountLegend,labelled('Операция',mountMode),mountMode,mountExistingRow,mountNewRow,el('br'),labelled('Вид монтажа',mountKind),mountKind,mountRailRow,mountFreeRow,mountApply,mountRemove,mountDiscard,mountInfo,el('p',null,'Перетаскивание: X вдоль рейки, XY при свободном монтаже; Z сохраняется. Перенос на другой щит: перетащите аппарат на его название в навигаторе, затем задайте позицию. Запись — после применения и подтверждения. Снятие не удаляет аппарат. Пути, потерявшие привязку к клеммам или пересекающие новый объём аппарата, перестраиваются общим маршрутизатором в той же подтверждаемой операции. Заявленные длины не изменяются. Если корректная трасса невозможна, операция отклоняется. UNKNOWN не является допуском.'));
 structureMode.append(option('create','Создать'),option('edit','Редактировать'));
 for(const [k,t] of [['building','Здание'],['room','Помещение'],['board','Щит'],['rail','Рейка']])structureKind.append(option(k,t));
 structureOrigin.placeholder='X, Y, Z';structureSize.placeholder='Ширина, высота, глубина / длина';
 structureInfo.setAttribute('role','status');
 structureForm.append(structureLegend,labelled('Операция',structureMode),structureMode,labelled('Вид',structureKind),structureKind,labelled('Существующий объект',structureExisting),structureExisting,el('br'),labelled('Ключ',structureKey),structureKey,labelled('Родитель',structureParent),structureParent,el('br'),labelled('Начало, мкм',structureOrigin),structureOrigin,labelled('Размеры / длина, мкм',structureSize),structureSize,structureApply,structureInfo);
 structure.append(structureTitle,structureForm,el('p',null,'Три целых числа через запятую, для рейки — одна длина. Ключ и родитель при редактировании сохраняются. Новые известные нарушения геометрии отклоняются; UNKNOWN не является допуском.'));
 const routeTools=el('details','studio-wire-routes'),routeTitle=el('summary',null,'Физические трассы проводников и кабелей');
 const routeSelect=el('select','studio-wire-route'),routePoints=el('textarea','studio-wire-points'),routeAuto=el('button','studio-wire-auto','Автоматический кандидат'),routeApply=el('button','studio-wire-apply','Применить трассу'),routeInfo=el('p','studio-wire-info');
 routePoints.rows=4;routePoints.cols=36;routePoints.placeholder='X, Y, Z — одна точка в строке';
 routeInfo.setAttribute('role','status');
 const routeKind=el('select','studio-route-kind');routeKind.append(option('wire','Проводник'),option('cable','Кабель (оболочка)'));
 routeTools.append(routeTitle,labelled('Вид',routeKind),routeKind,labelled('Физический объект',routeSelect),routeSelect,el('br'),labelled('Вершины, мм',routePoints),routePoints,el('br'),routeAuto,routeApply,routeInfo,el('p',null,'Осевые сегменты XYZ. Штриховая линия — черновик; внутренние сегменты XY можно перетаскивать за линию. Известные объёмы аппаратов обходятся без технологического зазора; UNKNOWN не является допуском. Радиусы изгиба и монтажная доступность не проверяются. Длина и электрические концы не переписываются. Для кабеля первая и последняя точки черновика — выбранные пользователем концы оболочки, не клеммы жил.'));
 const markTools=el('details','studio-markings'),markTitle=el('summary',null,'Физическая цветовая маркировка');
 const markSelect=el('select','studio-mark-target'),markRole=el('select','studio-mark-role'),markColor=el('select','studio-mark-color');
 const markAuto=el('button','studio-mark-auto','Автоцвет по роли'),markApply=el('button','studio-mark-apply','Применить маркировку'),markRemove=el('button','studio-mark-remove','Снять маркировку'),markInfo=el('p','studio-mark-info'),markList=el('ul','studio-mark-list');
 const roleNames={L:'Фаза L',L1:'Фаза L1',L2:'Фаза L2',L3:'Фаза L3',N:'Нейтраль N',PE:'Защитный PE',plus:'DC +',minus:'DC −',signal:'Сигнал',other:'Другое'};
 markRole.append(option('','Неизвестна'),...Object.keys(gate.markingRoles).map(k=>option(k,roleNames[k])));
 markInfo.setAttribute('role','status');
 markTools.append(markTitle,labelled('Провод / жила',markSelect),markSelect,labelled('Проектная роль',markRole),markRole,labelled('Цвет',markColor),markColor,markAuto,markApply,markRemove,markInfo,el('p',null,'Роль задаётся явно. Автоцвет — проектное правило, не проверка фактической электрической функции или нормативного соответствия. Неизвестная маркировка не получает физический цвет автоматически.'),markList);
 const physicalScope=el('select','studio-physical-scope'),ownerSelect=el('select','studio-route-owner'),ownerLabel=labelled('Вхождение владельца',ownerSelect);
 const placeSelect=el('select','studio-route-place'),placeLabel=labelled('Помещение / здание',placeSelect);
 placeLabel.hidden=placeSelect.hidden=true;
 physicalScope.append(option('board','Щит'),option('owner','Внутренние трассы аппарата'),option('common','Помещение / здание'));
 ownerLabel.hidden=ownerSelect.hidden=true;
 physicalView.append(physicalTitle,labelled('Система координат',physicalScope),physicalScope,boardLabel,boardSelect,ownerLabel,ownerSelect,placeLabel,placeSelect,boardInfo,boardSvg,mountTools,boardList,structure,routeTools,markTools);
 const globalView=el('section','studio-global'),globalTitle=el('h2',null,'Сеть физических связей'),globalScale=el('select','studio-global-scale'),globalGroup=el('select','studio-global-group'),globalBundle=el('select','studio-global-bundle'),globalOpen=el('button','studio-global-open','Открыть физическое место'),globalInfo=el('p','studio-global-info'),globalList=el('ul','studio-global-members');
 globalScale.append(option('board','Щиты и ближайшие места'),option('building','Здания'));
 const globalHost=el('div','studio-global-host'),globalSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 globalSvg.id='studio-global-svg';globalSvg.setAttribute('role','group');globalSvg.setAttribute('aria-label','Условная глобальная проекция физических связей');globalHost.append(globalSvg);
 globalInfo.setAttribute('role','status');
 const globalMode=el('select','studio-global-mode'),globalCoarse=el('div','studio-global-coarse'),detailPanel=el('div','studio-detail-network');
 globalMode.append(option('aggregate','Крупноузловая схема'),option('detail','Детальная сеть'));
 const detailSave=el('button','studio-detail-save','Сохранить раскладку и шины'),detailDiscard=el('button','studio-detail-discard','Отменить черновик'),busSelect=el('select','studio-detail-bus'),busId=el('input','studio-detail-bus-id'),busMembers=el('select','studio-detail-bus-members'),busApply=el('button','studio-detail-bus-apply','Задать состав шины'),busRemove=el('button','studio-detail-bus-remove','Удалить шину'),busTools=el('details','studio-detail-bus-tools');
 busMembers.multiple=true;busMembers.size=6;busTools.append(el('summary',null,'Визуальные агрегирующие шины'),el('p',null,'Шина — только визуальный индекс проводников. Нет общего электрического контакта. Выберите несколько полных проводников; состав применяется к черновику.'),labelled('Шина',busSelect),busSelect,labelled('Ключ шины',busId),busId,labelled('Состав (множественный выбор)',busMembers),busMembers,busApply,busRemove);
 const detailArrange=el('button','studio-detail-arrange','Авторасстановка'),detailLayout=el('select','studio-detail-layout'),detailReset=el('button','studio-detail-reset','Сбросить раскладку (черновик)'),detailTerminal=el('select','studio-detail-terminal'),detailWire=el('select','studio-detail-wire'),detailInfo=el('p','studio-detail-info'),detailStatus=el('p','studio-detail-status'),detailList=el('ul','studio-detail-members');
 detailLayout.append(option('vertical','Вертикальная группировка'),option('free','Свободная раскладка'));
 const detailHost=el('div','studio-detail-host'),detailSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 detailSvg.id='studio-detail-svg';detailSvg.setAttribute('role','group');detailSvg.setAttribute('aria-label','Физические клеммы и проводники');detailSvg.style.touchAction='none';detailHost.append(detailSvg);
 detailInfo.setAttribute('role','status');detailStatus.setAttribute('role','status');
 globalCoarse.append(globalHost,labelled('Группа',globalGroup),globalGroup,globalOpen,labelled('Пучок',globalBundle),globalBundle,globalInfo,globalList);
 detailPanel.append(el('p',null,'Показаны физические клеммы точных вхождений, не логические порты. Свободные и неполные проводники сохраняют адрес; незаданные концы не дорисовываются. В свободном режиме перемещение и состав визуальных шин образуют черновик. Сохраните или явно отмените его; вертикальная группировка не использует сохранённые координаты.'),labelled('Раскладка',detailLayout),detailLayout,detailReset,detailSave,detailDiscard,busTools,detailHost,labelled('Клемма',detailTerminal),detailTerminal,labelled('Проводник / жила',detailWire),detailWire,detailInfo,detailStatus,detailList);
 detailPanel.hidden=true;
 globalView.append(globalTitle,el('p',null,'Группы — физические места, не электрические шины. Пучки показывают отдельные провода и жилы; свободные и неполные проводники перечислены отдельно. Условные координаты не являются трассами.'),labelled('Представление',globalMode),globalMode,labelled('Масштаб',globalScale),globalScale,globalCoarse,detailPanel);
 const status=el('p','studio-status'),details=el('details'),summary=el('summary',null,'Документ выбранного проекта'),data=el('pre','studio-document');
 const editor=el('details'),editorTitle=el('summary',null,'Составная правка JSON'),raw=el('textarea','studio-edit-text'),apply=el('button','studio-apply-json','Проверить и применить JSON');
 raw.rows=16;raw.cols=72;raw.setAttribute('aria-label','JSON выбранного проекта');editor.append(editorTitle,raw,el('br'),apply);
 status.setAttribute('role','status');details.append(summary,data);
 const style=el('style',null,STYLE),shell=el('div','studio-shell'),top=el('header','studio-top'),brand=el('div','studio-brand'),bar=el('div','studio-bar'),work=el('main','studio-workspace'),body=el('div','studio-body'),side=el('aside','studio-side'),boardNav=el('div','studio-board-nav'),navButtons=new Map(),occurrenceNav=el('section','studio-occurrence-nav'),occurrenceTree=el('div','studio-occurrence-tree');
 const menuButton=el('button','studio-menu','☰');menuButton.setAttribute('aria-label','Развернуть навигацию');menuButton.setAttribute('aria-expanded','false');
 menuButton.onclick=()=>{const open=side.classList.toggle('expanded');menuButton.setAttribute('aria-expanded',String(open))};
 const inspector=(id,title)=>{const a=el('aside',id);a.className='studio-inspector';const head=el('div');head.className='panelhead';head.append(withIcon(el('h3',null,title),'sliders'));a.append(head);return a};
 const drawing=(host,svgNode,id)=>{
  const panel=el('div',id),tools=el('div'),wide=el('button',id+'-wide','Развернуть полотно'),minus=el('button',id+'-out','−'),plus=el('button',id+'-in','+'),fit=el('button',id+'-fit','Вписать'),fitWidth=el('button',id+'-fit-width','По ширине'),actual=el('button',id+'-actual','1:1'),percent=el('span',id+'-percent','100%');
  panel.className='studio-drawing';tools.className='studio-drawing-tools panelhead';minus.setAttribute('aria-label','Уменьшить масштаб');plus.setAttribute('aria-label','Увеличить масштаб');
  let zoom=1,autoFit=svgNode===boardSvg;
   function scale(value){const box=svgNode.viewBox.baseVal;if(!box.width||!box.height)return;zoom=Math.max(.1,Math.min(4,value));svgNode.style.width=box.width*zoom+'px';svgNode.style.height=box.height*zoom+'px';svgNode.style.maxWidth='none';percent.textContent=Math.round(zoom*100)+'%'}
  function fitCanvas(){const box=svgNode.viewBox.baseVal;if(box.width&&box.height&&host.clientWidth&&host.clientHeight)scale(Math.min(svgNode===boardSvg?4:1,(host.clientWidth-8)/box.width,(host.clientHeight-8)/box.height))}
  minus.onclick=()=>{autoFit=false;scale(zoom/1.2)};plus.onclick=()=>{autoFit=false;scale(zoom*1.2)};actual.onclick=()=>{autoFit=false;scale(1)};
  fit.onclick=()=>{autoFit=svgNode===boardSvg;fitCanvas()};
  fitWidth.onclick=()=>{autoFit=false;const box=svgNode.viewBox.baseVal;if(box.width)scale((host.clientWidth-8)/box.width)};
  // Auto-fit follows the actual available viewport, not the physical geometry.
  const observer=new MutationObserver(()=>autoFit?fitCanvas():scale(zoom));observer.observe(svgNode,{attributes:true,attributeFilter:['viewBox','data-board-view']});
  if(svgNode===boardSvg)new ResizeObserver(()=>{if(autoFit&&!mountDrag&&!routeDrag)fitCanvas()}).observe(host);
  wide.setAttribute('aria-pressed','false');
  wide.onclick=()=>{const active=panel.parentElement.classList.toggle('studio-wide');wide.setAttribute('aria-pressed',String(active));wide.textContent=active?'Вернуть инспектор':'Развернуть полотно'};
  const caption=withIcon(el('strong',null,svgNode===boardSvg?'Проводка щита':svgNode===globalSvg?'План объектов':svgNode===detailSvg?'Схема связей':'Электрическая схема'),svgNode===boardSvg?'rail':'net');caption.className='drawing-caption';
  tools.append(caption,fit,fitWidth,minus,percent,plus,actual,wide);if(svgNode===diagram)tools.append(layoutDensity,layoutArrange);panel.append(tools,host);return panel
 };
 const sheet=(parent,canvas,inspect)=>{const row=el('div');row.className='studio-sheet';row.append(canvas,inspect);parent.append(row)};
 const hint=(target,paragraph)=>{const box=el('details');box.className='studio-help';box.append(el('summary',null,'Как работать'),paragraph);target.append(box)};
 layoutDensity.append(option('428','Обычные карточки'),option('224','Компактные карточки'));
 layoutDensity.setAttribute('aria-label','Ширина карточек');
 const schemeInspect=inspector('studio-scheme-inspector','Аппараты и связи');
 schemeInspect.append(graphSelection,connectionLabel,connectionId,graphAdd,graphClear,nodeTools,colorLabel,colorInput,colorAuto,colorMode,segmentLabel,segmentSelect,layoutSave,layoutDiscard,layoutReset,layoutStatus);
 scheme.replaceChildren(schemeTitle);sheet(scheme,drawing(diagramHost,diagram,'studio-electrical-canvas'),schemeInspect);hint(scheme,schemeNote);
 const physicalInspect=inspector('studio-physical-inspector','Инспектор'),boardHost=el('div','studio-board-host');
 boardHost.className='studio-canvas';boardHost.append(boardSvg);
 const wireCreate=el('details','studio-wire-create'),wireCreateKey=el('input','studio-wire-create-key'),wireCreateType=el('select','studio-wire-create-type'),wireCreateLength=el('input','studio-wire-create-length'),wireCreateTerminal=el('select','studio-wire-create-terminal'),wirePick=el('button','studio-wire-pick','Выбрать клемму'),wirePreviewButton=el('button','studio-wire-create-preview','Построить трассу'),wireCreateApply=el('button','studio-wire-create-apply','Создать провод'),wireCreateCancel=el('button','studio-wire-create-cancel','Очистить выбор'),wireCreateInfo=el('p','studio-wire-create-info');
 wireCreateLength.type='number';wireCreateLength.min='0';wireCreateLength.step='any';wireCreateLength.placeholder='Неизвестна';
 wireCreateInfo.setAttribute('role','status');
 const wireWayMode=el('input','studio-wire-way-mode'),wireDepth=el('input','studio-wire-depth'),wireUndo=el('button','studio-wire-way-undo','Убрать последнюю точку'),wireWayInfo=el('p','studio-wire-way-info');wireWayMode.type='checkbox';wireDepth.type='number';wireDepth.min='0';wireDepth.step='1';wireDepth.placeholder='Указать явно';const wireWayLabel=el('label');wireWayLabel.append(wireWayMode,document.createTextNode(' Прокладка курсором (клик фиксирует точку)'));
 const wireCreateTitle=el('summary',null,'Новый провод'),wireTypeScope=el('input','studio-wire-type-scope'),wireTypeScopeLabel=el('label');wireTypeScope.type='checkbox';wireTypeScopeLabel.append(wireTypeScope,document.createTextNode(' Изменить тип во всех его вхождениях'));
 wireCreate.append(wireCreateTitle,el('p',null,'Выберите две клеммы на полотне или по точному адресу в списке. Трасса не задаёт заявленную длину.'),wireTypeScopeLabel,labelled('Клемма',wireCreateTerminal),wireCreateTerminal,wirePick,labelled('Ключ провода',wireCreateKey),wireCreateKey,labelled('Тип проводника',wireCreateType),wireCreateType,labelled('Длина, м',wireCreateLength),wireCreateLength,wirePreviewButton,wireWayLabel,labelled('Глубина точки, мм',wireDepth),wireDepth,wireUndo,wireWayInfo,wireCreateApply,wireCreateCancel,wireCreateInfo);
 const cableCreate=el('details','studio-cable-create'),cableEditMode=el('select','studio-cable-edit-mode'),cableExisting=el('select','studio-cable-existing'),cableScope=el('input','studio-cable-type-scope'),cableScopeLabel=el('label'),cableKey=el('input','studio-cable-create-key'),cableType=el('select','studio-cable-create-type'),cableLength=el('input','studio-cable-create-length'),cableStart=el('input','studio-cable-create-start'),cableEnd=el('input','studio-cable-create-end'),cableCores=el('div','studio-cable-create-cores'),cablePreview=el('button','studio-cable-create-preview','Построить оболочку'),cableApply=el('button','studio-cable-create-apply','Создать кабель'),cableCancel=el('button','studio-cable-create-cancel','Отменить черновик'),cableInfo=el('p','studio-cable-create-info');
 cableEditMode.append(option('create','Создать'),option('edit','Изменить назначения'));cableScope.type='checkbox';cableScopeLabel.append(cableScope,document.createTextNode(' Изменить определение типа во всех его вхождениях'));
 cableLength.type='number';cableLength.min='0';cableLength.step='any';cableLength.placeholder='Неизвестна';cableStart.placeholder=cableEnd.placeholder='X, Y, Z';
 cableCreate.append(el('summary',null,'Кабели и назначения жил'),labelled('Операция',cableEditMode),cableEditMode,labelled('Существующий кабель',cableExisting),cableExisting,cableScopeLabel,el('p',null,'Концы оболочки задаются отдельно от электрических концов жил. Обе неназначенные клеммы означают свободную жилу.'),labelled('Ключ кабеля',cableKey),cableKey,labelled('Тип кабеля',cableType),cableType,labelled('Заявленная длина, м',cableLength),cableLength,cableCores,labelled('Начало оболочки XYZ, мм',cableStart),cableStart,labelled('Конец оболочки XYZ, мм',cableEnd),cableEnd,cablePreview,cableApply,cableCancel,cableInfo);
 const deviceInspect=el('section','studio-device-inspect'),wiringSelection=el('section','studio-wiring-selection');
 wiringSelection.hidden=true;physicalInspect.append(deviceInspect,wiringSelection);
 const physicalOperations=el('section','studio-physical-operations');physicalOperations.className='studio-records';
 physicalOperations.append(withIcon(el('h3',null,'Монтаж и проводка'),'rail'),mountTools,wireCreate,cableCreate,structure,routeTools,markTools);physicalInspect.append(physicalOperations);
 const physicalActions=el('div');physicalActions.className='insbuttons';
 const jumpTo=(n)=>{if(n.tagName==='DETAILS')n.open=true;n.scrollIntoView({block:'nearest'});const field=n.querySelector('input:not(:disabled),select:not(:disabled),button:not(:disabled)');field?.focus({preventScroll:true})};
 const boardProperties=withIcon(el('button',null,'Щит'),'settings'),boardAdd=withIcon(el('button',null,'Устройство'),'plus');
 boardProperties.onclick=()=>jumpTo(structure);boardAdd.onclick=()=>{if(!busy&&!pending()){setBoardMode('placement')}if(!mountMode.disabled&&!mountDirty){mountMode.value='create';mountChoice()}jumpTo(mountTools)};
 boardAdd.className='primary';physicalActions.append(boardProperties,boardAdd);
 const physicalBar=el('div');physicalBar.className='studio-section-tools';
 let boardViewMode='wiring';
 const boardTabs=el('div');boardTabs.className='segmented';
 const boardTabsByMode=new Map();
 function updateBoardView(){
  const compact=physicalScope.value==='board'&&boardViewMode==='wiring';
  boardSvg.dataset.boardView=compact?'wiring':'placement';
  boardSvg.setAttribute('preserveAspectRatio','xMidYMid meet');
  boardSvg.setAttribute('aria-label',compact?'Условная схема проводки, не физические координаты':'Физическая проекция XY');
  boardTabs.hidden=focusWires.hidden=physicalScope.value!=='board';
  for(const [mode,b] of boardTabsByMode)b.setAttribute('aria-pressed',String(mode===boardViewMode));
 }
 for(const [mode,title] of [['wiring','Проводка'],['placement','Масштабная компоновка']]){
  const b=el('button',null,title);b.setAttribute('data-board-view-mode',mode);
  b.title=mode==='wiring'?'Условная схема реальных проводников и внешних отводов; экранные линии не являются трассами':'Пропорциональная проекция XY и физические трассы';
  b.onclick=()=>setBoardMode(mode);
  boardTabsByMode.set(mode,b);boardTabs.append(b)
 }
 const focusWires=el('button','studio-focus-wires','Акцент связей');
 focusWires.title='Приглушить несвязанные с выбранным аппаратом трассы; все проводники остаются на полотне';
 focusWires.setAttribute('aria-pressed','true');boardSvg.dataset.focusWires='true';
 focusWires.onclick=()=>{const active=focusWires.getAttribute('aria-pressed')!=='true';focusWires.setAttribute('aria-pressed',String(active));boardSvg.dataset.focusWires=String(active)};
 physicalBar.append(boardTabs,focusWires,labelled('Область',physicalScope),physicalScope,boardLabel,boardSelect,ownerLabel,ownerSelect,placeLabel,placeSelect);
 physicalView.replaceChildren(physicalTitle,physicalActions,boardInfo,physicalBar);sheet(physicalView,drawing(boardHost,boardSvg,'studio-board-canvas'),physicalInspect);
 const physicalData=el('section');physicalData.className='studio-records';physicalData.append(el('h3',null,'Состав и диагностика'),boardList);physicalView.append(physicalData);
 const coarseInspect=inspector('studio-global-inspector','Выбранная группа или пучок');
 coarseInspect.append(labelled('Группа',globalGroup),globalGroup,globalOpen,labelled('Пучок',globalBundle),globalBundle,globalInfo);
 globalCoarse.replaceChildren();sheet(globalCoarse,drawing(globalHost,globalSvg,'studio-global-canvas'),coarseInspect);globalCoarse.append(globalList);
 const detailInspect=inspector('studio-detail-inspector','Клеммы и проводники');
 detailInspect.append(detailArrange,labelled('Раскладка',detailLayout),detailLayout,detailReset,detailSave,detailDiscard,busTools,labelled('Клемма',detailTerminal),detailTerminal,labelled('Проводник / жила',detailWire),detailWire,detailInfo,detailStatus);
 const detailHelp=detailPanel.firstElementChild;
 detailPanel.replaceChildren();sheet(detailPanel,drawing(detailHost,detailSvg,'studio-detail-canvas'),detailInspect);detailPanel.append(detailList);hint(detailPanel,detailHelp);
 const globalHelp=globalView.children[1],globalBar=el('div');globalBar.className='studio-section-tools';globalBar.append(labelled('Представление',globalMode),globalMode,labelled('Масштаб',globalScale),globalScale);
 globalView.replaceChildren(globalTitle,globalBar,globalCoarse,detailPanel);hint(globalView,globalHelp);
 const libraryEdit=el('details','studio-library-edit'),libraryEditKind=el('select','studio-library-edit-kind'),libraryEditMode=el('select','studio-library-edit-mode'),libraryEditExisting=el('select','studio-library-edit-existing'),libraryEditKey=el('input','studio-library-edit-key'),libraryEditText=el('textarea','studio-library-edit-text'),libraryForm=el('div','studio-library-form'),libraryFormRefresh=el('button','studio-library-form-refresh','Показать поля из JSON'),libraryEditApply=el('button','studio-library-edit-apply','Применить к каталогу'),libraryEditCancel=el('button','studio-library-edit-cancel','Отменить правку');
 let libraryEditDirty=false;
 libraryEditKind.append(...[['moduleTypes','Аппараты'],['conductorTypes','Проводники'],['cableTypes','Кабели'],['profiles','Профили'],['sources','Источники']].map(([k,t])=>option(k,t)));
 libraryEditMode.append(option('edit','Изменить'),option('create','Создать'),option('remove','Удалить'));
 libraryEditText.rows=12;libraryEdit.append(el('summary',null,'Редактор общего каталога'),el('p',null,'Изменения не распространяются на уже включённые определения проектов. Ссылки проверяются по всему каталогу.'),labelled('Группа',libraryEditKind),libraryEditKind,labelled('Операция',libraryEditMode),libraryEditMode,labelled('Определение',libraryEditExisting),libraryEditExisting,labelled('Ключ',libraryEditKey),libraryEditKey,libraryForm,libraryFormRefresh,labelled('Определение JSON',libraryEditText),libraryEditText,libraryEditApply,libraryEditCancel);
 const libraryPanel=el('section','studio-library-panel'),libraryKind=el('select','studio-library-kind'),libraryType=el('select','studio-library-type'),libraryKey=el('input','studio-library-key'),libraryInitial=el('textarea','studio-library-initial'),libraryLength=el('input','studio-library-length'),libraryAdd=el('button','studio-library-add','Включить в проект'),libraryDefinition=el('pre','studio-library-definition'),libraryInfo=el('p','studio-library-info'),libraryFields=el('fieldset');
 libraryKind.append(option('moduleTypes','Аппараты'),option('cableTypes','Кабели'));libraryLength.type='number';libraryLength.min='0';libraryLength.step='any';libraryLength.placeholder='Неизвестна';libraryInitial.rows=5;libraryInitial.placeholder='Для поведенческих аппаратов: объект initial выбранного вхождения';
 const libraryInitialLabel=labelled('Начальное состояние (JSON, если требуется)',libraryInitial),libraryLengthLabel=labelled('Заявленная длина, м',libraryLength);
 libraryFields.append(el('legend',null,'Новый экземпляр'),labelled('Группа',libraryKind),libraryKind,labelled('Шаблон',libraryType),libraryType,labelled('Ключ экземпляра',libraryKey),libraryKey,libraryInitialLabel,libraryInitial,libraryLengthLabel,libraryLength,libraryAdd,libraryInfo);
 libraryPanel.append(el('h2',null,'Библиотека оборудования'),libraryFields,el('h3',null,'Исходное определение'),libraryDefinition,libraryEdit);
 const inventoryPanel=el('section','studio-inventory-panel'),inventoryTable=el('div','studio-inventory-table'),inventoryStatus=el('p','studio-inventory-status'),inventoryTabs=el('div','studio-inventory-tabs'),inventoryTotals=el('div','studio-inventory-totals');
 let inventorySection='Аппараты';
 inventoryPanel.append(el('h2',null,'Ведомость проекта'),inventoryTotals,inventoryTabs,inventoryTable,inventoryStatus);
 function selectInventory(title){
  inventorySection=title;
  for(const n of inventoryTable.children)n.hidden=n.getAttribute('data-inventory-section')!==title;
  for(const n of inventoryTabs.children)n.setAttribute('aria-pressed',String(n.textContent===title))
 }
 for(const title of ['Аппараты','Провода','Кабели','Жилы','Сводная ведомость']){
  const b=el('button',null,title);b.setAttribute('data-inventory-tab',title);b.onclick=()=>selectInventory(title);inventoryTabs.append(b)
 }
 const calcPanel=el('section','studio-calculation-panel'),scenarioSelect=el('select','studio-scenario'),modeFields=el('div','studio-mode-fields'),calculate=el('button','studio-calculate','Рассчитать'),calcStatus=el('p','studio-calculation-status'),worldSelect=el('select','studio-calculation-world'),calcResult=el('div','studio-calculation-result');
 const calcEvidence=el('details','studio-calculation-evidence'),calcTopology=el('input','studio-calc-topology'),calcComplete=el('input','studio-calc-complete'),calcTerminalA=el('select','studio-calc-terminal-a'),calcTerminalB=el('select','studio-calc-terminal-b'),calcAddI=el('button','studio-calc-add-injection','Добавить ток'),calcAddV=el('button','studio-calc-add-voltage','Добавить напряжение'),calcObservations=el('div','studio-calc-observations'),calcParameters=el('div','studio-calc-parameters'),calcSave=el('button','studio-calc-save','Сохранить исходные данные'),calcReset=el('button','studio-calc-reset','Сбросить временные значения');
 let calcDirty=false;
 calcTopology.type=calcComplete.type='checkbox';
 const checkLabel=(control,title)=>{const label=el('label');label.append(control,document.createTextNode(' '+title));return label};
 calcEvidence.append(el('summary',null,'Исходные данные и параметры'),el('p',null,'Расчёт использует временные значения. Запись — только отдельной командой. Пустое числовое поле означает неизвестное значение, не ноль.'),checkLabel(calcTopology,'Топология полна'),checkLabel(calcComplete,'Вводы токов полны'),labelled('Клемма A',calcTerminalA),calcTerminalA,labelled('Клемма B',calcTerminalB),calcTerminalB,calcAddI,calcAddV,calcObservations,calcParameters,calcSave,calcReset);
 const modeDetails=el('details','studio-calculation-modes'),modeSummary=el('summary',null,'Состояния аппаратов');
 modeDetails.append(modeSummary,modeFields);
 const calcFields=el('fieldset');const calcBar=el('div');calcBar.className='studio-section-tools';calcBar.append(labelled('Сценарий',scenarioSelect),scenarioSelect,calculate);
 calcFields.append(el('legend',null,'Параметрический режим'),calcBar,modeDetails,calcEvidence);
 const pathPanel=el('details','studio-path-calculation'),pathTerminals=['Источник + / первый','Источник − / второй','Приёмник + / первый','Приёмник − / второй'].map((title,i)=>({title,control:el('select','studio-path-terminal-'+i)})),pathParts=el('div','studio-path-parts'),impedanceFields=el('div','studio-path-impedances'),pathBudget=el('input','studio-path-budget'),pathBudgetKind=el('select','studio-path-budget-kind'),pathRun=el('button','studio-path-run','Рассчитать падение напряжения'),pathResult=el('div','studio-path-result');
 pathBudget.type='number';pathBudget.min='0';pathBudget.step='any';pathBudget.placeholder='Неизвестен';pathBudgetKind.append(option('magnitude','Разность модулей'),option('phasor','Модуль разности координат'));
 pathPanel.append(el('summary',null,'Падение напряжения и импедансы'),el('p',null,'Сначала рассчитайте выбранный режим. Задайте прямой и обратный физические пути в порядке от источника к приёмнику. Импедансы — временные данные, не паспорт оборудования.'),...pathTerminals.flatMap(x=>[labelled(x.title,x.control),x.control]),pathParts,impedanceFields,labelled('Допустимая разность, В',pathBudget),pathBudget,labelled('Критерий',pathBudgetKind),pathBudgetKind,pathRun,pathResult);
 const coordinationPanel=el('details','studio-coordination'),coordSubject=el('select','studio-coordinate-subject'),coordNominal=el('input','studio-coordinate-nominal'),coordTrip=el('input','studio-coordinate-trip'),coordCapacity=el('input','studio-coordinate-capacity'),coordFault=el('input','studio-coordinate-fault'),coordFactor=el('input','studio-coordinate-factor'),coordFaultKind=el('select','studio-coordinate-fault-kind'),coordRun=el('button','studio-coordinate-run','Оценить согласование'),coordResult=el('div','studio-coordinate-result');
 for(const n of [coordNominal,coordTrip,coordCapacity,coordFault,coordFactor]){n.type='number';n.min='0';n.step='any';n.placeholder='Неизвестно'}
 coordFaultKind.append(option('exact','Точное значение'),option('upperBound','Верхняя граница'),option('lowerBound','Нижняя граница'));
 coordinationPanel.append(el('summary',null,'Условное согласование нагрузки и защиты'),el('p',null,'Расчёт использует нагрузку и характеристики выбранного участка из общей модели S5. Заявленные параметры аппарата и аварийный ток не являются независимой проверкой защиты.'),labelled('Проводящий участок',coordSubject),coordSubject,labelled('Номинал, А',coordNominal),coordNominal,labelled('Условный ток расцепления, А',coordTrip),coordTrip,labelled('Отключающая способность, А',coordCapacity),coordCapacity,labelled('Аварийный ток, А',coordFault),coordFault,labelled('Вид свидетельства',coordFaultKind),coordFaultKind,labelled('Коэффициент',coordFactor),coordFactor,coordRun,coordResult);
 const faultPanel=el('details','studio-fault-panel'),faultForm=el('div','studio-fault-form'),faultRun=el('button','studio-fault-run','Выполнить инженерный расчёт'),faultResult=el('div','studio-fault-result');
 faultPanel.append(el('summary',null,'Короткое замыкание, гарантии защиты и подбор'),el('p',null,'Условный расчёт по явно заданной топологии и независимым интервальным характеристикам. Не доказывает существование режима и не выдаёт заключение о безопасности.'),faultForm,faultRun,faultResult);
 const admissionPanel=el('details','studio-admission'),admissionFile=el('input','studio-admission-file'),admissionLoad=el('button','studio-admission-load','Принять независимые свидетельства'),admissionClear=el('button','studio-admission-clear','Отозвать все свидетельства'),admissionInfo=el('p','studio-admission-info');
 admissionFile.type='file';admissionFile.accept='.json,application/json';admissionInfo.setAttribute('role','status');
 admissionPanel.append(el('summary',null,'Независимый допуск характеристик'),el('p',null,'Только внешний файл от доверенного проверяющего: ключ SHA-256 → точное утверждение C1A/S5. Отпечаток проверяет связь с данными, но не подлинность документа и не компетентность проверяющего. Допуск действует лишь в текущем сеансе проекта и не экспортируется.'),labelled('Файл свидетельств',admissionFile),admissionFile,admissionLoad,admissionClear,admissionInfo);
 const calcWork=el('div','studio-calc-work'),calcMain=el('div'),calcAdvanced=el('aside'),calcObservationView=el('section','studio-observation-view');
 calcObservationView.className='studio-records';
 calcMain.append(calcObservationView,labelled('Комбинация режимов',worldSelect),worldSelect,calcResult);
 calcAdvanced.append(el('h3',null,'Инженерные проверки'),admissionPanel,pathPanel,coordinationPanel,faultPanel);
 calcWork.append(calcMain,calcAdvanced);calcPanel.append(el('h2',null,'Расчёты'),calcFields,calcStatus,calcWork);
 const nav=el('nav','studio-navigation');nav.setAttribute('aria-label','Разделы Studio');
 for(const [key,title] of [['plan','План объектов'],['physical','Конструктор щита'],['network','Сеть связей'],['scheme','Электрическая схема'],['calculation','Расчёты'],['inventory','Ведомость'],['library','Библиотека'],['project','Проекты'],['json','JSON проекта']]){
  const button=withIcon(el('button','studio-nav-'+key,title),({plan:'house',scheme:'net',physical:'rail',network:'net',inventory:'list',library:'box',calculation:'bolt',project:'folder',json:'file'})[key]);button.className='navbtn';button.onclick=()=>key==='plan'||key==='network'?activateNetwork(key==='plan'?'aggregate':'detail'):activateWorkspace(key);navButtons.set(key,button);nav.append(button)
 }
 const projectPanel=el('section','studio-project-panel'),jsonPanel=el('section','studio-json-panel'),renameRow=el('fieldset','studio-rename-panel');
 renameRow.append(el('legend',null,'Название выбранного проекта'),nameLabel,name,rename);
 projectPanel.append(el('h2',null,'Управление проектом'),renameRow,actions,transfer);
 jsonPanel.append(el('h2',null,'Документ проекта'),details,editor);
 const panels={scheme,physical:physicalView,network:globalView,inventory:inventoryPanel,library:libraryPanel,calculation:calcPanel,project:projectPanel,json:jsonPanel};
 let workspace='scheme';
 for(const [key,panel] of Object.entries(panels)){panel.classList.add('studio-panel');panel.hidden=key!==workspace}
 const mark=el('span');mark.className='brandmark';mark.append(uiIcon('bolt'));
 heading.replaceChildren(document.createTextNode('AES '),el('em',null,'Studio'),document.createTextNode(' '),el('strong',null,VERSION));heading.className='brand';
 const descriptor=el('span',null,'Конструктор электросистемы');descriptor.className='descriptor';
 brand.append(menuButton,mark,heading,descriptor,about);bar.append(withIcon(refresh,'sliders'),withIcon(discard,'undo'));
 top.append(brand,status,bar);occurrenceNav.append(el('h3',null,'Иерархия аппаратов'),occurrenceTree);
 const projectCard=el('div');projectCard.className='projectcard';projectCard.append(uiIcon('house'),select);
 const sections=el('h3',null,'Рабочая область');sections.className='sideheading';
 side.append(el('h3',null,'Проект'),label,projectCard,sections,nav,el('h3',null,'Щиты проекта'),boardNav,occurrenceNav);
 const sectionsText={scheme:['Топология','Электрическая схема'],physical:['Компоновка','Конструктор щита'],network:['Топология','План объектов и сеть'],inventory:['Учёт','Ведомость'],library:['Оборудование','Библиотека'],calculation:['Инженерия','Расчёты'],project:['Проект','Проекты'],json:['Данные','JSON проекта']};
 for(const [key,panel] of Object.entries(panels)){
  const title=panel.querySelector(':scope > h2');if(!title)continue;
  const header=el('div');header.className='heading';const crumb=withIcon(el('div',null,'Проект  ›  '+sectionsText[key][1]),'house');crumb.className='crumb';
  const kicker=el('div',null,sectionsText[key][0]);kicker.className='kicker';
  panel.prepend(crumb,header);header.append(kicker,title);if(key==='physical')header.append(physicalActions,boardInfo);
 }
 work.append(...Object.values(panels));body.append(side,work);shell.append(top,body,aboutDialog);
 mount.replaceChildren(style,shell);
 let view=null,id=null,busy=false,staged=null,chosen=[],portElements=[],nodeElements=[],edgeElements=[],chosenNode=null;
 let positions=new Map(),manualPaths=new Map(),colors=new Map(),cardWidth=gate.defaultCardWidth,currentLayout=null,drag=null,segmentRecord=null,focusedOccurrence=null;
 const selected=()=>view&&id!==null&&own(view.projects,id)?view.projects[id]:null;
 const serialized=()=>selected()?JSON.stringify(selected(),null,2):'';
 const nameDirty=()=>!!selected()&&name.value!==selected().name;
 const rawDirty=()=>!!selected()&&raw.value!==serialized();
 const dirty=()=>nameDirty()||rawDirty();
 const draftLayout=()=>gate.layoutValue(positions,manualPaths,colors,selected()?.layout?.network??null,cardWidth);
 const layoutDirty=()=>!!selected()&&gate.layoutSignature(draftLayout())!==gate.layoutSignature(selected().layout);
 const otherPending=()=>dirty()||layoutDirty()||networkDirty()||wireDraft!==null||libraryEditDirty||cableDirty||calcDirty;
 const pending=()=>otherPending()||mountDirty;
 function activateNetwork(mode){
  if(busy||pending()){status.textContent=mountDirty?'Сохраните монтаж или нажмите «Отменить монтаж» в шапке':'Сохраните или явно отмените правку перед сменой раздела';return false}
  const changed=globalMode.value!==mode;globalMode.value=mode;
  if(workspace==='network'){if(changed)refreshGlobal();controls();work.scrollTop=0;return true}
  return activateWorkspace('network')
 }
 function activateWorkspace(next){
  if(!own(panels,next))return false;
  if(next===workspace)return true
  if(busy||pending()){status.textContent=mountDirty?'Сохраните монтаж или нажмите «Отменить монтаж» в шапке':'Сохраните или явно отмените правку перед сменой раздела';return false}
  panels[workspace].hidden=true;workspace=next;panels[workspace].hidden=false;
  if(workspace==='physical')refreshPhysical();
  if(workspace==='network')refreshGlobal();
  if(workspace==='inventory')refreshInventory();
  if(workspace==='library')refreshLibrary();if(workspace==='calculation')refreshCalculation();
  side.classList.remove('expanded');menuButton.setAttribute('aria-expanded','false');
  occurrenceNav.hidden=workspace!=='scheme';refreshBoardNav();controls();work.scrollTop=0;return true
 }
 function focusOccurrence(address){
  const key=portKey(address),g=[...diagram.querySelectorAll('[data-occurrence]')].find(n=>n.getAttribute('data-occurrence')===key);
  if(!g)return;
  focusedOccurrence=key;
  for(const node of diagram.querySelectorAll('[data-occurrence]'))node.classList.toggle('studio-focused',node===g);
  for(const b of occurrenceTree.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.value===key));
  document.getElementById('studio-electrical-canvas-actual').click();
  const r=g.getBoundingClientRect(),h=diagramHost.getBoundingClientRect();
  diagramHost.scrollLeft+=r.left-h.left-(h.width-r.width)/2;
  diagramHost.scrollTop+=r.top-h.top-(h.height-r.height)/2;
 }
 function refreshOccurrenceTree(modules){
  occurrenceTree.replaceChildren();const groups=new Map();
  for(const m of modules){
   const key=portKey(m.address),parent=portKey(m.address.slice(0,-1)),row=el('div');row.className='studio-tree-row';
   row.style.paddingInlineStart=Math.min(8,m.address.length-1)*12+'px';
   const b=el('button',null,m.address.at(-1)+' · '+m.type);b.value=key;b.title=key;b.setAttribute('data-studio-occurrence',key);b.setAttribute('aria-pressed',String(focusedOccurrence===key));
   b.onclick=()=>focusOccurrence(m.address);row.append(b);
   const child=el('div');child.className='studio-tree-children';groups.set(key,child);
   (groups.get(parent)??occurrenceTree).append(row,child)
  }
  occurrenceNav.hidden=workspace!=='scheme'
 }
 function refreshBoardNav(){
  boardNav.replaceChildren();
  const p=selected();if(!p)return;
  for(const key of Object.keys(p.physical.places).sort()){
   const place=p.physical.places[key];if(place.kind!=='board')continue;
   const button=withIcon(el('button',null,key),'box');button.className='boardnav';button.setAttribute('data-studio-board-nav',key);
   button.setAttribute('aria-pressed',String(workspace==='physical'&&physicalScope.value==='board'&&boardSelect.value===key));
   button.onclick=()=>{if(busy||pending())return;if(!activateWorkspace('physical'))return;physicalScope.value='board';boardSelect.value=key;drawPhysical();refreshBoardNav()};
   boardNav.append(button)
  }
 }
 let calcReport=null,calcInputs=null,calcMode=null,calcRows=[],calcParameterRows=[],documentAdmissions=new Map(),admissionCount=0;
 function resetAdmissions(){
  documentAdmissions=new Map();admissionCount=0;admissionFile.value='';admissionInfo.textContent='Независимые свидетельства отсутствуют.'
 }
 admissionFile.onchange=()=>{calculationControls()};
 admissionClear.onclick=()=>{if(admissionClear.disabled)return;resetAdmissions();clearCalculation();controls()};
 admissionLoad.onclick=async()=>{
  if(admissionLoad.disabled)return;
  const file=admissionFile.files[0];busy=true;documentAdmissions=new Map();admissionCount=0;clearCalculation();controls();
  try{
   const prepared=await gate.prepareReceipts(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
   documentAdmissions=prepared.admittedRows;admissionCount=prepared.count;
   admissionInfo.textContent='Проверены отпечатки: '+admissionCount+'. Только точное совпадение утверждения участвует в расчёте.'
  }catch(e){admissionInfo.textContent='Допуск отклонён: '+String(e.message||e)}
  finally{admissionFile.value='';busy=false;controls()}
 };
 function paintObservations(){
  calcObservationView.replaceChildren(el('h3',null,'Объявленные токи и напряжения'));
  calcObservationView.append(el('p',null,calcDirty?'Временные исходные данные — не сохранены.':'Исходные данные сценария — не результат расчёта.'));
  const rows=calcRows.map(x=>[x.kind==='I'?'Ввод тока':'Напряжение',x.kind==='I'?gate.addressSegments(x.key).join(' / '):gate.pairSegments(x.key).map(a=>a.join(' / ')).join(' − '),x.fields.map(n=>n.value===''?'Неизвестно':n.value).join(' / '),x.kind==='I'?(calcMode==='DC'?'мА':'А'):'В']);
  resultTable(calcObservationView,['Величина','Клеммы','Значение'+(calcMode==='AC1'?' (Re / Im)':calcMode==='AC3'?' (a / b)':''),'Ед.'],rows)
 }
 function calculationChanged(){calcDirty=true;paintObservations();clearCalculation();controls()}
 function numberField(value,integer=false){
  const n=el('input');n.type='number';n.step=integer?'1':'any';n.value=value===null?'':String(value);n.placeholder='Неизвестно';n.oninput=calculationChanged;return n
 }
 function readCalcNumber(n){
  if(n.validity.badInput||n.value!==''&&!Number.isFinite(n.valueAsNumber))throw Error('Неверное число');
  return n.value===''?null:n.valueAsNumber
 }
 function addCalcRow(kind,key,value){
  if(calcRows.some(x=>x.kind===kind&&x.key===key))return;
  const dc=calcMode==='DC',row=el('div');row.className='studio-evidence-row';
  const label=kind==='I'?gate.addressSegments(key).join(' / '):gate.pairSegments(key).map(a=>a.join(' / ')).join(' − ');
  const fields=(dc?[value]:value).map((v,i)=>{
   const n=numberField(v,dc&&kind==='I');n.setAttribute(kind==='I'?'data-calculation-injection':'data-calculation-voltage',key);n.setAttribute('data-coordinate',String(i));
   n.setAttribute('aria-label',(kind==='I'?'Ток ':'Напряжение ')+label+(dc?'':i===0?' · первая координата':' · вторая координата'));return n
  });
  const remove=el('button',null,'Удалить');remove.onclick=()=>{calcRows=calcRows.filter(x=>x.row!==row);row.remove();calculationChanged()};
  row.append(el('span',null,(kind==='I'?'I · ':'U · ')+label+' · '+(kind==='I'?(dc?'мА':'А'):'В')),...fields,remove);
  calcObservations.append(row);calcRows.push({kind,key,row,fields})
 }
 function refreshCalculationEvidence(){
  calcDirty=false;calcRows=[];calcParameterRows=[];calcObservations.replaceChildren();calcParameters.replaceChildren();
  calcMode=calcInputs?.scenarios.find(x=>x.key===scenarioSelect.value)?.mode??null;
  const scenario=selected()?.scenarios[scenarioSelect.value];
  calcTopology.checked=scenario?.topologyComplete??false;calcComplete.checked=scenario?.injectionsComplete??false;
  for(const n of [calcTerminalA,calcTerminalB])n.replaceChildren(option('','—'),...(calcInputs?.terminals??[]).map(k=>option(k,gate.addressSegments(k).join(' / '))));
  if(calcMode===null||!scenario){paintObservations();return}
  calcObservations.append(el('h3',null,calcMode==='DC'?'Токи (мА) и напряжения (В)':'Токи (А) и напряжения (В), '+(calcMode==='AC1'?'Re / Im':'a / b')));
  for(const [key,v] of Object.entries(scenario[calcMode==='DC'?'injectionsMa':'injectionsA']))addCalcRow('I',key,v);
  for(const [key,v] of Object.entries(scenario.voltages))addCalcRow('U',key,v);
  for(const x of calcInputs.occurrences){
   if(!Object.keys(x.parameters).length&&!Object.keys(x.states).length)continue;
   const box=el('fieldset');box.append(el('legend',null,x.address));
   for(const [kind,group] of [['parameters',x.parameters],['x',x.states]])for(const [key,v] of Object.entries(group)){
    const row=el('label',null,(kind==='x'?'Состояние ':'Параметр ')+key+' · '+v.unit),n=numberField(v.value);
    n.setAttribute('data-calc-parameter',JSON.stringify([x.address,kind,key]));row.append(n);box.append(row);
    calcParameterRows.push({address:x.address,kind,key,initial:v.value,input:n})
   }
   calcParameters.append(box)
  }
  paintObservations()
 }
 function calculationEvidenceControls(blocked){
  const disabled=blocked||calcMode===null;
  for(const n of [calcTopology,calcComplete,calcTerminalA,calcTerminalB,...calcObservations.querySelectorAll('input,button'),...calcParameters.querySelectorAll('input')])n.disabled=disabled;
  calcAddI.disabled=disabled||!calcTerminalA.value;
  calcAddV.disabled=disabled||!calcTerminalA.value||!calcTerminalB.value||calcTerminalA.value===calcTerminalB.value;
  calcSave.disabled=disabled||!calcDirty;calcReset.disabled=busy||!calcDirty
 }
 function readCalculationInput(){
  const dc=calcMode==='DC',values={topologyComplete:calcTopology.checked,injectionsComplete:calcComplete.checked,[dc?'injectionsMa':'injectionsA']:Object.fromEntries(calcRows.filter(x=>x.kind==='I').map(x=>[x.key,dc?readCalcNumber(x.fields[0]):x.fields.map(readCalcNumber)])),voltages:Object.fromEntries(calcRows.filter(x=>x.kind==='U').map(x=>[x.key,dc?readCalcNumber(x.fields[0]):x.fields.map(readCalcNumber)]))};
  const rows=new Map();
  for(const x of calcParameterRows){const v=readCalcNumber(x.input);if(v===x.initial)continue;
   if(!rows.has(x.address))rows.set(x.address,{parameters:new Map(),x:new Map()});
   rows.get(x.address)[x.kind].set(x.key,v)
  }
  const overrides=Object.fromEntries([...rows].map(([a,r])=>[a,Object.fromEntries(Object.entries(r).filter(([,m])=>m.size).map(([k,m])=>[k,Object.fromEntries(m)]))]));
  return {values,overrides}
 }
 calcTopology.onchange=calcComplete.onchange=calculationChanged;
 calcTerminalA.onchange=calcTerminalB.onchange=calculationControls;
 calcAddI.onclick=()=>{if(calcAddI.disabled)return;addCalcRow('I',calcTerminalA.value,calcMode==='DC'?null:[null,null]);calculationChanged()};
 calcAddV.onclick=()=>{if(calcAddV.disabled)return;addCalcRow('U',gate.pairKey(gate.addressSegments(calcTerminalA.value),gate.addressSegments(calcTerminalB.value)),calcMode==='DC'?null:[null,null]);calculationChanged()};
 calcReset.onclick=()=>{refreshCalculationEvidence();clearCalculation();controls()};
 calcSave.onclick=()=>{
  if(calcSave.disabled)return;
  try{const x=readCalculationInput();return commit(()=>gate.changeCalculationInputs(db,view,id,scenarioSelect.value,x.values,x.overrides))}
  catch(e){calcStatus.textContent=String(e.message||e)}
 };
 function clearCalculation(){calcReport=null;resetSizingInputs();worldSelect.replaceChildren();calcResult.replaceChildren();calcStatus.textContent=calcDirty?'Исходные данные изменены временно; расчёт или явная запись.':'Выберите сценарий и состояния аппаратов. Расчёт выполняется только по команде.';calculationControls()}
 function calculationControls(){
  const blocked=busy||!selected()||dirty()||layoutDirty()||networkDirty()||wireDraft!==null||libraryEditDirty||cableDirty||workspace!=='calculation';
  scenarioSelect.disabled=blocked||calcDirty||!scenarioSelect.options.length;
  for(const x of modeFields.querySelectorAll('select'))x.disabled=blocked;
  calculate.disabled=blocked||!calcInputs?.scenarios.some(x=>x.key===scenarioSelect.value&&x.mode!==null)||[...modeFields.querySelectorAll('select')].some(x=>!x.selectedOptions.length);
  admissionFile.disabled=blocked;admissionLoad.disabled=blocked||!admissionFile.files.length;admissionClear.disabled=blocked||!admissionCount;
  worldSelect.disabled=blocked||!calcReport;calculationEvidenceControls(blocked);sizingControls(blocked)
 }
 function refreshCalculation(){
  calcInputs=selected()?gate.calculationInputs(selected()):null;
  const previous=scenarioSelect.value;
  scenarioSelect.replaceChildren(...(calcInputs?.scenarios??[]).map(x=>option(x.key,x.key+' · '+(x.mode??'без профиля'))));
  if(calcInputs?.scenarios.some(x=>x.key===previous))scenarioSelect.value=previous;
  modeFields.replaceChildren();
  for(const x of calcInputs?.occurrences??[]){
   const label=el('label',null,gate.addressSegments(x.address).join(' / ')),input=el('select');input.multiple=true;input.size=Math.min(4,x.modes.length);input.setAttribute('data-calculation-occurrence',x.address);
   input.append(...x.modes.map(m=>option(m,({closed:'Замкнут',open:'Разомкнут',intact:'Цел',off:'Отключён',A:'Источник A',B:'Источник B'})[m]??m)));for(const o of input.options)o.selected=o.value===x.initial;
   input.onchange=()=>{summarizeModes();clearCalculation()};label.append(input);modeFields.append(label)
  }
  summarizeModes();refreshCalculationEvidence();clearCalculation()
 }
 function summarizeModes(){
  const controls=[...modeFields.querySelectorAll('select')],selected=controls.reduce((n,x)=>n+x.selectedOptions.length,0);
  modeSummary.textContent='Состояния аппаратов · '+controls.length+' аппаратов · '+selected+' выбранных состояний';
 }
 let pathRows={outgoing:[],returning:[]},pathSubjects=new Map(),impedanceRows=new Map();
 function modeChoices(){return Object.fromEntries([...modeFields.querySelectorAll('select')].map(x=>[x.getAttribute('data-calculation-occurrence'),Object.fromEntries([...x.selectedOptions].map(o=>[o.value,true]))]))}
 const reportLabels={PASS:'Соответствует',FAIL:'Не соответствует',UNKNOWN:'Не определено',UNVERIFIED:'Источник не подтверждён',ADMITTED:'Независимо допущено',SYNTHETIC:'Синтетические данные',MISSING:'Нет источника',NOT_APPLICABLE:'Не применяется',exact:'Точное значение',upperBound:'Верхняя граница',lowerBound:'Нижняя граница',current:'Ток',workingVoltage:'Рабочее напряжение',voltageToEarth:'Напряжение относительно земли',voltageBetweenCores:'Напряжение между жилами',loadToNominal:'Нагрузка ≤ номинал',loadToConductor:'Нагрузка ≤ предел проводника',nominalToConductor:'Номинал ≤ предел проводника',tripToConductor:'Согласование расцепления',tripNotBelowNominal:'Расцепление ≥ номинал',breakingCapacity:'Отключающая способность',compatibility:'Совместимость режима',conditionalVerdict:'Условный итог',placement:'Зона отключения',calculation:'Расчёт КЗ',voltage:'Допустимое напряжение',faultBand:'Гарантированный диапазон токов',clearing:'Время отключения',thermal:'Тепловая стойкость',ratings:'Допустимые характеристики',attachments:'Присоединение клемм',coordination:'Согласование нагрузки',protection:'Защита',mode:'Режим',agreement:'Согласованность наблюдений',phasorBudget:'Бюджет разности координат',magnitudeBudget:'Бюджет разности модулей'};
 const displayLabel=v=>own(reportLabels,v)?reportLabels[v]+' ('+v+')':String(v);
 function rationalDisplay(v){
  if(v===null||v===undefined)return {text:'Неизвестно',exact:'Неизвестно'};
  if(typeof v!=='object'||!own(v,'n')||!own(v,'d'))return {text:String(v),exact:String(v)};
  const n=BigInt(v.n),d=BigInt(v.d),sign=n<0n?'−':'',abs=n<0n?-n:n,scale=1000000n,q=(abs*scale+d/2n)/d,whole=q/scale,fraction=(q%scale).toString().padStart(6,'0').replace(/0+$/,'');
  const exact=v.d==='1'?v.n:v.n+'/'+v.d;
  return {text:(q*d===abs*scale?'':'≈ ')+sign+whole+(fraction?','+fraction:''),exact}
 }
 const exactValue=v=>{const f=rationalDisplay(v);return f.text.startsWith('≈ ')?f.text+' ['+f.exact+']':f.text};
 const addressText=a=>Array.isArray(a)?a.join(' / '):String(a);
 const reportMode=w=>Object.entries(w.modes??{}).map(([k,v])=>addressText(JSON.parse(k))+': '+v).join('; ')||'Без дискретных состояний';
 function sizingControls(blocked){
  const disabled=blocked||!calcReport;
  for(const n of [...pathPanel.querySelectorAll('input,select,button'),...coordinationPanel.querySelectorAll('input,select,button')])n.disabled=disabled;
  for(const row of impedanceRows.values())row.b.disabled=disabled||calcMode==='DC';
  pathRun.disabled=disabled||pathTerminals.some(x=>!x.control.value)||Object.values(pathRows).some(xs=>!xs.length||xs.some(x=>!x.value));
  coordRun.disabled=disabled||!coordSubject.value;for(const n of faultForm.querySelectorAll('input,select,button'))n.disabled=disabled;faultRun.disabled=disabled||!faultRead
 }
 function resetSizingInputs(){
  pathSubjects=new Map();pathRows={outgoing:[],returning:[]};impedanceRows=new Map();
  pathParts.replaceChildren();impedanceFields.replaceChildren();pathResult.replaceChildren();coordResult.replaceChildren();coordSubject.replaceChildren();faultForm.replaceChildren();faultResult.replaceChildren();faultRead=null;
  for(const x of pathTerminals)x.control.replaceChildren();for(const n of [pathBudget,coordNominal,coordTrip,coordCapacity,coordFault,coordFactor])n.value='';
 }
 function refreshSizingInputs(){
  resetSizingInputs();if(!calcReport)return;
  for(const x of pathTerminals)x.control.append(option('','—'),...(calcInputs?.terminals??[]).map(k=>option(k,gate.addressSegments(k).join(' / '))));
  for(const w of calcReport.worlds)for(const c of Object.values(w.ratings.checks))if(c.quantities.current&&['external','internal','core','internalCore','fixed','binding','contact'].includes(c.address[0]))pathSubjects.set(gate.addressKey(c.address),c.definition);
  coordSubject.append(option('','—'),...[...pathSubjects.keys()].sort().map(k=>option(k)));
  for(const [name,title] of [['outgoing','Прямой путь'],['returning','Обратный путь']]){
   const box=el('fieldset');box.append(el('legend',null,title));const rows=el('div'),add=el('button','studio-path-add-'+name,'Добавить участок');
   add.onclick=()=>{
    if(add.disabled)return;
    const row=el('div'),select=el('select'),remove=el('button',null,'Убрать');select.setAttribute('data-path-direction',name);select.setAttribute('aria-label',title+' · участок');
    select.append(option('','—'),...[...pathSubjects.keys()].sort().map(k=>option(k)));select.onchange=refreshPathImpedances;
    remove.onclick=()=>{pathRows[name]=pathRows[name].filter(x=>x!==select);row.remove();refreshPathImpedances()};
    row.append(select,remove);rows.append(row);pathRows[name].push(select);refreshPathImpedances()
   };
   box.append(rows,add);pathParts.append(box)
  }
  if(faultPanel.open)buildFaultForm();calculationControls()
 }
 function refreshPathImpedances(){
  pathResult.replaceChildren();const needed=new Set(Object.values(pathRows).flat().map(x=>pathSubjects.get(x.value)).filter(Boolean).map(gate.addressKey));
  for(const [k,row] of impedanceRows)if(!needed.has(k)){row.box.remove();impedanceRows.delete(k)}
  for(const k of needed){
   if(impedanceRows.has(k))continue;
   const box=el('fieldset'),a=el('input'),b=el('input'),source=el('select'),min=el('input'),max=el('input'),installation=el('input');
   const kind=gate.addressSegments(k)[0]==='conductorTypes'?'perM':'lumped';
   box.append(el('legend',null,k+' · '+(kind==='perM'?'Ом/м':'Ом')));
   for(const [n,field] of [[a,'a'],[b,'b'],[min,'ambient-min'],[max,'ambient-max']]){n.type='number';n.step='any';n.placeholder='Неизвестно';n.setAttribute('data-impedance-key',k);n.setAttribute('data-impedance-field',field)}
   if(calcMode==='DC')b.value='0';
   source.append(option('','Неизвестен'),...Object.keys(selected().sources).sort().map(key=>option(key)));
   source.setAttribute('data-impedance-source',k);
   box.append(labelled(calcMode==='DC'?'R':calcMode==='AC1'?'Re':'a',a),a,labelled(calcMode==='DC'?'Вторая координата (0)':calcMode==='AC1'?'Im':'b',b),b,labelled('Источник',source),source,labelled('Температура min, °C',min),min,labelled('max, °C',max),max,labelled('Условия прокладки',installation),installation);
   impedanceRows.set(k,{box,kind,a,b,source,min,max,installation});impedanceFields.append(box)
  }
  calculationControls()
 }
 function resultTable(target,heads,rows,keys=null){
  const table=el('table'),h=el('thead'),r=el('tr'),b=el('tbody');for(const v of heads){const th=el('th',null,v);th.scope='col';r.append(th)}h.append(r);
  for(const [i,values] of rows.entries()){const row=el('tr');if(keys)row.setAttribute('data-calculation-address',keys[i]);for(const v of values){
   const td=el('td',null,typeof v==='object'&&v!==null?v.text:displayLabel(v));if(typeof v==='object'&&v!==null)td.title=v.exact;
   if(['PASS','FAIL','UNKNOWN'].includes(v))td.setAttribute('data-verdict',v);row.append(td)
  }b.append(row)}
  table.append(h,b);const box=el('div');box.className='studio-table-scroll';box.append(table);target.append(box)
 }
 pathRun.onclick=()=>{
  if(pathRun.disabled)return;pathResult.replaceChildren();
  try{
   const ts=pathTerminals.map(x=>gate.addressSegments(x.control.value)),request={source:ts.slice(0,2),receiving:ts.slice(2),outgoing:pathRows.outgoing.map(x=>gate.addressSegments(x.value)),returning:pathRows.returning.map(x=>gate.addressSegments(x.value)),budgetV:readCalcNumber(pathBudget),budgetKind:pathBudgetKind.value};
   const impedances=Object.fromEntries([...impedanceRows].map(([key,row])=>{
    const lo=readCalcNumber(row.min),hi=readCalcNumber(row.max),when={};
    if(lo!==null||hi!==null){if(lo===null||hi===null)throw Error('Укажите обе границы температуры');when.ambientC=[lo,hi]}
    if(row.installation.value)when.installation=row.installation.value;
    return [key,{kind:row.kind,value:[readCalcNumber(row.a),readCalcNumber(row.b)],when,source:row.source.value||null}]
   }));
   const report=gate.calculatePath(selected(),scenarioSelect.value,modeChoices(),calcDirty?readCalculationInput():null,request,{profile:calcReport.profile,impedances},documentAdmissions);
   pathResult.append(el('p',null,'Условный результат: '+displayLabel(report.verdict)+'. Существование режима не доказано.'));
   resultTable(pathResult,['Режим','ΔU (координаты), В','U приёмника, В','Путь','Бюджет','Вердикт'],report.worlds.map(w=>[reportMode(w),w.drop?.differenceV.map(exactValue).join('; ')??'Неизвестно',w.drop?.receivingV.map(exactValue).join('; ')??'Неизвестно',w.checks.path,w.budgetKind==='magnitude'?w.checks.magnitudeBudget:w.checks.phasorBudget,w.verdict]));
   const d=el('details');d.append(el('summary',null,'Диагностика путей'),el('pre',null,JSON.stringify(report,null,2)));pathResult.append(d)
  }catch(e){pathResult.textContent=String(e.message||e)}
 };
 coordRun.onclick=()=>{
  if(coordRun.disabled)return;coordResult.replaceChildren();
  try{
   const device={nominalA:readCalcNumber(coordNominal),conventionalTripA:readCalcNumber(coordTrip),breakingCapacityA:readCalcNumber(coordCapacity),faultCurrentA:readCalcNumber(coordFault),faultKind:coordFaultKind.value};
   const report=gate.calculateCoordination(selected(),scenarioSelect.value,modeChoices(),calcDirty?readCalculationInput():null,coordSubject.value,device,readCalcNumber(coordFactor),documentAdmissions);
   coordResult.append(el('p',null,'Условное согласование. Отключение, тепловая стойкость и существование режима не доказаны.'));
   resultTable(coordResult,['Режим','Проверка','Результат'],report.worlds.flatMap(w=>Object.entries({...w.result.checks,compatibility:w.compatibility,conditionalVerdict:w.result.verdict}).map(([k,v])=>[reportMode(w),k,v])))
  }catch(e){coordResult.textContent=String(e.message||e)}
 };
 for(const panel of [pathPanel,coordinationPanel])panel.addEventListener('input',()=>{(panel===pathPanel?pathResult:coordResult).replaceChildren()});
 for(const panel of [pathPanel,coordinationPanel])panel.addEventListener('change',()=>{(panel===pathPanel?pathResult:coordResult).replaceChildren();calculationControls()});
 // One read-only typed input form for the three exact S5 operations.
 // Ordered paths are tuples; dictionary rows are keyed by actual definition or case.
 let faultRead=null;
 function buildFaultForm(){
  faultForm.replaceChildren();faultResult.replaceChildren();faultRead=null;
  if(!calcReport)return;
  const p=selected(),mode=calcReport.mode,ac3=mode==='AC3',dc=mode==='DC',profile=calcReport.profile,roles=ac3?['A','B','C','N']:['A','N'],cases=ac3?['AB','AC','AN','BC','BN','CN','ABC']:['AN'];
  const terminalChoices=(calcInputs?.terminals??[]).map(k=>[k,addressText(gate.addressSegments(k))]),subjects=[...pathSubjects.keys()].sort().map(k=>[k,addressText(gate.addressSegments(k))]),contacts=subjects.filter(([k])=>gate.addressSegments(k)[0]==='contact');
  const sourceChoices=Object.keys(p.sources).sort().map(k=>[k,k+' · '+p.sources[k].reference]),syntheticSources=sourceChoices.filter(([k])=>p.sources[k].kind==='synthetic');
  const types=Object.keys(p.moduleTypes).sort().map(k=>[k,k]),conductors=Object.keys(p.conductorTypes).sort().map(k=>[k,k]);
  const defs=[...conductors.map(([k])=>['conductorTypes',k])];
  for(const [t,v] of Object.entries(p.moduleTypes)){
   for(const g of ['fixed','bindings'])for(const k of Object.keys(v[g]??{}))defs.push(['moduleTypes',t,g,k]);
   for(const k of Object.keys(v.behavior?.contacts??{}))defs.push(['moduleTypes',t,'behavior','contacts',k])
  }
  const definitionChoices=defs.map(a=>[gate.addressKey(a),addressText(a)]).sort((a,b)=>a[0].localeCompare(b[0]));
  const thermalChoices=conductors.map(([k])=>[gate.addressKey(['conductorTypes',k]),k]),caseChoices=cases.map(k=>[k,k]);
  const box=(parent,title)=>{const f=el('fieldset');f.append(el('legend',null,title));parent.append(f);return f};
  const attach=(parent,label,key,n)=>{n.setAttribute('data-s5',key);n.setAttribute('aria-label',label);const l=el('label',null,label);l.append(n);parent.append(l);return n};
  const num=(parent,label,key)=>{const n=el('input');n.type='number';n.step='any';n.placeholder='Неизвестно';attach(parent,label,key,n);return ()=>readCalcNumber(n)};
  const txt=(parent,label,key)=>{const n=attach(parent,label,key,el('input'));return ()=>n.value};
  const sel=(parent,label,key,choices,nullable=false)=>{
   const n=el('select');n.append(option('',nullable?'Неизвестно':'—'),...choices.map(([k,v])=>option(k,v)));attach(parent,label,key,n);
   return ()=>{if(!n.value&&!nullable)throw Error('Выберите: '+label);return n.value||null}
  };
  const yes=(parent,label,key)=>{const n=el('input');n.type='checkbox';attach(parent,label,key,n);return ()=>n.checked};
  const interval=(parent,label,key)=>{const min=num(parent,label+' min',key+'-min'),max=num(parent,label+' max',key+'-max');return ()=>({min:min(),max:max()})};
  const pair=(parent,label,key,ranged)=>{
   const f=box(parent,label),field=ranged?interval:num;
   const a=field(f,dc?'Значение':mode==='AC1'?'Re':'a',key+'-0'),b=dc?()=>ranged?{min:0,max:0}:0:field(f,mode==='AC1'?'Im':'b',key+'-1');
   return ()=>[a(),b()]
  };
  const when=(parent,key,installation=false)=>{
   const t=interval(parent,'Температура, °C',key+'-ambient'),i=installation?txt(parent,'Способ прокладки',key+'-installation'):()=>'';return ()=>{
    const {min,max}=t(),w={};if(min!==null||max!==null){if(min===null||max===null)throw Error('Требуются обе границы температуры');w.ambientC=[min,max]}const v=i();if(v)w.installation=v;return w
   }
  };
  function keyed(parent,title,key,choices,make){
   const f=box(parent,title),rows=new Map(),add=el('button',null,'Добавить'),picker=choices?el('select'):el('input');
   picker.setAttribute('data-s5',key+'-key');picker.setAttribute('aria-label','Ключ: '+title);if(!choices)picker.placeholder='Новый ключ';
   add.setAttribute('data-s5',key+'-add');f.append(picker,add);
   const update=()=>{if(choices)picker.replaceChildren(option('','—'),...choices.filter(([k])=>!rows.has(k)).map(([k,v])=>option(k,v)))};
   update();add.onclick=()=>{
    if(!picker.value||rows.has(picker.value)){faultResult.textContent='Укажите новый неповторяющийся ключ: '+title;return}
    const k=picker.value,row=box(f,k),remove=el('button',null,'Удалить');remove.onclick=()=>{rows.delete(k);row.remove();update();faultResult.replaceChildren()};row.append(remove);
    rows.set(k,make(row,key+':'+k,k));picker.value='';update();faultResult.replaceChildren()
   };
   return ()=>Object.fromEntries([...rows].map(([k,read])=>[k,read()]))
  }
  function ordered(parent,title,key,make){
   const f=box(parent,title),rows=[],add=el('button',null,'Добавить');let index=0;
   add.setAttribute('data-s5',key+'-add');f.append(add);add.onclick=()=>{
    const row=el('div'),remove=el('button',null,'Убрать'),read=make(row,key+'-'+index++),entry={row,read};rows.push(entry);row.append(remove);f.append(row);
    remove.onclick=()=>{rows.splice(rows.indexOf(entry),1);row.remove();faultResult.replaceChildren()};faultResult.replaceChildren()
   };
   return ()=>rows.map(x=>x.read())
  }
  const operation=el('select');operation.append(option('fault','Токи КЗ'),option('protection','Гарантии защиты и тепловая стойкость'),option('joint','Совместный подбор альтернатив'));attach(faultForm,'Операция','operation',operation);
  const boundaryBox=box(faultForm,'Границы цепи'),boundaries=ac3?gate.protectionBoundaries(p):{},boundaryChoices=Object.keys(boundaries).sort().map(k=>[k,addressText(gate.addressSegments(k))]);
  let source,target;
  if(ac3){source=sel(boundaryBox,'Граница источника','source-boundary',boundaryChoices);target=sel(boundaryBox,'Граница приёмника','target-boundary',boundaryChoices)}
  else{
   const a=roles.map((role,i)=>sel(boundaryBox,'Источник '+role,'source-'+i,terminalChoices)),b=roles.map((role,i)=>sel(boundaryBox,'Приёмник '+role,'target-'+i,terminalChoices));
   source=()=>a.map(read=>gate.addressSegments(read()));target=()=>b.map(read=>gate.addressSegments(read()))
  }
  const paths=Object.fromEntries(roles.map(role=>[role,ordered(faultForm,'Путь '+role,'path-'+role,(row,key)=>{const read=sel(row,'Участок '+role,key,subjects);return ()=>gate.addressSegments(read())})]));
  const groupBox=box(faultForm,'Общая группа отключения'),poleRows=ordered(groupBox,'Полюса','pole',(row,key)=>{
   const contact=sel(row,'Контакт',key+'-contact',contacts),down=sel(row,'Отходящая клемма',key+'-downstream',terminalChoices);
   return ()=>({contact:gate.addressSegments(contact()),downstream:gate.addressSegments(down())})
  }),openMode=sel(groupBox,'Режим отключения','open-mode',[...new Set(calcInputs.occurrences.flatMap(o=>o.modes))].sort().map(k=>[k,k])),sourcesComplete=yes(groupBox,'Источники перечислены полностью','sources-complete');
  const hypothesis=box(faultForm,'Аварийная гипотеза'),sourceId=sel(hypothesis,'Синтетический источник гипотезы','fault-source',syntheticSources),complete=yes(hypothesis,'Аварийная схема полностью задана','fault-complete');
  const phaseV=ac3?interval(hypothesis,'Фазное напряжение, В','phase-voltage'):null;
  const faultV=ac3?null:pair(hypothesis,'Напряжение холостого хода, В','fault-v',true);
  const sourceOhm=ac3?null:pair(hypothesis,'Импеданс источника, Ом','source-z',true),faultOhm=ac3?null:pair(hypothesis,'Импеданс места КЗ, Ом','fault-z',true);
  const caseRows=ac3?keyed(hypothesis,'Двухполюсные КЗ','fault-case',caseChoices.filter(([k])=>k!=='ABC'),(row,key)=>{
   const a=pair(row,'Импеданс источника, Ом',key+'-source',true),b=pair(row,'Импеданс места КЗ, Ом',key+'-fault',true);return ()=>({sourceOhm:a(),faultOhm:b()})
  }):null;
  let balanced=null;
  if(ac3){const enabled=yes(hypothesis,'Исследовать симметричное трёхфазное КЗ','balanced'),a=pair(hypothesis,'Фазный импеданс источника, Ом','balanced-source',true),b=pair(hypothesis,'Фазный импеданс КЗ, Ом','balanced-fault',true);balanced=()=>enabled()?{sourcePhaseOhm:a(),faultPhaseOhm:b()}:null}
  function impedance(parent,key,ranged){
   return keyed(parent,ranged?'Интервальные импедансы':'Штатные импедансы',key,definitionChoices,(row,id,k)=>{
    const kind=gate.addressSegments(k)[0]==='conductorTypes'?'perM':'lumped',value=pair(row,kind==='perM'?'Ом/м':'Ом',id,ranged),source=sel(row,'Источник характеристики',id+'-source',sourceChoices,true),w=when(row,id,true);
    return ()=>({kind,value:value(),source:source(),when:w()})
   })
  }
  const faultModel=impedance(faultForm,'fault-model',true),guardBox=box(faultForm,'Гарантии защиты'),devices=keyed(guardBox,'Аппараты','device',types,(row,key)=>{
   const source=sel(row,'Источник гарантии',key+'-source',sourceChoices,true),nominalA=num(row,'Номинальный ток, А',key+'-nominal'),trip=num(row,'Условный ток расцепления, А',key+'-trip'),c=keyed(row,'Гарантии по видам КЗ',key+'-case',caseChoices,(f,k)=>{
    const capacity=num(f,'Отключающая способность, А',k+'-capacity'),voltage=num(f,'Предельное напряжение, В',k+'-voltage'),band=interval(f,'Гарантированный ток, А',k+'-band'),time=num(f,'Максимальное время отключения, с',k+'-time'),energy=num(f,'Максимальная энергия I²t, А²с',k+'-energy'),w=when(f,k);
    return ()=>({breakingCapacityA:capacity(),maxVoltageV:voltage(),bandA:band(),maxClearS:time(),energyUpperA2s:energy(),when:w()})
   });return ()=>({source:source(),nominalA:nominalA(),conventionalTripA:trip(),cases:c()})
  });
  const thermal=keyed(guardBox,'Тепловые характеристики проводников','thermal',thermalChoices,(row,key)=>{
   const source=sel(row,'Источник характеристики',key+'-source',sourceChoices,true),k=num(row,'Коэффициент k, А√с/мм²',key+'-k'),duration=num(row,'Предельная длительность, с',key+'-duration'),w=when(row,key,true);return ()=>({source:source(),k:k(),maxDurationS:duration(),when:w()})
  }),conditions=keyed(guardBox,'Условия отключения','condition',caseChoices,(row,key)=>{
   const time=num(row,'Требуемое время отключения, с',key+'-time'),voltage=interval(row,'Восстанавливающееся напряжение, В',key+'-voltage');return ()=>({requiredClearS:time(),recoveryVoltageV:voltage()})
  });
  const jointBox=box(faultForm,'Сравнение конечного набора исполнений'),normalModel=impedance(jointBox,'normal-model',false),budgets=Object.fromEntries(roles.filter(r=>r!=='N').map(r=>[r,num(jointBox,'Бюджет падения '+r+', В','budget-'+r)])),factor=num(jointBox,'Коэффициент согласования','trip-factor');
  const candidateRows=keyed(jointBox,'Альтернативы','candidate',null,(row,key)=>{
   const type=sel(row,'Тип аппарата',key+'-type',types),wires=keyed(row,'Замены проводников',key+'-wire',Object.keys(p.conductors).sort().map(k=>[k,k]),(f,k)=>sel(f,'Тип проводника',k+'-type',conductors));return ()=>({type:type(),wires:wires()})
  });
  const show=()=>{guardBox.hidden=operation.value==='fault';jointBox.hidden=operation.value!=='joint';faultResult.replaceChildren()};operation.onchange=show;show();
  faultRead=()=>{
   const a=source(),b=target(),pathValues=Object.fromEntries(Object.entries(paths).map(([k,read])=>[k,read()])),group={poles:poleRows(),sources:ac3?Object.values(boundaries[a].roles):a,sourcesComplete:sourcesComplete(),openMode:openMode()};
   const request=ac3?{sourceBoundary:boundaries[a].ref,targetBoundary:boundaries[b].ref,phaseV:phaseV(),source:sourceId(),complete:complete(),paths:pathValues,cases:caseRows(),group}:{source:a,receiving:b,paths:pathValues,group,fault:{source:sourceId(),complete:complete(),openCircuitV:faultV(),sourceOhm:sourceOhm(),faultOhm:faultOhm()}};
   if(ac3){const v=balanced();if(v!==null)request.balanced=v}
   const protection=operation.value==='fault'?null:{profile,devices:devices(),thermal:thermal(),conditions:conditions()};
   const alternatives=operation.value==='joint'?{normal:{model:{profile,impedances:normalModel()},budgetsV:Object.fromEntries(Object.entries(budgets).map(([k,read])=>[k,read()])),tripFactor:factor()},candidates:candidateRows()}:null;
   return {request,model:{profile,impedances:faultModel()},protection,alternatives}
  }
 }
 faultPanel.ontoggle=()=>{if(faultPanel.open&&calcReport&&!faultRead){buildFaultForm();calculationControls()}};
 faultForm.addEventListener('input',()=>faultResult.replaceChildren());faultForm.addEventListener('change',()=>faultResult.replaceChildren());
 faultRun.onclick=()=>{
  if(faultRun.disabled||!faultRead)return;faultResult.replaceChildren();
  try{
   const input=faultRead(),r=gate.calculateProtection(selected(),scenarioSelect.value,modeChoices(),calcDirty?readCalculationInput():null,input.request,input.model,input.protection,input.alternatives,documentAdmissions);
   faultResult.append(el('p',null,'Условная оценка. Существование режима не доказано. Автоматическое применение не выполняется.'));
   if(input.alternatives){
    resultTable(faultResult,['Кандидат','Тип аппарата','Сечение, мм²','Номинал, А','Условный итог'],Object.entries(r.alternatives).map(([k,v])=>[k,v.type,rationalDisplay(v.sectionMm2),rationalDisplay(v.nominalA),v.conditionalVerdict]));
    faultResult.append(el('p',null,'Условный выбор: '+(r.conditionalSelection.selected??'Не определён')+'; минимальность: '+displayLabel(r.conditionalSelection.minimality)))
   }else if(input.protection){
    resultTable(faultResult,['Режим','Вид КЗ','Проверка','Результат'],r.worlds.flatMap(w=>Object.entries(w.cases).flatMap(([k,c])=>Object.entries(c.checks).map(([name,value])=>[reportMode(w),k,name,value]))));
    faultResult.append(el('p',null,'Условный итог: '+displayLabel(r.conditionalVerdict)))
   }else{
    resultTable(faultResult,['Режим','Вид КЗ','I² min, А²','I² max, А²','Расчёт','Зона отключения'],r.worlds.flatMap(w=>Object.entries({...w.cases,...(w.balanced?{ABC:w.balanced}:{})}).map(([k,v])=>[reportMode(w),k,rationalDisplay(v.prospectiveFault.minSquare),rationalDisplay(v.prospectiveFault.maxSquare),v.calculation,v.placement])))
   }
   const d=el('details');d.append(el('summary',null,'Точные исходные данные и полный отчёт'),el('pre',null,JSON.stringify({input,report:r},null,2)));faultResult.append(d)
  }catch(e){faultResult.textContent='Расчёт отклонён: '+String(e.message||e)}
 };
 function paintCalculation(){
  calcResult.replaceChildren();if(!calcReport)return;
  const w=calcReport.worlds[Number(worldSelect.value)];if(!w)return;
  function table(title,heads,rows){calcResult.append(el('h3',null,title+' · '+rows.length));resultTable(calcResult,heads,rows.map(x=>x[1]),rows.map(x=>x[0]))}
  const e=w.electrical;
  calcResult.append(el('p',null,'Совместимость: '+displayLabel(e.compatibility)+' · Характеристики: '+displayLabel(w.ratings.verdict)+' · Существование режима не доказано.'));
  const powerText=v=>v===null||v===undefined?'Неизвестно':Object.entries(v).map(([k,x])=>({activeW:'P, Вт',reactiveVar:'Q, вар',apparentVA2:'S², ВА²',activeW2:'P², Вт²',reactiveVar2:'Q², вар²',reactiveVarSqrt3:'Q/√3, вар',voltageRmsV2:'U², В²',currentRmsA2:'I², А²'}[k]??k)+': '+exactValue(x)).join('; ');
  const boundaryRows=Object.entries(e.multipoles).flatMap(([k,v])=>Object.entries(v.groups).map(([id,b])=>[k,[addressText(JSON.parse(k))+' / '+id,powerText(b.power),b.balance,b.powerCoverage]]));
  if(boundaryRows.length)table('Мощность на объявленных границах',['Аппарат / граница','Мощность (знак по входу)','Баланс токов','Полнота мощности'],boundaryRows);
  const terminalRows=Object.entries(e.boundaries).map(([k,v])=>[k,[addressText(JSON.parse(k)),v.voltageV.map(exactValue).join('; '),v.currentIntoA.map(exactValue).join('; '),powerText(v.power),v.balance]]);
  if(terminalRows.length)table('Двухклеммные аппараты',['Аппарат','Напряжение, В','Ток, А','Мощность','Баланс'],terminalRows);
  table('Токи проводящих участков',['Адрес','Ток, А (координаты)','Квадрат модуля, А²'],Object.entries(e.edges).map(([k,v])=>[k,[addressText(JSON.parse(k)),(calcReport.mode==='DC'?v.currentA.slice(0,1):v.currentA).map(exactValue).join('; '),rationalDisplay(v.rmsA2)]]));
  table('Характеристики физических элементов',['Адрес','Величина','Квадрат модуля','Предел / источник / применимость','Результат'],Object.entries(w.ratings.checks).flatMap(([k,c])=>Object.entries(c.quantities).map(([q,v])=>[k,[addressText(c.address),reportLabels[q]??q,exactValue(v.evidence.square)+' · '+displayLabel(v.evidence.kind),Object.entries(v.rows).map(([id,r])=>id+': '+exactValue(r.max)+' '+r.unit+' · '+displayLabel(r.sourceStatus)+' · '+(r.applicability===true?'Применимо':r.applicability===false?'Не применимо':'Применимость неизвестна')).join('; ')||'Нет данных',v.verdict]])));
  for(const [title,values] of [['Мощности и напряжения — точные данные',e.boundaries],['Многополюсные границы — точные данные',e.multipoles],['Законы режимов',e.laws],['Связность и разделённость',{relations:w.relations,separation:w.separation,ports:w.portConnectivity}],['Полный отчёт',w]]){
   const d=el('details');d.append(el('summary',null,title),el('pre',null,JSON.stringify(values,null,2)));calcResult.append(d)
  }
 }
 scenarioSelect.onchange=()=>{refreshCalculationEvidence();clearCalculation();controls()};worldSelect.onchange=paintCalculation;
 calculate.onclick=()=>{
  if(calculate.disabled)return;clearCalculation();
  try{
   calcReport=gate.calculateScenario(selected(),scenarioSelect.value,modeChoices(),calcDirty?readCalculationInput():null,documentAdmissions);
   worldSelect.replaceChildren(...calcReport.worlds.map((w,i)=>option(String(i),'№ '+(i+1)+' · '+Object.entries(w.electrical.modes).map(([k,v])=>addressText(JSON.parse(k))+': '+v).join(', '))));
   calcStatus.textContent=calcReport.mode+' · '+calcReport.worlds.length+' комбинаций · '+displayLabel(calcReport.verdict)+(calcDirty?' · временные исходные данные':'')+'. Условная оценка, не заключение о безопасности. Документальные источники без независимого допуска остаются UNVERIFIED. AC1: Re, Im; AC3: a, b базиса 1, ω.';
   refreshSizingInputs();paintCalculation()
  }catch(e){calcStatus.textContent='Расчёт недоступен: '+String(e.message||e)}
  calculationControls()
 };
 // These controls are views of one editable JSON value, not separately persisted records.
 function refreshLibraryForm(){
  const opened=new Set([...libraryForm.querySelectorAll('details[open][data-library-section]')].map(n=>n.getAttribute('data-library-section')));
  libraryForm.replaceChildren();
  const disclosure=(key,title,parent)=>{const n=el('details');n.setAttribute('data-library-section',key);n.open=opened.has(key);n.append(el('summary',null,title));parent.append(n);return n};
  if(libraryEditMode.value==='remove'||!libraryEditText.value)return;
  let def;try{def=JSON.parse(libraryEditText.value)}catch{return}
  if(def===null||typeof def!=='object'||Array.isArray(def))return;
  const kind=libraryEditKind.value;
  function change(path,value,op='edit',refresh=true){
   try{libraryEditText.value=gate.editDefinitionField(libraryEditText.value,path,value,op);libraryEditDirty=true;if(refresh)refreshLibraryForm();controls()}
   catch(e){status.textContent=String(e.message||e);refreshLibraryForm();controls()}
  }
  function lookup(path){let v=def;for(const k of path){if(v===null||typeof v!=='object'||!own(v,k))return undefined;v=v[k]}return v}
  function addProperty(parent,path,label,value){
   const exists=lookup(path)!==undefined;
   const b=el('button',null,exists?'Удалить поле: '+path.at(-1):label);b.setAttribute(exists?'data-library-remove-field':'data-library-add-field',JSON.stringify(path));b.onclick=()=>exists?change(path,null,'remove'):change(path,value,'add');parent.append(b)
  }
  function members(parent,path,title,choices,template,render){
   const box=el('fieldset');box.append(el('legend',null,title));parent.append(box);
   const current=lookup(path);if(current===null){const b=el('button',null,'Задать состав');b.onclick=()=>change(path,{});box.append(b);return}
   const group=current??{};
   for(const [key,value] of Object.entries(group)){
    const row=el(render?'fieldset':'div'),remove=el('button',null,'Удалить');remove.setAttribute('data-library-remove',JSON.stringify([...path,key]));remove.onclick=()=>change([...path,key],null,'remove');
    row.append(el(render?'legend':'span',null,key),remove);box.append(row);render?.(row,[...path,key],value)
   }
   const key=el(choices?'select':'input');key.setAttribute('data-library-new-key',JSON.stringify(path));key.setAttribute('aria-label','Новый ключ: '+title);
   if(choices)key.append(option('','—'),...choices.filter(k=>!own(group,k)).map(k=>option(k)));
   else key.placeholder='Новый ключ';
   const add=el('button',null,'Добавить');add.setAttribute('data-library-add',JSON.stringify(path));add.onclick=()=>{
    if(!key.value||own(group,key.value)){status.textContent='Укажите новый неповторяющийся ключ';return}
    change([...path,key.value],template(),'add')
   };box.append(key,add)
  }
  function field(parent,path,label,number=false,options=null){
   let v=def;
   for(const k of path){if(v===null||typeof v!=='object'||!own(v,k))return;v=v[k]}
   if(v!==null&&(number?typeof v!=='number':typeof v!=='string'))return;
   const n=el(options?'select':'input');if(options){
    const choices=options.slice();if(v!==null&&!choices.includes(v))choices.push(v);
    n.append(option('','Неизвестно'),...choices.map(k=>option(k)));n.value=v??''
   }else{if(number){n.type='number';n.step='any'}n.value=v===null?'':String(v);n.placeholder='Неизвестно'}
   n.setAttribute('data-library-field',JSON.stringify(path));n.setAttribute('aria-label',label);
   n.onchange=()=>{
    try{
     if(number&&n.validity.badInput)throw Error('Неверное число');
     const value=number?(n.value===''?null:n.valueAsNumber):options&&n.value===''?null:n.value;
     change(path,value,'edit',options!==null&&path.at(-1)==='type')
    }catch(e){status.textContent=String(e.message||e);refreshLibraryForm();controls()}
   };
   const row=el('label',null,label);row.append(n);parent.append(row)
  }
  const section=title=>{const box=el('fieldset');box.append(el('legend',null,title));libraryForm.append(box);return box};
  const vector=(parent,path,title)=>{
   addProperty(parent,path,'Задать '+title,[null,null,null]);if(lookup(path)===undefined)return;
   if(lookup(path)===null){const b=el('button',null,'Задать '+title);b.onclick=()=>change(path,[null,null,null]);parent.append(b);return}
   ['X','Y','Z'].forEach((a,i)=>field(parent,[...path,i],title+' '+a+' · мкм',true))
  };
  const options=group=>Object.keys(view?.library?.[group]??{}).sort();
  const ratings=(path,title,quantities,parent=libraryForm)=>{
   const box=disclosure('rating:'+JSON.stringify(path),title,parent);
   members(box,path,'Строки характеристик',null,()=>{
    const profile=options('profiles')[0]??'',mode=view?.library?.profiles?.[profile]?.currentKind;
    return {quantity:quantities[0],unit:quantities[0]==='current'?'A':'V',max:null,profile,source:null,when:{},basis:mode==='DC'?'DC_ABS':'AC_RMS'}
   },(parent,p,r)=>{
    const row=el('fieldset');row.append(el('legend',null,p.at(-1)+' · '+r.quantity+' · '+r.unit));parent.append(row);
    const quantity=el('select');quantity.append(...quantities.map(k=>option(k)));quantity.value=r.quantity;quantity.setAttribute('aria-label','Величина '+p.at(-1));quantity.onchange=()=>{
     try{let raw=gate.editDefinitionField(libraryEditText.value,[...p,'quantity'],quantity.value);libraryEditText.value=gate.editDefinitionField(raw,[...p,'unit'],quantity.value==='current'?'A':'V');libraryEditDirty=true;refreshLibraryForm();controls()}catch(e){status.textContent=String(e.message||e)}
    };row.append(quantity);
    field(row,[...p,'max'],'Предел · '+r.unit,true);
    field(row,[...p,'profile'],'Профиль',false,options('profiles'));
    field(row,[...p,'source'],'Источник',false,options('sources'));
    field(row,[...p,'basis'],'Базис',false,['DC_ABS','AC_RMS']);
    for(const k of ['maxGroupedCables','maxLoadedCores'])field(row,[...p,'when',k],k,true);
    field(row,[...p,'when','installation'],'Способ прокладки');
    for(const k of ['ambientC','sectionMm2'])for(const i of [0,1])field(row,[...p,'when',k,i],k+' '+(i===0?'min':'max'),true);
    addProperty(row,[...p,'when','ambientC'],'Добавить температурный диапазон',[null,null]);
    if(kind==='conductorTypes'||kind==='cableTypes')addProperty(row,[...p,'when','installation'],'Добавить способ прокладки','');
    if(kind==='cableTypes'&&r.quantity==='current')for(const [k,label] of [['maxGroupedCables','Число совместно проложенных кабелей'],['maxLoadedCores','Число нагруженных жил']])addProperty(row,[...p,'when',k],label,null);
    if(kind==='moduleTypes'&&r.quantity==='current')addProperty(row,[...p,'when','sectionMm2'],'Добавить диапазон сечений',[null,null])
   })
  };
  if(kind==='moduleTypes'){
   const box=section('Габариты и клеммы');vector(box,['sizeUm'],'Размер');addProperty(box,['widthUm'],'Задать монтажную ширину',null);field(box,['widthUm'],'Монтажная ширина, мкм',true);
   const facade=el('select');facade.append(option('','Нейтральный'),...gate.facades.map(k=>option(k,facadeLabels[k])));facade.value=def.facade??'';facade.setAttribute('aria-label','Вид фасада');facade.onchange=()=>{if(facade.value)change(['facade'],facade.value,own(def,'facade')?'edit':'add');else if(own(def,'facade'))change(['facade'],null,'remove')};box.append(labelled('Условный фасад',facade),facade);
   members(box,['terminals'],'Клеммы',null,()=>({}),(parent,p,t)=>{
    vector(parent,[...p,'pointUm'],'Клемма '+p.at(-1));ratings([...p,'limits'],'Пределы клеммы '+p.at(-1),['current'],parent);
    const path=[...p,'attachment'];const a=disclosure('attachment:'+JSON.stringify(path),'Присоединение',parent);
    addProperty(a,path,'Задать ограничения присоединения',{source:null});
    if(t.attachment===null){const b=el('button',null,'Задать ограничения присоединения');b.onclick=()=>change(path,{source:null});a.append(b)}
    else if(t.attachment!==undefined){
     field(a,[...path,'source'],'Источник',false,options('sources').filter(k=>view.library.sources[k].kind==='synthetic'));
     addProperty(a,[...path,'maxEnds'],'Задать число концов',null);field(a,[...path,'maxEnds'],'Максимум концов',true);
     addProperty(a,[...path,'sectionMm2'],'Задать диапазон сечений',[null,null]);for(const i of [0,1])field(a,[...path,'sectionMm2',i],'Сечение '+(i?'max':'min')+', мм²',true);
     members(a,[...path,'materials'],'Материалы',null,()=>true)
    }
   });
   const terminals=Object.keys(def.terminals??{});
   members(box,['ports'],'Порты',null,()=>({}),(parent,p)=>members(parent,p,'Клеммы порта '+p.at(-1),terminals,()=>true));
   members(box,['parts'],'Внутренние аппараты',null,()=>({type:''}),(parent,p)=>field(parent,[...p,'type'],'Тип '+p.at(-1),false,options('moduleTypes')));
   const child=Object.entries(def.parts??{}).flatMap(([k,v])=>Object.keys(view?.library?.moduleTypes?.[v.type]?.terminals??{}).map(t=>[k,t]));
   const childField=(parent,path,title)=>{
    const control=el('select');control.append(option('','—'),...child.map(a=>option(JSON.stringify(a),a.join(' / '))));
    const v=lookup(path);if(v&&child.some(a=>JSON.stringify(a)===JSON.stringify(v)))control.value=JSON.stringify(v);
    control.setAttribute('aria-label',title);control.setAttribute('data-library-field',JSON.stringify(path));control.onchange=()=>{if(control.value)change(path,JSON.parse(control.value),'edit',false)};
    const row=el('label',null,title);row.append(control);parent.append(row)
   };
   for(const [group,title] of [['fixed','Проводящие участки'],['insulation','Изоляция']])members(box,[group],title,null,()=>({ends:['',''],limits:{}}),(parent,p)=>{
    for(const i of [0,1])field(parent,[...p,'ends',i],p.at(-1)+' · конец '+(i+1),false,terminals);
    ratings([...p,'limits'],title+' '+p.at(-1),[group==='fixed'?'current':'workingVoltage'],parent)
   });
   members(box,['bindings'],'Связи с внутренними клеммами',terminals,()=>({target:['',''],limits:{}}),(parent,p)=>{
    childField(parent,[...p,'target'],'Клемма '+p.at(-1));ratings([...p,'limits'],'Связь '+p.at(-1),['current'],parent)
   });
   members(box,['wires'],'Внутренние провода',null,()=>({ends:[['',''],['','']],type:''}),(parent,p)=>{
    field(parent,[...p,'type'],'Тип '+p.at(-1),false,options('conductorTypes'));for(const i of [0,1])childField(parent,[...p,'ends',i],p.at(-1)+' · конец '+(i+1))
   });
   const advanced=disclosure('advanced','Внутренние кабели, монтаж, величины и режимы',libraryForm);
   const descendants=[];let visited=0;
   function visit(t,path,active){
    if(++visited>512||descendants.length>=512)return;
    for(const k of Object.keys(t.terminals??{})){if(descendants.length>=512)break;descendants.push([...path,k])}
    for(const [k,v] of Object.entries(t.parts??{})){
     if(visited>=512||descendants.length>=512)break;
     if(active.has(v.type))continue;const next=view?.library?.moduleTypes?.[v.type];if(next)visit(next,[...path,k],new Set([...active,v.type]))
    }
   }
   visit(def,[],new Set([libraryEditKey.value]));
   const relativeField=(parent,path,title,choices,nullable=false)=>{
    const n=el('select');n.append(option('',nullable?'Не назначен':'—'),...choices.map(a=>option(gate.addressKey(a),addressText(a))));
    const v=lookup(path);if(Array.isArray(v)&&v.every(k=>typeof k==='string'&&k.length))n.value=gate.addressKey(v);
    n.setAttribute('data-library-field',JSON.stringify(path));n.setAttribute('aria-label',title);n.onchange=()=>{if(n.value||nullable)change(path,n.value?gate.addressSegments(n.value):null,'edit',false)};
    const row=el('label',null,title);row.append(n);parent.append(row)
   };
   members(advanced,['internalCables'],'Внутренние кабели',null,()=>({type:'',lengthM:null,assignments:{}}),(parent,p,c)=>{
    field(parent,[...p,'type'],'Тип кабеля',false,options('cableTypes'));field(parent,[...p,'lengthM'],'Длина типа, м',true);
    members(parent,[...p,'assignments'],'Назначения жил',Object.keys(view?.library?.cableTypes?.[c.type]?.cores??{}),()=>({ends:[null,null]}),(row,a)=>{
     for(const i of [0,1])relativeField(row,[...a,'ends',i],'Конец '+(i+1),descendants.filter(v=>v.length>1),true)
    })
   });
   members(advanced,['mountAccess'],'Доступные снаружи клеммы',descendants.map(gate.addressKey),()=>true);
   members(advanced,['innerMountAccess'],'Доступные изнутри клеммы',terminals,()=>true);
   members(advanced,['powerBoundaries'],'Границы мощности',null,()=>({terminals:{}}),(parent,p,v)=>{
    members(parent,[...p,'terminals'],'Клеммы границы',terminals,()=>true);
    addProperty(parent,[...p,'phaseOrder'],'Задать порядок фаз A/B/C',['','','']);
    for(let i=0;i<3;i++)field(parent,[...p,'phaseOrder',i],'Фаза '+['A','B','C'][i],false,Object.keys(v.terminals??{}))
   });
   const units=['1','V','A','s','K','degC','1/s','W','J/K'];
   const quantityTemplate={voltage:()=>({domain:'real',unit:'V',across:['','']}),current:()=>({domain:'real',unit:'A',through:'',positive:'into'}),state:()=>({domain:'real',unit:'1',role:'state'})};
   members(advanced,['quantities'],'Физические величины',null,quantityTemplate.voltage,(parent,p,v)=>{
    const n=el('select');n.append(option('voltage','Напряжение'),option('current','Ток'),option('state','Переменная состояния'));n.value=v.role==='state'?'state':v.unit==='A'?'current':'voltage';
    n.setAttribute('aria-label','Вид величины');n.onchange=()=>change(p,quantityTemplate[n.value]());parent.append(n);
    if(v.role==='state')field(parent,[...p,'unit'],'Единица',false,units);
    else if(v.unit==='A'){field(parent,[...p,'through'],'Клемма',false,terminals);field(parent,[...p,'positive'],'Знак',false,['into','out'])}
    else for(const i of [0,1])field(parent,[...p,'across',i],'Клемма '+(i+1),false,terminals);
    if(v.role!=='state'){addProperty(parent,[...p,'acCoordinate'],'Задать AC-координату','real');field(parent,[...p,'acCoordinate'],'AC-координата',false,['real','imag','a','b'])}
   });
   const behavior=disclosure('behavior','Дискретные режимы и законы',advanced);
   addProperty(behavior,['behavior'],'Добавить поведение',{parameters:{},inputs:{},modes:{},transitions:{}});
   if(def.behavior){
    const b=def.behavior,states=Object.keys(def.quantities??{}).filter(k=>def.quantities[k].role==='state'),symbols=['t',...Object.keys(def.quantities??{}),...Object.keys(b.parameters),...Object.keys(b.inputs)];
    const literal=()=>['num',null,'1'],relation=()=>['eq',literal(),literal()];
    function expression(parent,path,kind='value',depth=0){
     if(depth>32){parent.append(el('p',null,'Слишком глубокое выражение для экранного редактора'));return}
     const v=lookup(path);if(!Array.isArray(v)){parent.append(el('p',null,'Неверное выражение'));return}
     const box=el('fieldset'),op=el('select'),choices=kind==='eq'?['eq']:kind==='relation'?['eq','ge','le','gt']:['ref','num','d','add','sub','mul','div'];
     box.append(el('legend',null,kind==='value'?'Выражение':'Отношение'));op.append(...choices.map(k=>option(k,({eq:'=',ge:'≥',le:'≤',gt:'>',ref:'Ссылка',num:'Константа',d:'Производная',add:'+',sub:'−',mul:'×',div:'÷'})[k])));op.value=v[0];op.setAttribute('aria-label','Оператор выражения');op.setAttribute('data-library-expression',JSON.stringify(path));box.append(op);parent.append(box);
     op.onchange=()=>{const k=op.value;change(path,k==='ref'||k==='d'?[k,'']:k==='num'?literal():[k,literal(),literal()])};
     if(v[0]==='num'){field(box,[...path,1],'Значение',true);field(box,[...path,2],'Единица',false,units)}
     else if(v[0]==='ref'||v[0]==='d')field(box,[...path,1],'Величина',false,v[0]==='d'?states:symbols);
     else{expression(box,[...path,1],'value',depth+1);expression(box,[...path,2],'value',depth+1)}
    }
    members(behavior,['behavior','parameters'],'Параметры',null,()=>({unit:'1',value:null}),(parent,p)=>{field(parent,[...p,'unit'],'Единица',false,units);field(parent,[...p,'value'],'Значение',true)});
    members(behavior,['behavior','inputs'],'Входы',null,()=>({unit:'1'}),(parent,p)=>field(parent,[...p,'unit'],'Единица',false,units));
    members(behavior,['behavior','contacts'],'Контакты',null,()=>({ends:['',''],limits:{}}),(parent,p)=>{
     for(const i of [0,1])field(parent,[...p,'ends',i],'Клемма '+(i+1),false,terminals);ratings([...p,'limits'],'Пределы контакта',['current'],parent)
    });
    members(behavior,['behavior','modes'],'Режимы',null,()=>({equations:{},constraints:{},closedContacts:{}}),(parent,p)=>{
     members(parent,[...p,'closedContacts'],'Замкнутые контакты',Object.keys(b.contacts??{}),()=>true);
     members(parent,[...p,'equations'],'Уравнения',null,relation,(row,path)=>expression(row,path,'eq'));
     members(parent,[...p,'constraints'],'Ограничения',null,relation,(row,path)=>expression(row,path,'relation'))
    });
    members(behavior,['behavior','transitions'],'Переходы',null,()=>({from:'',to:'',guard:relation()}),(parent,p)=>{
     field(parent,[...p,'from'],'Из режима',false,Object.keys(b.modes));field(parent,[...p,'to'],'В режим',false,Object.keys(b.modes));
     expression(parent,[...p,'guard'],'relation');members(parent,[...p,'reset'],'Сброс переменных',states,literal,(row,path)=>expression(row,path))
    });
    members(behavior,['contactGroups'],'Группы контактов',null,()=>({members:{},maxClosed:null,source:null}),(parent,p)=>{
     members(parent,[...p,'members'],'Контакты группы',Object.keys(b.contacts??{}),()=>true);
     field(parent,[...p,'maxClosed'],'Максимум замкнутых',true);field(parent,[...p,'source'],'Источник',false,options('sources').filter(k=>view.library.sources[k].kind==='synthetic'))
    })
   }
  }else if(kind==='conductorTypes'){
   const box=section('Проводник');field(box,['material'],'Материал');field(box,['sectionMm2'],'Сечение, мм²',true);ratings(['limits'],'Допустимые характеристики',['current','voltageToEarth'])
  }else if(kind==='cableTypes'){
   const box=section('Жилы');members(box,['cores'],'Состав кабеля',null,()=>({type:''}),(parent,p)=>field(parent,[...p,'type'],'Жила '+p.at(-1),false,options('conductorTypes')));
   ratings(['limits'],'Допустимые характеристики кабеля',['current','voltageToEarth','voltageBetweenCores'])
  }else if(kind==='profiles'){
   const box=section('Расчётный профиль'),mode=el('select');mode.append(...['DC','AC1','AC3'].map(k=>option(k)));mode.value=def.currentKind;mode.onchange=()=>{try{let raw=gate.editDefinitionField(libraryEditText.value,['currentKind'],mode.value);if(mode.value==='DC'&&own(def,'frequencyHz'))raw=gate.editDefinitionField(raw,['frequencyHz'],null,'remove');else if(mode.value!=='DC'&&!own(def,'frequencyHz'))raw=gate.editDefinitionField(raw,['frequencyHz'],null,'add');libraryEditText.value=raw;libraryEditDirty=true;refreshLibraryForm();controls()}catch(e){status.textContent=String(e.message||e)}};box.append(labelled('Род тока',mode),mode);field(box,['description'],'Описание');field(box,['frequencyHz'],'Частота, Гц',true)
  }else if(kind==='sources'){
   const box=section('Происхождение характеристик'),source=el('select');source.append(option('synthetic','Синтетический'),option('document','Документ'));source.value=def.kind;source.onchange=()=>{try{let raw=gate.editDefinitionField(libraryEditText.value,['kind'],source.value);for(const k of ['revision','locator','sha256'])if(source.value==='document'&&!own(def,k))raw=gate.editDefinitionField(raw,[k],'','add');else if(source.value==='synthetic'&&own(def,k))raw=gate.editDefinitionField(raw,[k],null,'remove');libraryEditText.value=raw;libraryEditDirty=true;refreshLibraryForm();controls()}catch(e){status.textContent=String(e.message||e)}};box.append(labelled('Вид источника',source),source);for(const [k,l] of [['reference','Документ / ссылка'],['revision','Редакция'],['locator','Место в документе'],['sha256','SHA-256']])field(box,[k],l)
  }
 }
 libraryFormRefresh.onclick=()=>{refreshLibraryForm();libraryEditControls()};
 function libraryEditControls(){
  const blocked=busy||!view||workspace!=='library'||dirty()||layoutDirty()||networkDirty()||wireDraft!==null;
  const mode=libraryEditMode.value,create=mode==='create';
  libraryEditKind.disabled=libraryEditMode.disabled=blocked||libraryEditDirty;
  libraryEditExisting.disabled=blocked||create||libraryEditDirty;
  libraryEditKey.disabled=blocked||!create;libraryEditText.disabled=blocked||mode==='remove'||!libraryEditKey.value;
  libraryEditApply.disabled=blocked||!libraryEditKey.value||mode!=='remove'&&!libraryEditText.value.trim();
  libraryEditCancel.disabled=busy||!libraryEditDirty;
  libraryFormRefresh.disabled=blocked||mode==='remove';for(const n of libraryForm.querySelectorAll('input,select,button'))n.disabled=blocked||mode==='remove'
 }
 function resetLibraryEditor(){
  libraryEditDirty=false;
  const group=view?.library?.[libraryEditKind.value]??{},prev=libraryEditExisting.value;
  libraryEditExisting.replaceChildren(option('','—'),...Object.keys(group).sort().map(k=>option(k)));
  if(own(group,prev))libraryEditExisting.value=prev;
  const create=libraryEditMode.value==='create',key=create?'':libraryEditExisting.value;
  libraryEditKey.value=key;
  const empty={moduleTypes:{ports:{},terminals:{}},conductorTypes:{material:'',sectionMm2:null,limits:{}},cableTypes:{cores:{},limits:{}},profiles:{currentKind:'DC',description:'',source:'synthetic'},sources:{kind:'synthetic',reference:''}};
  libraryEditText.value=create?JSON.stringify(empty[libraryEditKind.value],null,2):key?JSON.stringify(group[key],null,2):'';
  refreshLibraryForm();libraryEditControls()
 }
 libraryEditKind.onchange=libraryEditMode.onchange=libraryEditExisting.onchange=()=>{resetLibraryEditor();controls()};
 libraryEditKey.oninput=()=>{libraryEditDirty=true;controls()};
 libraryEditText.oninput=()=>{libraryEditDirty=true;libraryForm.replaceChildren();controls()};
 libraryEditCancel.onclick=()=>{resetLibraryEditor();controls()};
 libraryEdit.ontoggle=()=>{if(libraryEditDirty&&!libraryEdit.open)libraryEdit.open=true};
 libraryEditApply.onclick=()=>{
  if(libraryEditApply.disabled)return;
  return commit(()=>gate.editLibrary(db,view,libraryEditKind.value,libraryEditKey.value,libraryEditMode.value,libraryEditText.value))
 };
 function libraryControls(){
  const blocked=busy||!selected()||pending()||workspace!=='library',cable=libraryKind.value==='cableTypes';
  libraryInitial.hidden=libraryInitialLabel.hidden=cable;libraryLength.hidden=libraryLengthLabel.hidden=!cable;
  const length=libraryLength.value===''?null:Number(libraryLength.value);
  libraryKind.disabled=blocked;libraryType.disabled=blocked||!libraryType.options.length;libraryKey.disabled=libraryInitial.disabled=libraryLength.disabled=blocked;
  libraryAdd.disabled=blocked||!libraryType.value||!libraryKey.value||own(selected()?.[cable?'cables':'nodes']??{},libraryKey.value)||cable&&length!==null&&(!Number.isFinite(length)||length<0);libraryEditControls()
 }
 function libraryChoice(){
  const group=view?.library?.[libraryKind.value]??{},value=own(group,libraryType.value)?group[libraryType.value]:null;
  libraryDefinition.textContent=value?JSON.stringify(value,null,2):'Нет шаблонов в общей библиотеке.';
  libraryControls()
 }
 function refreshLibrary(){
  const previous=libraryType.value,group=view?.library?.[libraryKind.value]??{};
  libraryType.replaceChildren(...Object.keys(group).sort().map(k=>option(k)));
  if(own(group,previous))libraryType.value=previous;
  libraryKey.value='';libraryInitial.value='';libraryLength.value='';
  libraryInfo.textContent='Включаются необходимые определения. Конфликты ключей разрешаются без изменения существующих экземпляров; каталог не изменяется.';
  libraryChoice();resetLibraryEditor()
 }
 libraryKind.onchange=refreshLibrary;libraryType.onchange=libraryChoice;libraryKey.oninput=libraryInitial.oninput=libraryLength.oninput=libraryControls;
 libraryAdd.onclick=()=>{
  if(libraryAdd.disabled)return;
  try{
   const kind=libraryKind.value,cable=kind==='cableTypes',initial=!cable&&libraryInitial.value.trim()?JSON.parse(libraryInitial.value):null;
   const length=cable&&libraryLength.value!==''?Number(libraryLength.value):null;
   return commit(()=>gate.includeLibraryInstance(db,view,id,kind,libraryType.value,libraryKey.value,initial,length))
  }catch(e){libraryInfo.textContent=String(e.message||e)}
 };
 function refreshInventory(){
  inventoryTable.replaceChildren();inventoryTotals.replaceChildren();inventoryStatus.textContent='';
  const p=selected();if(!p){inventoryStatus.textContent='Выберите проект';return}
  try{
   const {inventory,markingChoices,summary}=gate.inventoryView(p);
   for(const [label,v] of [['Аппараты',summary.totals.nodes.count],['Провода',summary.totals.wires.count],['Кабели',summary.totals.cables.count],['Жилы',summary.totals.cores.count]]){
    const tile=el('div');tile.append(el('strong',null,String(v)),el('span',null,label));inventoryTotals.append(tile)
   }
   const marks=new Map(markingChoices.map(m=>[JSON.stringify(m.address),m.marking]));
   const address=a=>a===null?'—':a.join(' / '),ends=v=>v===null?'Не назначены':v.map(address).join(' → '),length=v=>v===null?'Неизвестно':String(v);
   function table(title,headers,rows,aggregate=false){
    const box=el('section');box.className='studio-records';box.setAttribute('data-inventory-section',title);const t=el('table'),thead=el('thead'),head=el('tr'),tbody=el('tbody');t.className='data';
    for(const name of headers){const th=el('th',null,name);th.scope='col';head.append(th)}thead.append(head);
    for(const [key,values] of rows){const tr=el('tr');tr.setAttribute(aggregate?'data-inventory-summary':'data-inventory-address',key);for(const v of values){const td=el('td',null,typeof v==='object'?v.text:v);if(typeof v==='object')td.title=v.exact;tr.append(td)}tbody.append(tr)}
    t.append(thead,tbody);const panelHead=el('div');panelHead.className='panelhead';panelHead.append(el('h3',null,title+' · '+rows.length));box.append(panelHead,t);inventoryTable.append(box)
   }
   const metres=v=>rationalDisplay(v);
   const summaryRows=[];
   for(const [kind,title] of [['nodes','Аппараты'],['wires','Провода'],['cables','Кабели']]){
    const row=(key,label,v)=>[JSON.stringify([kind,key]),[title,label,String(v.count),kind==='nodes'?'—':metres(v.knownLengthM),kind==='nodes'?'—':String(v.unknownCount),kind==='nodes'?'—':metres(v.totalLengthM)]];
    summaryRows.push(row(null,'Всего',summary.totals[kind]));
    for(const [type,v] of Object.entries(summary.byType[kind]))summaryRows.push(row(type,type,v))
   }
   table('Сводная ведомость',['Группа','Тип','Количество','Известная длина, м','Неизвестных длин','Полная длина, м'],summaryRows,true);
   const nodes=Object.entries(inventory.nodes),wires=Object.entries(inventory.wires),cables=Object.entries(inventory.cables),cores=cables.flatMap(([,c])=>Object.values(c.cores));
   const mark=a=>{const m=marks.get(JSON.stringify(a));return m?gate.markingPalette[m.color][0]:'Неизвестна'};
   table('Аппараты',['Вхождение','Тип','Размещение','Состав'],nodes.map(([k,n])=>{
    const mount=p.physical.placements[gate.addressKey(n.address)],place=mount?.rail?p.physical.rails[mount.rail]?.place:mount?.place;
    const where=mount?.rail?place+' · '+mount.rail+' · '+mount.startUm/1000+' мм':place??(mount?'Внутри аппарата':'Не задано');
    return [k,[address(n.address),n.type,where,n.kind==='ASSEMBLY'?'Сборка':'Элемент']]
   }));
   table('Провода',['Адрес','Тип','Длина, м','Концы','Цвет'],wires.map(([k,w])=>[k,[address(w.address),w.type,length(w.lengthM),ends(w.ends),mark(w.address)]]));
   table('Кабели',['Адрес','Тип','Длина, м','Жил','Назначено / свободно / неполно'],cables.map(([k,c])=>[k,[address(c.address),c.type,length(c.lengthM),String(Object.keys(c.cores).length),['ASSIGNED','FREE','INCOMPLETE'].map(a=>Object.values(c.cores).filter(x=>x.assignment===a).length).join(' / ')]]));
   table('Жилы',['Адрес','Тип','Назначение','Концы','Цвет'],cores.map(c=>[JSON.stringify(c.address),[address(c.address),c.type,({FREE:'Свободна',INCOMPLETE:'Неполное',ASSIGNED:'Назначена'})[c.assignment],ends(c.ends),mark(c.address)]]));
   selectInventory(inventorySection);
   inventoryStatus.textContent='Проектные экземпляры, не закупочная или исполнительная ведомость. Жилы: '+summary.totals.cores.count+' (назначены '+summary.totals.cores.assigned+', неполные '+summary.totals.cores.incomplete+', свободные '+summary.totals.cores.free+'). Длина кабеля учитывается отдельно от жил. ≈ — округлённое отображение; точная рациональная величина доступна в подсказке.'
  }catch(e){inventoryStatus.textContent='Ведомость недоступна: '+String(e.message||e)}
 }
 const svg=(tag,attrs={},text)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n};
 const facadeLabels={breaker:'Автомат',changeover:'Переключатель',timer:'Реле времени',contactor:'Контактор',rcd:'УЗО',terminal:'Клемма',relay:'Реле',fuse:'Предохранитель',distribution:'Распределитель'};
 // Facade geometry is presentation only, scaled within the real device outline.
 // Original 2.2.57 facade styling (editor.js deviceFace / wiring.js drawBox).
 const facadeTone=kind=>({breaker:'#4b789d',rcd:'#578b74',changeover:'#bf782b',fuse:'#bf782b',distribution:'#bf782b',timer:'#7c6a8c',relay:'#7c6a8c',contactor:'#7c6a8c',terminal:'#578b74'})[kind]??'#91a39a';
 function deviceFace(g,box,kind,label,type){
  if(box.width<10||box.height<18)return;
  const f=svg('foreignObject',{...box,'pointer-events':'none'}),device=el('div');device.className='device drawnDevice';device.setAttribute('data-kind',kind==='changeover'?'ats':kind);device.style.setProperty('--tone',facadeTone(kind));
  const face=el('span');face.className='face';const tag=el('b',null,label);tag.setAttribute('data-board-node-label','true');const subtitle=el('small',null,facadeLabels[kind]??type);subtitle.setAttribute('data-board-node-type','true');face.append(tag,subtitle);device.append(face);
  if(kind!=='neutral'&&kind!=='terminal'&&kind!=='distribution'){const toggle=el('i');toggle.className='toggle';device.append(toggle)}
  f.append(device);g.append(f)
 }
 const short=s=>Array.from(s).length>48?Array.from(s).slice(0,45).join('')+'…':s;
 const portKey=a=>JSON.stringify(a);
 let wireWaypoints=[],wireCursorGhost=null,wireCursorFrame=null,wireCursorPoint=null;
 let markChoices=[],wireEnds=[],wireDraft=null,wireTerminalChoices=[],wireGhost=null,cableDirty=false,cableDraft=null,cableGhost=null,cableTerminals=[],cableFields=[];
 let physicalInventory=null,boards=[],owners=[],commonPlaces=[],unplaced=[],mountNodes=[],mountDrag=null,preferredBoard=null,routeScale=null,routeGhost=null,wireChoices=[],cableChoices=[],routeHandles=null,routeDrag=null;
 const structureGroup=()=>structureKind.value==='rail'?'rails':'places';
 function structureValues(){
  const p=selected(),kind=structureKind.value,group=structureGroup();
  return Object.entries(p?.physical[group]??{}).filter(([,v])=>group==='rails'||v.kind===kind).sort(([a],[b])=>a<b?-1:a>b?1:0)
 }
 function structureParents(){
  const kind=structureKind.value,expected={room:'building',board:'room',rail:'board'}[kind];
  return Object.entries(selected()?.physical.places??{}).filter(([,p])=>p.kind===expected).map(([k])=>k).sort()
 }
 function readStructureVector(value,count,positive){
  const parts=value.split(',').map(s=>s.trim());
  if(parts.length!==count||parts.some(s=>!/^\d+$/.test(s)))return null;
  const nums=parts.map(Number);return nums.every(n=>Number.isSafeInteger(n)&&(positive?n>0:n>=0))?nums:null
 }
 function structureCommand(){
  const kind=structureKind.value,group=structureGroup(),mode=structureMode.value;
  const key=mode==='edit'?structureExisting.value:structureKey.value;
  const size=readStructureVector(structureSize.value,kind==='rail'?1:3,true),origin=kind==='building'?null:readStructureVector(structureOrigin.value,3,false),parent=structureParent.value;
  if(!key||!size||kind!=='building'&&(!origin||!parent))return null;
  const value=kind==='rail'?{place:parent,lengthUm:size[0],originUm:origin}:kind==='building'?{kind,sizeUm:size}:{kind,parent,originUm:origin,sizeUm:size};
  return {group,mode,key,value}
 }
 function structureControls(){
  const blocked=busy||!selected()||pending()||!(workspace==='physical');
  const edit=structureMode.value==='edit',kind=structureKind.value;
  structureMode.disabled=structureKind.disabled=blocked;
  structureExisting.disabled=blocked||!edit||!structureValues().length;
  structureKey.disabled=blocked||edit;
  structureParent.disabled=blocked||edit||kind==='building';
  structureOrigin.disabled=blocked||kind==='building';
  structureSize.disabled=blocked;
  structureApply.disabled=blocked||!structureCommand()
 }
 function loadStructureRecord(){
  const value=structureValues().find(([k])=>k===structureExisting.value)?.[1];
  if(structureMode.value==='edit'&&value){
   structureKey.value=structureExisting.value;structureParent.value=value.parent??value.place??'';
   structureOrigin.value=value.originUm?.join(', ')??'';
   structureSize.value=structureGroup()==='rails'?String(value.lengthUm):value.sizeUm?.join(', ')??''
  }else{
   structureKey.value='';structureOrigin.value='';structureSize.value=''
  }
  structureControls()
 }
 function refreshStructure(){
  const existing=structureExisting.value,parent=structureParent.value;
  structureExisting.replaceChildren(option('','—'),...structureValues().map(([k])=>option(k)));
  structureParent.replaceChildren(option('','—'),...structureParents().map(k=>option(k)));
  if(structureValues().some(([k])=>k===existing))structureExisting.value=existing;
  if(structureParents().includes(parent))structureParent.value=parent;
  loadStructureRecord()
 }
 structureMode.onchange=structureKind.onchange=refreshStructure;
 structureExisting.onchange=loadStructureRecord;
 structureKey.oninput=structureParent.onchange=structureOrigin.oninput=structureSize.oninput=structureControls;
 structureApply.onclick=()=>{
  if(structureApply.disabled||busy||pending())return;
  const cmd=structureCommand();if(!cmd)return;
  return commit(()=>gate.changeStructure(db,view,id,cmd.group,cmd.mode,cmd.key,cmd.value),null,()=>{
   if(cmd.group==='places'&&cmd.value.kind==='board')preferredBoard=cmd.key;
   structureInfo.textContent='Подтверждена операция: '+JSON.stringify(cmd.key)
  })
 };
 const mountAddress=n=>gate.addressKey(n.address.slice(1));
 const activeMount=()=>mountNodes.find(n=>mountAddress(n)===mountSelect.value);
 const newMount=()=>unplaced.find(n=>JSON.stringify(n.address.slice(1))===mountNewNode.value);
 function mountCommand(){
  const create=mountMode.value==='create',n=create?newMount():activeMount();
  if(!n)return null;
  const key=mountAddress(n);
  let target;
  if(mountKind.value==='rail'){
   const offset=mountOffset.valueAsNumber;
   if(!railSelect.value||!Number.isSafeInteger(offset)||offset<0)return null;
   target={rail:railSelect.value,startUm:offset}
  }else{
   const origin=readStructureVector(mountOrigin.value,3,false);
   if(!mountBoard.value||!origin)return null;
   target={place:mountBoard.value,originUm:origin}
  }
  return {mode:create?'create':'edit',key,target}
 }
 function mountControls(){
  const blocked=busy||!selected()||otherPending()||!(workspace==='physical')||!boards.length||physicalScope.value!=='board'||boardViewMode!=='placement';
  const create=mountMode.value==='create',free=mountKind.value==='free',n=create?newMount():activeMount();
  mountExistingRow.hidden=create;mountNewRow.hidden=!create;mountRailRow.hidden=free;mountFreeRow.hidden=!free;mountRemove.hidden=create;
  mountMode.disabled=blocked||mountDirty;mountSelect.disabled=blocked||mountDirty||create||!mountNodes.length;
  mountNewNode.disabled=blocked||mountDirty||!create||!unplaced.length;
  mountKind.disabled=blocked||!n;
  railSelect.disabled=mountOffset.disabled=blocked||!n||free;
  mountBoard.disabled=mountOrigin.disabled=blocked||!n||!free;
  mountApply.disabled=blocked||!mountDirty||!mountCommand();mountRemove.disabled=blocked||mountDirty||create||!activeMount();mountDiscard.disabled=busy||!mountDirty
 }
 function paintDevice(n){
  deviceInspect.replaceChildren();deviceInspect.hidden=physicalScope.value!=='board';
  const owner=n?.address.slice(1),sameOwner=a=>!!owner&&Array.isArray(a)&&portKey(a.slice(0,-1))===portKey(owner);
  const links=n&&physicalInventory?gate.conductorSubjects(physicalInventory).filter(w=>w.ends?.some(sameOwner)):[];
  const linked=new Set(links.map(w=>portKey(w.address)));
  boardSvg.dataset.hasDevice=String(!!n);
  for(const line of boardSvg.querySelectorAll('[data-board-conductor],[data-board-wire],[data-board-route-decoration]')){
   const address=line.getAttribute('data-board-conductor')??line.getAttribute('data-board-decoration-address')??portKey(['external',line.getAttribute('data-board-wire')??line.getAttribute('data-board-route-decoration')]);
   line.classList.toggle('studio-device-wire',linked.has(address))
  }
  for(const dot of boardSvg.querySelectorAll('[data-board-terminal]'))dot.classList.toggle('studio-device-terminal',sameOwner(JSON.parse(dot.getAttribute('data-board-terminal'))));
  if(!n){deviceInspect.append(el('p',null,'Выберите аппарат на полотне.'));return}
  const title=el('h4','studio-device-name',owner.join(' / ')),def=selected().moduleTypes[n.type];
  const identity=el('div'),idicon=el('span'),desc=el('div');identity.className='identity';idicon.className='idicon';idicon.append(uiIcon('chip'));desc.append(title,el('p','studio-device-type',n.type));identity.append(idicon,desc);deviceInspect.append(identity);
  const props=el('dl');props.className='props';
  for(const [k,v] of [['Размеры, мм',n.sizeUm?.map(x=>Number(x)/1000).join(' × ')??'неизвестны'],['Рейка',n.rail?.[1]??'Свободное размещение'],['Смещение, мм',n.rail?String(Number(n.startUm)/1000):'—'],['Клеммы',String(Object.keys(def.terminals).length)],['Физические связи',String(links.length)]]){
   props.append(el('dt',null,k),el('dd',null,v))
  }
  const actions=el('div');actions.className='insbuttons';const properties=withIcon(el('button',null,'Свойства'),'edit'),connect=withIcon(el('button',null,'Соединить'),'link');properties.onclick=()=>{if(!busy&&!pending()){setBoardMode('placement')}jumpTo(mountTools)};connect.onclick=()=>jumpTo(wireCreate);actions.append(properties,connect);
  const related=el('h4',null,'Смежные клеммы');related.className='eyebrow';
  deviceInspect.append(props,actions,related);
  const list=el('ul','studio-device-links');
  for(const w of links){
   const a=w.ends.find(sameOwner),b=w.ends.find(x=>x!==a),item=el('li');
   item.setAttribute('data-device-link',portKey(w.address));const trace=el('button',null,w.address.slice(1).join(' / ')+' · '+a.at(-1)+' → '+(b?.join(' / ')??'не назначена'));
   trace.className='wiring-link';trace.onclick=()=>selectBoardConductor(w);item.append(trace);
   const target=b&&mountNodes.find(x=>portKey(x.address.slice(1))===portKey(b.slice(0,-1)));
   if(target&&target!==n){const button=withIcon(el('button',null,'Выбрать '+b.slice(0,-1).join(' / ')),'link');button.className='linkchip';button.onclick=()=>{if(busy||pending())return;mountMode.value='edit';mountSelect.value=mountAddress(target);mountChoice()};item.append(button)}
   list.append(item)
  }
  deviceInspect.append(list);if(!links.length)deviceInspect.append(el('p',null,'Физические проводники не заданы.'));
  const terminalList=el('details');terminalList.append(el('summary',null,'Клеммы аппарата'));const names=el('ul');
  for(const k of Object.keys(def.terminals).sort())names.append(el('li',null,k));terminalList.append(names);deviceInspect.append(terminalList)
 }
 function placementChanged(){
  const n=activeMount(),cmd=mountCommand();
  if(!cmd||cmd.mode==='create'||!n)return true;
  const target=cmd.target;
  return n.rail?target.rail!==n.rail[1]||target.startUm!==Number(n.startUm):
   target.place!==boardSelect.value||!target.originUm||!n.originUm||target.originUm.some((v,i)=>v!==Number(n.originUm[i]))
 }
 function selectMounted(n){
  if(busy||pending())return false;
  wiringSelection.hidden=true;wiringSelection.removeAttribute('data-selected-conductor');
  for(const line of boardSvg.querySelectorAll('.studio-wiring-selected'))line.classList.remove('studio-wiring-selected');
  mountMode.value='edit';mountSelect.value=mountAddress(n);mountChoice();return true
 }
 function selectBoardConductor(w){
  if(busy||pending())return;
  const address=portKey(w.address);
  for(const n of boardSvg.querySelectorAll('[data-board-conductor],[data-board-decoration-address]'))n.classList.toggle('studio-wiring-selected',(n.getAttribute('data-board-conductor')??n.getAttribute('data-board-decoration-address'))===address);
  wiringSelection.hidden=false;wiringSelection.replaceChildren(el('h4',null,'Проводник '+w.address.slice(1).join(' / ')),el('p',null,w.ends?.map(a=>a?.join(' / ')??'не назначена').join(' → ')??'Свободная жила'));
  wiringSelection.setAttribute('data-selected-conductor',address);
  if(w.address[0]==='external'&&wireChoices.some(v=>v.id===w.address[1])){
   const edit=el('button',null,'Физическая трасса');
   edit.onclick=()=>{if(!setBoardMode('placement'))return;routeKind.value='wire';resetRouteChoices();routeSelect.value=w.address[1];routeTools.open=true;routeChoice();jumpTo(routeTools)};
   wiringSelection.append(edit)
  }
  const network=el('button',null,'Показать в сети');network.onclick=()=>{if(activateNetwork('detail')){detailWire.value=address;detailSelection()}};wiringSelection.append(network)
 }
 function mountChoice(){
  const create=mountMode.value==='create',n=create?newMount():activeMount();
  if(create)mountKind.value='free';
  else if(n)mountKind.value=n.rail?'rail':'free';
  railSelect.value=n?.rail?.[1]??'';
  mountOffset.value=n?.rail?String(n.startUm):'';
  mountBoard.value=boardSelect.value;
  mountOrigin.value=!create&&n&&!n.rail?n.originUm?.join(', ')??'':'';
  mountInfo.textContent=n?'Выбран '+JSON.stringify(n.address.slice(1))+(create?'; размещение отсутствует':n.rail?'; исходная рейка '+JSON.stringify(n.rail[1]):'; свободное размещение'):'Выберите аппарат.';
  for(const g of boardSvg.querySelectorAll('[data-board-node]')){
   const active=!create&&n&&g.getAttribute('data-board-node')===portKey(n.address);
   g.setAttribute('aria-pressed',String(!!active));g.firstElementChild.setAttribute('stroke-width',active?'2.5':'1')
  }
  paintDevice(create?null:n);mountControls()
 }
 function cancelMountDrag(){
  if(!mountDrag)return;
  const d=mountDrag;mountDrag=null;d.ghost.remove();d.target?.removeAttribute('data-mount-drop');
  if(boardSvg.hasPointerCapture(d.pointerId))boardSvg.releasePointerCapture(d.pointerId)
 }
 function resetMount(b){
  cancelMountDrag();mountDirty=false;mountNodes=b?.nodes??[];
  mountMode.value='edit';mountKind.value='rail';
  mountSelect.replaceChildren(option('','—'),...mountNodes.map(n=>option(mountAddress(n),JSON.stringify(n.address.slice(1)))));
  mountNewNode.replaceChildren(option('','—'),...unplaced.map(n=>option(JSON.stringify(n.address.slice(1)),JSON.stringify(n.address.slice(1))+(n.sizeUm===null?' (размер неизвестен)':''))));
  railSelect.replaceChildren(option('','—'),...boards.flatMap(board=>board.rails.map(rail=>option(rail.address[1],JSON.stringify(board.id)+' / '+JSON.stringify(rail.address[1])))));
  mountBoard.replaceChildren(option('','—'),...boards.map(board=>option(board.id)));
  mountChoice()
 }
 function mountScreen(e){
  const pt=boardSvg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
  const matrix=boardSvg.getScreenCTM();if(!matrix)throw Error('BOARD_VIEWPORT');
  const p=pt.matrixTransform(matrix.inverse());return [p.x,p.y]
 }
 function startMountDrag(e,n,scale,box){
  if(e.button!==0||busy||pending()||!(workspace==='physical')||mountDrag||routeDrag)return;
  if(!selectMounted(n))return;
  if(boardViewMode!=='placement')return;
  e.preventDefault();e.stopPropagation();
  const ghost=svg('rect',{...box,fill:'none',stroke:'#15803d','stroke-width':2,'stroke-dasharray':'5 3','pointer-events':'none'});
  ghost.setAttribute('visibility','hidden');
  boardSvg.append(ghost);mountDrag={pointerId:e.pointerId,client:[e.clientX,e.clientY],start:mountScreen(e),origin:n.rail?Number(n.startUm):n.originUm.map(Number),free:!n.rail,rail:n.rail?.[1]??null,scale,x:box.x,y:box.y,ghost,head:view.head,project:id,board:boardSelect.value};
  try{boardSvg.setPointerCapture(e.pointerId)}catch(err){cancelMountDrag();mountInfo.textContent='Перемещение недоступно: '+String(err.message||err)}
 }
 // Rail targeting is presentation hit-testing, not a second mounting model.
 function railDrop(d,x,y){
  const b=boards.find(b=>b.id===d.board),left=d.x+x-d.start[0],top=d.y+y-d.start[1],tolerance=10;
  const candidates=(b?.rails??[]).filter(r=>r.originUm!==null&&r.sizeUm!==null).map(r=>{
   const [u,v]=r.originUm.map(Number),start=20+u*d.scale,end=start+Number(r.sizeUm[0])*d.scale,ry=20+v*d.scale;
   return {id:r.address[1],start,end,y:ry,distance:Math.abs(top-ry)}
  }).filter(r=>r.id!==d.rail&&r.distance<=tolerance&&left>=r.start&&left<=r.end).sort((a,b)=>a.distance-b.distance);
  return candidates.length&&!(candidates.length>1&&candidates[0].distance===candidates[1].distance)?candidates[0]:null
 }
 function boardDrop(e,d){
  const button=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-studio-board-nav]');
  return button&&boardNav.contains(button)&&!button.disabled&&button.getAttribute('data-studio-board-nav')!==d.board?button:null
 }
 boardSvg.addEventListener('pointermove',e=>{
  if(!mountDrag||mountDrag.pointerId!==e.pointerId)return;
  const d=mountDrag;
  if(!d.moved&&Math.hypot(e.clientX-d.client[0],e.clientY-d.client[1])<4)return;
  d.moved=true;
  const [x,y]=mountScreen(e),rail=railDrop(d,x,y),target=boardDrop(e,d);
  if(d.target!==target){d.target?.removeAttribute('data-mount-drop');d.target=target;target?.setAttribute('data-mount-drop','true')}
  d.ghost.setAttribute('visibility',target?'hidden':'visible');
  d.ghost.setAttribute('x',d.x+x-d.start[0]);
  d.ghost.setAttribute('y',rail?rail.y:d.free?d.y+y-d.start[1]:d.y);
  d.ghost.setAttribute('stroke',rail?'#b87524':'#15803d')
 });
 boardSvg.addEventListener('pointerup',e=>{
  if(!mountDrag||mountDrag.pointerId!==e.pointerId)return;
  const d=mountDrag,target=boardDrop(e,d),hit=document.elementFromPoint(e.clientX,e.clientY),[x,y]=mountScreen(e),dx=(x-d.start[0])/d.scale,dy=(y-d.start[1])/d.scale,rail=railDrop(d,x,y);cancelMountDrag();
  const snap=v=>Math.round(v/1000)*1000;
  if(busy||pending()||view?.head!==d.head||id!==d.project||boardSelect.value!==d.board||boardViewMode!=='placement')return;
  if(Math.hypot(e.clientX-d.client[0],e.clientY-d.client[1])<4){controls();return}
  if(target){
   mountDirty=true;mountKind.value='free';mountBoard.value=target.getAttribute('data-studio-board-nav');mountOrigin.value='';railSelect.value='';mountOffset.value='';
   mountInfo.textContent='Выбран целевой щит '+mountBoard.value+'. Задайте позицию XYZ или рейку; запись не выполнена.';controls();return
  }
  if(!boardSvg.contains(hit)||x===d.start[0]&&y===d.start[1]){controls();return}
  if(rail){
   mountKind.value='rail';railSelect.value=rail.id;mountOffset.value=String(snap((d.x+x-d.start[0]-rail.start)/d.scale));
   mountInfo.textContent='Выбрана рейка '+rail.id+'; запись не выполнена.'
  }else if(d.free){
   const origin=[d.origin[0]+snap(dx),d.origin[1]+snap(dy),d.origin[2]];
   mountOrigin.value=origin.join(', ');mountInfo.textContent='Выбрано положение '+JSON.stringify(origin)+' мкм; запись не выполнена.'
  }else{
   const offset=d.origin+snap(dx);mountOffset.value=String(offset);mountInfo.textContent='Выбрано смещение '+offset+' мкм; запись не выполнена.'
  }
  mountDirty=placementChanged();
  if(!mountDirty)mountChoice();
  controls()
 });
 for(const event of ['pointercancel','lostpointercapture'])boardSvg.addEventListener(event,e=>{if(mountDrag?.pointerId===e.pointerId)cancelMountDrag()});
 mountMode.onchange=()=>{
  mountSelect.value=mountNewNode.value='';mountChoice()
 };
 mountSelect.onchange=mountNewNode.onchange=mountChoice;
 mountKind.onchange=mountBoard.onchange=railSelect.onchange=mountOrigin.oninput=mountOffset.oninput=()=>{mountDirty=placementChanged();if(!mountDirty)mountChoice();controls()};
 mountDiscard.onclick=()=>{if(mountDiscard.disabled)return;mountDirty=false;mountChoice();controls()};
 mountApply.onclick=()=>{
  if(mountApply.disabled||busy||otherPending())return;
  const cmd=mountCommand(),from=boardSelect.value;
  const to=cmd.target.place??boards.find(b=>b.rails.some(r=>r.address[1]===cmd.target.rail))?.id;
  return commit(()=>gate.changePlacement(db,view,id,cmd.mode,from,cmd.key,cmd.target),null,()=>{preferredBoard=to??null})
 };
 mountRemove.onclick=()=>{
  if(mountRemove.disabled||busy||pending())return;
  const n=activeMount(),from=boardSelect.value;
  return commit(()=>gate.changePlacement(db,view,id,'remove',from,mountAddress(n),null))
 };
 function routeInput(){
  const lines=routePoints.value.trim().split(/\r?\n/),pts=lines.map(s=>readStructureVector(s,3,false));
  return pts.length>=2&&pts.every(Boolean)?pts:null
 }
 function routeDraft(){
  const pts=routeInput();
  return pts&&pts.slice(1).every((p,i)=>p.filter((x,j)=>x!==pts[i][j]).length===1)?pts:null
 }
 const routeChoices=()=>routeKind.value==='cable'?cableChoices:wireChoices;
 const internalMode=()=>physicalScope.value==='owner';
 const commonMode=()=>physicalScope.value==='common';
 const routeFrameId=()=>JSON.stringify([physicalScope.value,internalMode()?ownerSelect.value:commonMode()?placeSelect.value:boardSelect.value]);
 function routeControls(){
  const blocked=busy||!selected()||pending()||!(workspace==='physical')||!routeTools.open;
  const wire=routeChoices().find(w=>w.id===routeSelect.value);
  physicalScope.disabled=busy||!selected()||pending()||!(workspace==='physical');
  boardSelect.disabled=physicalScope.disabled||physicalScope.value!=='board'||!boards.length;
  ownerSelect.disabled=physicalScope.disabled||!owners.length||!internalMode();
  placeSelect.disabled=physicalScope.disabled||!commonPlaces.length||!commonMode();
  routeKind.disabled=blocked;
  routeSelect.disabled=blocked||!routeChoices().length;
  routePoints.disabled=blocked||!wire;
  routeAuto.disabled=blocked||!wire||routeKind.value==='cable'&&!routeInput();
  routeApply.disabled=blocked||!wire||!routeDraft()||routeScale===null
 }
 function routePolylineSvg(points,attrs){
  return svg('polyline',{points:points.map(p=>[20+p[0]*1000*routeScale,20+p[1]*1000*routeScale].join(',')).join(' '),fill:'none','pointer-events':'none','vector-effect':'non-scaling-stroke',...attrs})
 }
 function cancelRouteDrag(){
  if(!routeDrag)return;
  const d=routeDrag;routeDrag=null;
  if(boardSvg.hasPointerCapture(d.pointerId))boardSvg.releasePointerCapture(d.pointerId)
 }
 function routePointer(e){return mountScreen(e)}
 function startRouteDrag(e,segment,points){
  if(e.button!==0||busy||pending()||!(workspace==='physical')||!routeTools.open||routeDrag||mountDrag||routeScale===null)return;
  e.preventDefault();e.stopPropagation();
  routeDrag={pointerId:e.pointerId,segment,points,origin:routePointer(e),scale:routeScale,head:view.head,project:id,board:routeFrameId(),wire:routeSelect.value,kind:routeKind.value};
  try{boardSvg.setPointerCapture(e.pointerId)}catch(err){cancelRouteDrag();routeInfo.textContent=String(err.message||err)}
 }
 function routeDragged(e,d){
  const p=routePointer(e),delta=Math.round((p[d.segment.shift]-d.origin[d.segment.shift])/(1000*d.scale));
  return gate.slideWireSegment(d.points,d.segment.index,delta)
 }
 boardSvg.addEventListener('pointermove',e=>{
  if(!routeDrag||routeDrag.pointerId!==e.pointerId)return;
  try{
   const pts=routeDragged(e,routeDrag);
   routeGhost?.setAttribute('points',pts.map(p=>[20+p[0]*1000*routeScale,20+p[1]*1000*routeScale].join(',')).join(' '))
  }catch{ /* invalid intermediate draft is not applied */ }
 });
 boardSvg.addEventListener('pointerup',e=>{
  if(!routeDrag||routeDrag.pointerId!==e.pointerId)return;
  const d=routeDrag;cancelRouteDrag();
  if(busy||pending()||view?.head!==d.head||id!==d.project||routeFrameId()!==d.board||routeSelect.value!==d.wire||routeKind.value!==d.kind){routePreview();return}
  try{
   const pts=routeDragged(e,d);routePoints.value=pts.map(p=>p.join(', ')).join('\n');
   routeInfo.textContent='Перемещён сегмент; запись не выполнена.'
  }catch(err){routeInfo.textContent=String(err.message||err)}
  routePreview()
 });
 for(const event of ['pointercancel','lostpointercapture'])boardSvg.addEventListener(event,e=>{if(routeDrag?.pointerId===e.pointerId){cancelRouteDrag();routePreview()}});
 function routePreview(){
  cancelRouteDrag();routeGhost?.remove();routeGhost=null;routeHandles?.remove();routeHandles=null;
  const pts=routeDraft();
  if(pts&&routeScale!==null&&routeTools.open){
   routeGhost=routePolylineSvg(pts,{'data-wire-draft':'true',stroke:'#15803d','stroke-width':2,'stroke-dasharray':'5 3'});
   boardSvg.append(routeGhost);
   routeHandles=svg('g',{'data-wire-segments':'true'});
   for(const segment of gate.wireSegments(pts)){
    const [a,b]=[pts[segment.index],pts[segment.index+1]];
    const line=svg('line',{'data-wire-segment':segment.index,x1:20+a[0]*1000*routeScale,y1:20+a[1]*1000*routeScale,x2:20+b[0]*1000*routeScale,y2:20+b[1]*1000*routeScale,stroke:'#15803d','stroke-opacity':0.01,'stroke-width':12,'vector-effect':'non-scaling-stroke','pointer-events':'stroke'});
    line.style.cursor=segment.shift===0?'ew-resize':'ns-resize';line.addEventListener('pointerdown',e=>startRouteDrag(e,segment,pts));routeHandles.append(line)
   }
   boardSvg.append(routeHandles)
  }
  routeControls()
 }
 function routeChoice(){
  const w=routeChoices().find(x=>x.id===routeSelect.value);
  routePoints.value=w?.pointsMm?.map(p=>p.join(', ')).join('\n')??'';
  routeInfo.textContent=w?(routeKind.value==='cable'?'Задайте первую и последнюю точки оболочки; черновик не записан.':'Клеммы: '+JSON.stringify(w.ends)+'; черновик не записан.'):'Выберите физический объект.';
  routePreview()
 }
 function resetRoutes(b){
  cancelRouteDrag();routeGhost?.remove();routeGhost=null;routeHandles?.remove();routeHandles=null;routeScale=null;wireChoices=b?.wireChoices??[];cableChoices=b?.cableChoices??[];
  resetRouteChoices()
 }
 function resetRouteChoices(){
  routeSelect.replaceChildren(option('','—'),...routeChoices().map(w=>option(w.id)));routeChoice()
 }
 routeKind.onchange=resetRouteChoices;
 routeTools.ontoggle=()=>{routePreview()};
 routeSelect.onchange=routeChoice;
 routePoints.oninput=()=>{routeInfo.textContent='Ручной черновик; запись не выполнена.';routePreview()};
 routeAuto.onclick=()=>{
  if(routeAuto.disabled)return;
  if(physicalScope.value==='board'&&boardViewMode==='wiring'&&!setBoardMode('placement'))return;
  try{
   const input=routeInput();
   const shell=routeKind.value==='cable',ends=shell?[input[0],input.at(-1)]:null;
   const points=internalMode()?gate.autoInternalRoute(selected(),JSON.parse(ownerSelect.value),routeSelect.value,shell?'internalCable':'internal',ends):commonMode()?gate.autoCommonRoute(selected(),placeSelect.value,routeSelect.value,shell?'cable':'wire',ends):shell?gate.autoCableRoute(selected(),boardSelect.value,routeSelect.value,ends):gate.autoWireRoute(selected(),boardSelect.value,routeSelect.value);
   routePoints.value=points.map(p=>p.join(', ')).join('\n');
   routeInfo.textContent='Автоматический черновик; запись не выполнена. Известные объёмы обойдены; UNKNOWN не является допуском.'
  }catch(e){routeInfo.textContent=String(e.message||e)}
  routePreview()
 };
 routeApply.onclick=()=>{
  if(routeApply.disabled||busy||pending())return;
  const board=boardSelect.value,wire=routeSelect.value,points=routeDraft();
  if(internalMode()){
   const owner=JSON.parse(ownerSelect.value),kind=routeKind.value==='cable'?'internalCable':'internal';
   return commit(()=>gate.changeInternalRoute(db,view,id,owner,wire,kind,points))
  }
  if(commonMode()){
   const place=placeSelect.value,kind=routeKind.value;
   return commit(()=>gate.changeCommonRoute(db,view,id,place,wire,kind,points))
  }
  const change=routeKind.value==='cable'?gate.changeCableRoute:gate.changeWireRoute;
  return commit(()=>change(db,view,id,board,wire,points))
 };
 const vector=v=>v===null?'неизвестно':v.join(' × ')+' мкм';
 const markingKey=x=>JSON.stringify(x.address);
 function markingControls(){
  const blocked=busy||!selected()||pending()||!(workspace==='physical')||!markTools.open;
  const current=markChoices.find(x=>markingKey(x)===markSelect.value);
  markSelect.disabled=blocked||!markChoices.length;
  markRole.disabled=markColor.disabled=blocked||!current;
  markAuto.disabled=blocked||!current||!markRole.value;
  markApply.disabled=blocked||!current||!gate.markingAllowed(markRole.value||null,markColor.value);
  markRemove.disabled=blocked||!current?.marking
 }
 function markingColors(preferred){
  markColor.replaceChildren(option('','—'),...Object.entries(gate.markingPalette).filter(([k])=>gate.markingAllowed(markRole.value||null,k)).map(([k,v])=>option(k,v[0])));
  markColor.value=Array.from(markColor.options).some(o=>o.value===preferred)?preferred:'';
  markingControls()
 }
 function markingChoice(){
  const current=markChoices.find(x=>markingKey(x)===markSelect.value);
  markRole.value=current?.marking?.role??'';
  markingColors(current?.marking?.color??'');
  markInfo.textContent=current?.marking?'Сохранённая маркировка: '+gate.markingPalette[current.marking.color][0]:'Маркировка неизвестна'
 }
 function refreshMarkings(choices){
  const previous=markSelect.value;markChoices=choices;
  markSelect.replaceChildren(option('','—'),...choices.map(x=>option(markingKey(x),markingKey(x)+' · '+x.type)));
  if(choices.some(x=>markingKey(x)===previous))markSelect.value=previous;
  markList.replaceChildren(...choices.map(x=>{
   const n=el('li',null,markingKey(x)+'; '+(x.assignment??'провод')+'; '+(x.marking?(roleNames[x.marking.role]??'роль неизвестна')+' · '+gate.markingPalette[x.marking.color][0]:'маркировка неизвестна'));
   n.setAttribute('data-marking-target',markingKey(x));return n
  }));
  markingChoice()
 }
 markTools.ontoggle=markingControls;markSelect.onchange=markingChoice;
 markRole.onchange=()=>{markingColors(markColor.value);markInfo.textContent='Черновик; запись не выполнена'};
 markColor.onchange=()=>{markingControls();markInfo.textContent='Черновик; запись не выполнена'};
 markAuto.onclick=()=>{if(markAuto.disabled)return;markColor.value=gate.automaticMarking(markRole.value);markInfo.textContent='Автоматический кандидат; запись не выполнена';markingControls()};
 markApply.onclick=()=>{
  if(markApply.disabled)return;
  const address=JSON.parse(markSelect.value),value={role:markRole.value||null,color:markColor.value};
  return commit(()=>gate.changeMarking(db,view,id,address,value))
 };
 markRemove.onclick=()=>{
  if(markRemove.disabled)return;
  const address=JSON.parse(markSelect.value);
  return commit(()=>gate.changeMarking(db,view,id,address,null))
 };
 function wireCreationControls(){
  const blocked=busy||!selected()||dirty()||layoutDirty()||networkDirty()||workspace!=='physical'||commonMode()||!wireCreate.open||cableDirty||mountDirty;
  const length=wireCreateLength.value===''?null:Number(wireCreateLength.value),key=wireCreateKey.value,p=selected();
  wireCreateTerminal.disabled=blocked||!wireTerminalChoices.length;wirePick.disabled=wireCreateTerminal.disabled||!wireCreateTerminal.value;
  wireCreateKey.disabled=wireCreateType.disabled=wireCreateLength.disabled=blocked;
  wirePreviewButton.disabled=blocked||wireEnds.length!==2;wireWayMode.disabled=blocked||wireEnds.length!==2;wireDepth.disabled=blocked||!wireWayMode.checked;wireUndo.disabled=blocked||!wireWaypoints.length;
  if(blocked||!wireWayMode.checked)clearWireCursor();
  const owner=owners.find(o=>o.id===ownerSelect.value),group=internalMode()?p?.moduleTypes[owner?.type]?.wires??{}:p?.conductors??{};
  wireTypeScopeLabel.hidden=!internalMode();wireTypeScope.disabled=blocked;
  wireCreateApply.disabled=blocked||!wireDraft||!key||own(group,key)||!wireCreateType.value||internalMode()&&!wireTypeScope.checked||length!==null&&(!Number.isFinite(length)||length<0);
  wireCreateCancel.disabled=busy||!wireEnds.length&&!wireDraft;
  for(const dot of boardSvg.querySelectorAll('[data-board-terminal]')){
   const active=wireEnds.some(a=>portKey(a)===dot.getAttribute('data-board-terminal'));
   dot.setAttribute('aria-pressed',String(active));dot.setAttribute('aria-disabled',String(blocked));dot.setAttribute('tabindex',blocked?'-1':'0');
   dot.classList.toggle('studio-terminal-selected',active)
  }
 }
 function clearWireCursor(){
  if(wireCursorFrame!==null)cancelAnimationFrame(wireCursorFrame);
  wireCursorFrame=null;wireCursorPoint=null;wireCursorGhost?.remove();wireCursorGhost=null;
  wireGhost?.removeAttribute('visibility')
 }
 function clearWireDraft(){
  clearWireCursor();wireDraft=null;wireGhost?.remove();wireGhost=null
 }
 function resetWireCreation(b){
  clearWireDraft();wireEnds=[];wireWaypoints=[];wireWayMode.checked=false;wireDepth.value='';wireWayInfo.textContent='';wireTerminalChoices=(b?.terminals??[]).filter(t=>t.pointUm!==null);
  wireCreateTerminal.replaceChildren(option('','—'),...wireTerminalChoices.map(t=>option(portKey(t.address),t.address.join(' / '))));
  wireCreateType.replaceChildren(...Object.keys(selected()?.conductorTypes??{}).sort().map(k=>option(k)));
  wireCreateKey.value='';wireCreateLength.value='';wireTypeScope.checked=false;wireCreateTitle.textContent=internalMode()?'Новый внутренний провод':'Новый провод';
  wireCreateInfo.textContent=internalMode()&&b?'Тип '+b.type+' · вхождений: '+b.typeOccurrenceCount+'. Трасса и длина — только для выбранного вхождения.':'Выберите две клеммы.';
 }
 function chooseWireTerminal(address){
  if(busy||dirty()||layoutDirty()||networkDirty()||!wireCreate.open||workspace!=='physical'||commonMode()||mountDirty||!wireTerminalChoices.some(t=>portKey(t.address)===portKey(address)))return;
  clearWireDraft();wireWaypoints=[];wireWayMode.checked=false;wireWayInfo.textContent='';const at=wireEnds.findIndex(a=>portKey(a)===portKey(address));
  if(at>=0)wireEnds.splice(at,1);else if(wireEnds.length===2)wireEnds=[address];else wireEnds.push(address);
  wireCreateInfo.textContent=wireEnds.length?wireEnds.map(portKey).join(' → '):'Выберите две клеммы.';controls()
 }
 wireCreate.ontoggle=()=>{
  if(wireDraft&&!wireCreate.open){wireCreate.open=true;wireCreateInfo.textContent='Сохраните или явно отмените черновик.'}
  wireCreationControls()
 };
 wirePick.onclick=()=>{if(!wirePick.disabled)chooseWireTerminal(JSON.parse(wireCreateTerminal.value))};
 wireCreateKey.oninput=wireCreateLength.oninput=wireCreateType.onchange=wireCreateTerminal.onchange=wireTypeScope.onchange=wireCreationControls;
 wireCreateCancel.onclick=()=>{if(wireCreateCancel.disabled)return;clearWireDraft();wireEnds=[];wireWaypoints=[];wireWayMode.checked=false;wireWayInfo.textContent='';wireCreateInfo.textContent='Черновик отменён.';controls()};
 function wirePath(waypoints){
  if(routeScale===null)throw Error('ROUTE_COORDINATES_UNKNOWN');
  return internalMode()?gate.newInternalWirePath(selected(),JSON.parse(ownerSelect.value),wireEnds,waypoints):gate.newWirePath(selected(),boardSelect.value,wireEnds,waypoints)
 }
 function previewNewWire(waypoints){
  const points=wirePath(waypoints);
  clearWireDraft();wireWaypoints=waypoints;wireDraft=points;wireGhost=routePolylineSvg(points,{'data-new-wire-draft':'true',stroke:'#c47b24','stroke-width':3,'stroke-dasharray':'5 3'});
  boardSvg.append(wireGhost);wireCreateInfo.textContent='Трасса подготовлена; запись не выполнена.';
  wireWayInfo.textContent=waypoints.length?'Промежуточных точек: '+waypoints.length:'Автоматический путь'
 }
 function tryWirePreview(waypoints){
  if(physicalScope.value==='board'&&boardViewMode==='wiring'&&!setBoardMode('placement'))return;
  clearWireCursor();
  try{previewNewWire(waypoints)}catch(e){wireWayInfo.textContent='Точка или путь отклонены: '+String(e.message||e)}
  controls()
 }
 wirePreviewButton.onclick=()=>{if(!wirePreviewButton.disabled)tryWirePreview(wireWaypoints)};
 wireWayMode.onchange=()=>{if(wireWayMode.checked&&!wireDraft)tryWirePreview([]);controls()};
 wireUndo.onclick=()=>{if(!wireUndo.disabled)tryWirePreview(wireWaypoints.slice(0,-1))};
 const wireCursorActive=()=>wireWayMode.checked&&!wireWayMode.disabled&&!!wireDraft&&routeScale!==null;
 function cursorWaypoint(e){
  const depth=wireDepth.valueAsNumber;
  if(!Number.isSafeInteger(depth)||depth<0)return null;
  const [x,y]=mountScreen(e);
  return [Math.round((x-20)/(1000*routeScale)),Math.round((y-20)/(1000*routeScale)),depth]
 }
 wireDepth.oninput=clearWireCursor;
 boardSvg.addEventListener('pointermove',e=>{
  if(!wireCursorActive()||e.target.closest('[data-board-terminal]')){clearWireCursor();return}
  const p=cursorWaypoint(e);
  if(!p){clearWireCursor();return}
  if(wireCursorPoint?.every((v,i)=>v===p[i]))return;
  wireCursorPoint=p;
  if(wireCursorFrame!==null)return;
  wireCursorFrame=requestAnimationFrame(()=>{
   wireCursorFrame=null;
   if(!wireCursorActive()||!wireCursorPoint){clearWireCursor();return}
   wireCursorGhost?.remove();wireCursorGhost=null;wireGhost?.removeAttribute('visibility');
   try{
    const points=wirePath([...wireWaypoints,wireCursorPoint]);
    wireCursorGhost=routePolylineSvg(points,{'data-wire-cursor-preview':'true',stroke:'#c47b24','stroke-width':3,'stroke-dasharray':'2 3'});
    boardSvg.append(wireCursorGhost);wireGhost?.setAttribute('visibility','hidden');
    wireWayInfo.textContent='Предпросмотр: клик фиксирует точку.'
   }catch(e){wireWayInfo.textContent='Точка или путь отклонены: '+String(e.message||e)}
  })
 });
 for(const event of ['pointerleave','pointercancel'])boardSvg.addEventListener(event,clearWireCursor);
 boardSvg.addEventListener('click',e=>{
  if(!wireCursorActive()||e.target.closest('[data-board-terminal]'))return;
  e.stopPropagation();e.preventDefault();clearWireCursor();
  const p=cursorWaypoint(e);
  if(!p){wireWayInfo.textContent='Укажите глубину точки Z в целых мм.';return}
  tryWirePreview([...wireWaypoints,p])
 },true);
 wireCreateApply.onclick=()=>{
  if(wireCreateApply.disabled)return;
  const board=boardSelect.value,key=wireCreateKey.value,type=wireCreateType.value,ends=wireEnds.slice(),length=wireCreateLength.value===''?null:Number(wireCreateLength.value),points=wireDraft;
  if(internalMode()){const o=owners.find(x=>x.id===ownerSelect.value);return commit(()=>gate.createInternalWire(db,view,id,o.owner,o.type,key,type,ends,length,points))}
  return commit(()=>gate.createRoutedWire(db,view,id,board,key,type,ends,length,points))
 };
 function clearCableRoute(){cableDraft=null;cableGhost?.remove();cableGhost=null}
 const cableOwner=()=>owners.find(o=>o.id===ownerSelect.value);
 const cableFrame=()=>internalMode()?cableOwner()?.owner:placeSelect.value;
 const cableGroup=()=>internalMode()?selected()?.moduleTypes[cableOwner()?.type]?.internalCables??{}:selected()?.cables??{};
 function cableControls(){
  const blocked=busy||!selected()||dirty()||layoutDirty()||networkDirty()||wireDraft!==null||workspace!=='physical'||!(commonMode()||internalMode())||!cableCreate.open||mountDirty;
  const length=cableLength.value===''?null:Number(cableLength.value),editing=cableEditMode.value==='edit',validKey=!!cableKey.value&&own(cableGroup(),cableKey.value)===editing;
  for(const e of [cableLength,cableStart,cableEnd,cableScope,...cableFields.flatMap(x=>x.ends)])e.disabled=blocked;
  cableEditMode.disabled=blocked||cableDirty;cableExisting.disabled=blocked||!editing||cableDirty;
  cableKey.disabled=cableType.disabled=blocked||editing;cableScopeLabel.hidden=!internalMode();
  cablePreview.disabled=blocked||!readStructureVector(cableStart.value,3,false)||!readStructureVector(cableEnd.value,3,false);
  cableApply.disabled=blocked||!validKey||!cableType.value||!editing&&!cableDraft||internalMode()&&!cableScope.checked||length!==null&&(!Number.isFinite(length)||length<0);
  cableCancel.disabled=busy||!cableDirty&&!cableDraft
 }
 function cableCoreFields(assignments={}){
  cableCores.replaceChildren();cableFields=[];
  const def=selected()?.cableTypes[cableType.value];
  for(const key of Object.keys(def?.cores??{}).sort()){
   const row=el('fieldset');row.append(el('legend',null,'Жила '+key+' · '+def.cores[key].type));
   const ends=[0,1].map(i=>{
    const select=el('select');select.setAttribute('data-cable-core',key);select.setAttribute('data-core-end',String(i));select.setAttribute('aria-label','Жила '+key+' · конец '+(i+1));
    const a=assignments[key]?.ends[i],absolute=a===null||a===undefined?null:internalMode()?[...cableFrame(),...a]:a,choices=cableTerminals.slice();
    if(absolute&&!choices.some(v=>portKey(v)===portKey(absolute)))choices.push(absolute);
    select.append(option('','Не назначен'),...choices.map(a=>option(portKey(a),a.join(' / '))));
    select.value=absolute?portKey(absolute):'';select.onchange=()=>{cableDirty=true;controls()};return select
   });
   row.append(...ends);cableCores.append(row);cableFields.push({key,ends})
  }
 }
 function cableChoice(){
  clearCableRoute();cableDirty=false;cableScope.checked=false;
  const editing=cableEditMode.value==='edit',key=editing?cableExisting.value:'',v=editing?cableGroup()[key]:null;
  cableKey.value=key;cableLength.value=v?.lengthM??'';cableStart.value=cableEnd.value='';
  if(v)cableType.value=v.type;
  cableCoreFields(v?.assignments??{});
  cableInfo.textContent=internalMode()?'Тип '+(cableOwner()?.type??'—')+' · вхождений: '+(cableOwner()?.typeOccurrenceCount??0)+'. Длина в этой форме — определение типа; трасса — выбранное вхождение.':'Назначьте жилы. При редактировании без новой трассы оболочка сохраняется.';
  controls()
 }
 function resetCableCreation(b){
  clearCableRoute();cableDirty=false;cableTerminals=b?.terminalAddresses??[];
  cableType.replaceChildren(...Object.keys(selected()?.cableTypes??{}).sort().map(k=>option(k)));
  cableEditMode.value='create';cableExisting.replaceChildren(option('','—'),...(b?.cableChoices??[]).map(x=>option(x.id)));
  cableKey.value=cableLength.value=cableStart.value=cableEnd.value='';cableScope.checked=false;cableCoreFields();
  cableInfo.textContent='Выберите тип, назначьте жилы и задайте координаты оболочки.'
 }
 cableCreate.ontoggle=()=>{if(cableDirty&&!cableCreate.open)cableCreate.open=true;cableControls()};
 cableEditMode.onchange=cableExisting.onchange=cableChoice;
 cableScope.onchange=cableControls;
 cableType.onchange=()=>{cableDirty=true;cableCoreFields();controls()};
 cableKey.oninput=cableLength.oninput=()=>{cableDirty=true;controls()};
 cableStart.oninput=cableEnd.oninput=()=>{cableDirty=true;clearCableRoute();controls()};
 cableCancel.onclick=()=>{resetCableCreation(internalMode()?cableOwner():commonPlaces.find(x=>x.id===placeSelect.value));controls()};
 cablePreview.onclick=()=>{
  if(cablePreview.disabled)return;clearCableRoute();cableDirty=true;
  try{
   const points=gate.newCablePath(selected(),cableFrame(),[readStructureVector(cableStart.value,3,false),readStructureVector(cableEnd.value,3,false)]);
   if(routeScale===null)throw Error('ROUTE_COORDINATES_UNKNOWN');
   cableDraft=points;cableGhost=routePolylineSvg(points,{'data-new-cable-draft':'true',stroke:'#c47b24','stroke-width':4,'stroke-dasharray':'5 3'});
   boardSvg.append(cableGhost);cableInfo.textContent='Оболочка подготовлена; запись не выполнена.'
  }catch(e){cableInfo.textContent=String(e.message||e)}
  controls()
 };
 cableApply.onclick=()=>{
  if(cableApply.disabled)return;
  const assignments=Object.fromEntries(cableFields.map(({key,ends})=>[key,{ends:ends.map(e=>e.value?JSON.parse(e.value):null)}]).filter(([,v])=>v.ends.some(a=>a!==null)));
  return commit(()=>gate.changeCable(db,view,id,cableFrame(),cableEditMode.value,cableKey.value,cableType.value,cableLength.value===''?null:Number(cableLength.value),assignments,cableDraft,internalMode()?cableOwner().type:null))
 };
 function setBoardMode(mode){
  if(busy||mountDrag||routeDrag||pending())return false;
  if(boardViewMode!==mode){boardViewMode=mode;drawPhysical(true);controls()}
  return true
 }
 function boardBackdrop(w,h){
  const defs=svg('defs'),metal=svg('linearGradient',{id:'caseMetal',x2:'.95',y2:'1'}),railMetal=svg('linearGradient',{id:'railMetal',x1:'0',x2:'0',y2:'1'});
  for(const [offset,color] of [['0','#f6f7f0'],['.56','#e4e9e0'],['1','#cfd7ce']])metal.append(svg('stop',{offset,'stop-color':color}));
  for(const [offset,color] of [['0','#85938d'],['.16','#f6f8f3'],['.32','#b3beb8'],['.72','#a3b1a8'],['.86','#ecf0ea'],['1','#91a097']])railMetal.append(svg('stop',{offset,'stop-color':color}));
  defs.append(metal,railMetal);boardSvg.append(defs);
  const surface=svg('rect',{'data-board-surface':'true',x:20,y:20,width:w,height:h,rx:9,fill:'url(#caseMetal)',stroke:'#8c9a90','stroke-width':1.5});
  boardSvg.append(surface);return surface
 }
 function boardNode(n,box,scale,local){
  const id=portKey(n.address),kind=selected()?.moduleTypes[n.type]?.facade??'neutral';
  const g=svg('g',{'data-board-node':id,'data-facade':kind}),outline=svg('rect',{...box,rx:2,fill:'#f8faf5',stroke:n.bounds==='FAIL'?'#b91c1c':'#64748b'});
  g.append(outline,svg('title',{},id+(n.type?' · '+n.type:'')));
  const label=n.address.slice(1).join(' / ');deviceFace(g,box,kind,label,n.type);boardSvg.append(g);
  if(local&&mountNodes.some(x=>mountAddress(x)===mountAddress(n))){
   g.style.cursor=boardViewMode==='placement'?(n.rail?'ew-resize':'move'):'pointer';g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-label','Выбрать '+label);
   g.addEventListener('pointerdown',e=>startMountDrag(e,n,scale,box));
   g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectMounted(n)}})
  }
 }
 function boardTerminal(address,x,y,known){
  const id=portKey(address),dot=svg('circle',{'data-board-terminal':id,cx:x,cy:y,r:3.5,fill:known?'#fff':'#f59e0b',stroke:'#5680a2','stroke-width':1.5,'vector-effect':'non-scaling-stroke'});
  dot.append(svg('title',{},address.join(' / ')+(known?'':' · координаты неизвестны')));dot.setAttribute('role','button');dot.setAttribute('aria-label','Клемма '+id);
  dot.addEventListener('click',()=>chooseWireTerminal(address));dot.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseWireTerminal(address)}});boardSvg.append(dot)
 }
 function paintBoardWiring(b){
  const model=gate.boardWiring(b,physicalInventory,markChoices);
  boardSvg.setAttribute('viewBox','0 0 '+model.width+' '+model.height);
  boardBackdrop(model.caseWidth-20,model.caseHeight-20);
  for(const r of model.rails){
   const label=r.address?r.address[1].split(' / ').at(-1):'Свободное размещение';
   if(r.address)boardSvg.append(svg('line',{'data-board-rail':portKey(r.address),x1:r.x,x2:r.x+r.width,y1:r.y,y2:r.y,stroke:'url(#railMetal)','stroke-width':18}));
   boardSvg.append(svg('text',{x:r.x-7,y:r.y+3,'text-anchor':'end',class:'map-kind'},r.address?'DIN '+label:label));
   for(let i=0;i<r.moduleCount;i++)boardSvg.append(svg('text',{'data-rail-module':i+1,x:r.x+(i+.5)*r.width/r.moduleCount,y:r.y-44,'text-anchor':'middle',class:'terminal-label'},String(i+1)))
  }
  const nodes=new Map(b.nodes.map(n=>[portKey(n.address),n]));
  for(const c of model.cards)boardNode(nodes.get(portKey(c.address)),{x:c.x,y:c.y,width:c.width,height:c.height},null,true);
  for(const w of model.conductors){
   const address=portKey(w.address),label=w.address.slice(1).join(' / '),caption=label+' · '+w.ends.map(a=>a?.join(' / ')??'не назначена').join(' → ');
   const choose=()=>selectBoardConductor(w);
   if(w.points){
    const attrs={points:w.points.map(q=>q.join(',')).join(' '),fill:'none','data-route-diagnostic':w.diagnostic,'vector-effect':'non-scaling-stroke'};
    const decoration={...attrs,'data-board-decoration-address':address,'data-board-route-decoration':w.address[0]==='external'?w.address[1]:address,'pointer-events':'none'};
    if(w.diagnostic==='FAIL'||w.marking?.color==='white')boardSvg.append(svg('polyline',{...decoration,stroke:w.diagnostic==='FAIL'?'#b91c1c':'#475569','stroke-width':5}));
    const line=svg('polyline',{...attrs,'data-board-conductor':address,'data-marking':w.marking?.color??'UNKNOWN',...(w.address[0]==='external'?{'data-board-wire':w.address[1]}:{}),stroke:w.marking?gate.markingPalette[w.marking.color][1]:'#2563eb','stroke-width':2,tabindex:0,role:'button','aria-label':caption,'pointer-events':'stroke'});
    line.append(svg('title',{},caption));line.style.cursor='pointer';line.addEventListener('click',choose);line.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});boardSvg.append(line);
    if(w.marking?.color==='pe')boardSvg.append(svg('polyline',{...decoration,'data-marking-stripe':address,stroke:'#f2d848','stroke-width':1.5,'stroke-dasharray':'6 5'}))
   }
   if(w.exit){
    const e=w.exit,remote=e.remote?.join(' / ')??'Не назначена',g=svg('g',{'data-board-exit':address,tabindex:0,role:'button','aria-label':caption});
    g.append(svg('rect',{x:e.x,y:e.y,width:e.width,height:e.height,rx:4,fill:'#e5ede5',stroke:'#879d91'}),svg('circle',{cx:e.x,cy:e.y+14,r:3,fill:'#fff',stroke:'#5680a2'}),svg('text',{x:e.x+8,y:e.y+11,class:'drawtag'},short(label)),svg('text',{x:e.x+8,y:e.y+23,class:'terminal-label'},short(remote)),svg('title',{},caption));
    g.style.cursor='pointer';g.addEventListener('click',choose);g.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();choose()}});boardSvg.append(g)
   }
  }
  if(model.conductors.some(w=>!w.points))boardSvg.append(svg('text',{x:25,y:Math.max(12,model.height-8),fill:'#a11b1b','font-size':11},'Не построены некоторые условные линии; точные связи доступны в инспекторе.'));
  for(const t of model.terminals)boardTerminal(t.address,t.x,t.y,t.pointKnown);
  boardInfo.textContent=b.id+' · '+(b.frame.sizeUm?b.frame.sizeUm.map(v=>Number(v)/1000).join(' × ')+' мм':'Размеры неизвестны')+' · '+model.cards.length+' аппаратов · '+model.conductors.length+' проводников и жил · '+model.exits.length+' внешних отводов · условная схема';
 }
 function drawPhysical(repaint=false){
  boardSvg.replaceChildren();boardList.replaceChildren();routeScale=null;
  const inside=internalMode(),common=commonMode(),local=!inside&&!common,b=inside?owners.find(x=>x.id===ownerSelect.value):common?commonPlaces.find(x=>x.id===placeSelect.value):boards.find(x=>x.id===boardSelect.value);
  updateBoardView();
  const schematic=local&&boardViewMode==='wiring';
  boardSelect.hidden=boardLabel.hidden=structure.hidden=!local;mountTools.hidden=!local||schematic;wireCreate.hidden=common;cableCreate.hidden=local;
  ownerSelect.hidden=ownerLabel.hidden=!inside;
  placeSelect.hidden=placeLabel.hidden=!common;
  boardSelect.disabled=!local||!b;
  if(!repaint){wiringSelection.hidden=true;wiringSelection.removeAttribute('data-selected-conductor');resetMount(local?b:null);resetRoutes(b);resetWireCreation(common?null:b);resetCableCreation(local?null:b)}
  if(!b){wireCreationControls();boardInfo.textContent=inside?'Нет аппаратов с внутренними проводниками или кабелями.':common?'В проекте нет помещений и зданий.':'В выбранном проекте нет щитов';routeControls();return}
  const frame=b.frame,known=frame.sizeUm!==null;
  physicalTitle.textContent=inside?'Внутреннее устройство':common?'Физическое место':b.id;
  boardInfo.textContent=(inside?'Вхождение '+b.id+' · ':common?'Место '+b.id+' · ':'')+(known?frame.sizeUm.map(x=>Number(x)/1000).join(' × ')+' мм':'Размеры неизвестны')+' · '+b.nodes.length+' аппаратов · '+b.routes.length+' трасс · XY · '+displayLabel(frame.bounds);
  boardInfo.title='Координаты монтажа и трасс не зависят от режима отображения. Границы относительно родителя: '+frame.bounds+'. Глубина и диагностика — в списке. Не заключение о монтажной пригодности.';
  const row=(text,attrs={})=>{const n=el('li',null,text);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);boardList.append(n)};
  let scale=null;
  if(known&&!schematic){
   const [w,h]=frame.sizeUm.map(Number);scale=Math.min(600/w,560/h);routeScale=scale;
   boardSvg.setAttribute('viewBox','0 0 '+Math.ceil(w*scale+40)+' '+Math.ceil(h*scale+40));
   const surface=boardBackdrop(w*scale,h*scale);
   if(local)surface.addEventListener('click',e=>{
    if(boardViewMode!=='placement'||busy||otherPending()||mountMode.value!=='create'||!newMount())return;
    const [x,y]=mountScreen(e),previous=readStructureVector(mountOrigin.value,3,false),depth=previous?String(previous[2]):'';
    mountKind.value='free';mountBoard.value=b.id;mountOrigin.value=[Math.round((x-20)/scale/1000)*1000,Math.round((y-20)/scale/1000)*1000,depth].join(', ');
    mountDirty=true;mountInfo.textContent='Выбрана позиция XY. '+(depth===''?'Укажите глубину Z явно. ':'')+'Запись не выполнена.';controls()
   });
   if(local){
    boardSvg.append(svg('rect',{x:23,y:23,width:Math.max(0,w*scale-6),height:Math.max(0,h*scale-6),rx:3,fill:'none',stroke:'#f9faf4','stroke-width':1,'pointer-events':'none'}));
    if(w*scale>36&&h*scale>36)for(const [x,y] of [[29,29],[11+w*scale,29],[29,11+h*scale],[11+w*scale,11+h*scale]])boardSvg.append(svg('circle',{cx:x,cy:y,r:3.5,fill:'url(#railMetal)',stroke:'#849189','pointer-events':'none',class:'cabinet-screw'}));
    // Name and dimensions are already in the visible cabinet header.
   }
  }
  for(const x of b.places??[]){
   const id=portKey(x.address);row('Место '+id+'; положение: '+vector(x.originUm)+'; размеры: '+vector(x.sizeUm),{'data-common-place':id});
   if(scale!==null&&x.originUm!==null&&x.sizeUm!==null){
    const [u,v]=x.originUm.map(Number),[w,h]=x.sizeUm.map(Number);
    boardSvg.append(svg('rect',{'data-common-frame':id,x:20+u*scale,y:20+v*scale,width:w*scale,height:h*scale,fill:'none',stroke:'#64748b','stroke-dasharray':'4 3'}))
   }
  }
  for(const x of b.rails){
   const id=portKey(x.address);
   row('Рейка '+id+'; положение: '+vector(x.originUm)+'; размеры: '+vector(x.sizeUm)+'; границы: '+x.bounds,{'data-physical-rail':id});
   if(scale!==null&&x.originUm!==null&&x.sizeUm!==null){
    const [u,v]=x.originUm.map(Number),len=Number(x.sizeUm[0]);
    const x1=20+u*scale,x2=20+(u+len)*scale,y=20+v*scale;
    const line=svg('line',{'data-board-rail':id,x1,x2,y1:y,y2:y,stroke:'url(#railMetal)','stroke-width':10});line.append(svg('title',{},id+' · '+len/1000+' мм'));boardSvg.append(line);
    boardSvg.append(svg('line',{x1,x2,y1:y,y2:y,stroke:'#cbd5e1','stroke-width':1,'pointer-events':'none'}));
    const railLabel=x.address[1].startsWith(b.id+' / ')?x.address[1].slice(b.id.length+3):x.address[1];
    if(x1>55&&railLabel.length<=6)boardSvg.append(svg('text',{x:x1-7,y:y+3,'text-anchor':'end',fill:'#334155','font-size':9,'font-weight':600,class:'board-rail-caption','pointer-events':'none'},railLabel));
   if(local&&len%18000===0&&len/18000<=48)for(let i=0;i<len/18000;i++){
    const cx=x1+(i+.5)*18000*scale;boardSvg.append(svg('text',{'data-rail-module':i+1,x:cx,y:y-20,'text-anchor':'middle','font-size':8,fill:'#52636b',class:'board-rail-caption','pointer-events':'none'},String(i+1)))
   }
    if(local){
     const hit=svg('line',{'data-rail-target':id,x1,x2,y1:y,y2:y,stroke:'transparent','stroke-width':14,'pointer-events':'stroke'});
     hit.style.cursor='crosshair';hit.style.pointerEvents=boardViewMode==='placement'?'stroke':'none';hit.append(svg('title',{},'Выбрать позицию на рейке '+x.address[1]));
     hit.addEventListener('click',e=>{
      if(boardViewMode!=='placement'||busy||otherPending()||!(mountMode.value==='create'?newMount():activeMount()))return;
      const [px]=mountScreen(e);mountKind.value='rail';railSelect.value=x.address[1];mountOffset.value=String(Math.round((px-x1)/scale/1000)*1000);
      mountDirty=placementChanged();if(mountDirty)mountInfo.textContent='Выбрана позиция на рейке '+x.address[1]+'; запись не выполнена.';else mountChoice();controls()
     });boardSvg.append(hit)
    }
   }
  }
  for(const x of b.nodes){
   const id=portKey(x.address);
   row('Аппарат '+id+'; положение: '+vector(x.originUm)+'; размеры: '+vector(x.sizeUm)+'; границы: '+x.bounds,{'data-physical-node':id});
   if(scale!==null&&x.originUm!==null&&x.sizeUm!==null){
    const [u,v]=x.originUm.map(Number),[w,h]=x.sizeUm.map(Number);
    const box={x:20+u*scale,y:20+v*scale,width:w*scale,height:h*scale};
    boardNode(x,box,scale,local)
   }
  }
  for(const x of b.routes){
   const cable=x.kind==='cable',mark=cable?null:markChoices.find(v=>markingKey(v)===JSON.stringify(x.address))?.marking,failed=x.bounds==='FAIL'||x.endpoints==='FAIL'||x.obstacles==='FAIL';
   row((cable?'Кабель ':'Трасса ')+JSON.stringify(x.id)+'; геометрическая длина: '+x.geometricLengthM+' м; заявленная: '+(x.declaredLengthM??'неизвестно')+' м; границы: '+x.bounds+'; концы: '+x.endpoints+'; препятствия: '+x.obstacles+(cable?'':'; маркировка: '+(mark?gate.markingPalette[mark.color][0]:'неизвестна')),{[cable?'data-physical-cable':'data-physical-wire']:x.id});
   if(routeScale!==null){
    if(failed||mark?.color==='white')boardSvg.append(routePolylineSvg(x.pointsMm,{'data-board-route-decoration':x.id,'data-route-diagnostic':failed?'FAIL':'KNOWN',stroke:failed?'#b91c1c':'#475569','stroke-width':5}));
    const path=routePolylineSvg(x.pointsMm,{[cable?'data-board-cable':'data-board-wire']:x.id,stroke:mark?gate.markingPalette[mark.color][1]:failed?'#b91c1c':cable?'#475569':'#2563eb','stroke-width':cable?4:2,'data-route-diagnostic':failed?'FAIL':'KNOWN',...(!cable?{'data-marking':mark?.color??'UNKNOWN'}:{})});
    path.append(svg('title',{},x.id+' · '+(cable?'Оболочка кабеля':mark?gate.markingPalette[mark.color][0]:'Маркировка неизвестна')+' · '+x.geometricLengthM+' м'));boardSvg.append(path);
    const hit=routePolylineSvg(x.pointsMm,{'data-route-target':x.id,stroke:'transparent','stroke-width':9,'pointer-events':'stroke',tabindex:0,role:'button','aria-label':'Выбрать трассу '+x.id});
    hit.style.cursor='pointer';hit.append(svg('title',{},x.id+' · '+x.geometricLengthM+' м'));const choose=()=>{
     if(busy||pending())return;
     routeKind.value=cable?'cable':'wire';resetRouteChoices();routeSelect.value=x.id;routeTools.open=true;routeChoice()
    };hit.addEventListener('click',choose);hit.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});boardSvg.append(hit);
    if(mark?.color==='pe')boardSvg.append(routePolylineSvg(x.pointsMm,{'data-marking-stripe':x.id,'data-board-route-decoration':x.id,'data-route-diagnostic':failed?'FAIL':'KNOWN',stroke:'#f2d848','stroke-width':2,'stroke-dasharray':'6 5'}))
   }
  }
  for(const t of b.terminals??[]){
   const id=portKey(t.address);row('Клемма '+id+'; положение: '+vector(t.pointUm),{'data-physical-terminal':id});
   if(scale!==null&&t.pointUm!==null){const [u,v]=t.pointUm.map(Number);boardTerminal(t.address,20+u*scale,20+v*scale,true)}
  }
  if(schematic)paintBoardWiring(b);
  mountChoice();if(repaint)routePreview();
  for(const x of b.collisions)row('Пересечение '+portKey(x.pair)+': '+x.verdict);
  if(!known&&!schematic)row('Графическая проекция недоступна: неизвестны размеры щита.');
  wireCreationControls();
  if(!b.nodes.length)row(inside?'Нет непосредственно размещённых внутренних частей.':common?'Нет размещённых аппаратов в выбранном месте и его местах-потомках.':'Нет аппаратов, размещённых непосредственно в этом щите.');
 }
 function refreshPhysical(){
  physicalInventory=null;
  const previous=preferredBoard??boardSelect.value,previousOwner=ownerSelect.value,previousPlace=placeSelect.value;preferredBoard=null;boards=[];owners=[];commonPlaces=[];unplaced=[];boardSelect.replaceChildren();ownerSelect.replaceChildren();placeSelect.replaceChildren();boardSvg.replaceChildren();boardList.replaceChildren();boardInfo.textContent='';
  refreshStructure();
  if(!(workspace==='physical')){resetMount(null);resetRoutes(null);resetWireCreation(null);resetCableCreation(null);refreshMarkings([]);return}
  try{
   if(selected()){const physical=gate.physicalView(selected());({boards,owners,commonPlaces,unplaced,inventory:physicalInventory}=physical);refreshMarkings(physical.markingChoices)}else refreshMarkings([]);
   placeSelect.replaceChildren(...commonPlaces.map(x=>option(x.id,(x.kind==='building'?'Здание ':'Помещение ')+x.id)));
   if(commonPlaces.some(x=>x.id===previousPlace))placeSelect.value=previousPlace;
   ownerSelect.replaceChildren(...owners.map(x=>option(x.id,x.id)));
   if(owners.some(x=>x.id===previousOwner))ownerSelect.value=previousOwner;
   for(const b of boards){const option=el('option',null,b.id);option.value=b.id;boardSelect.append(option)}
   if(boards.some(b=>b.id===previous))boardSelect.value=previous;
   drawPhysical()
  }catch(e){boards=[];owners=[];commonPlaces=[];unplaced=[];boardSelect.replaceChildren();ownerSelect.replaceChildren();placeSelect.replaceChildren();boardSelect.disabled=true;boardSvg.replaceChildren();boardList.replaceChildren();boardInfo.textContent='Физическая проекция недоступна: '+String(e.message||e);resetMount(null);resetRoutes(null);refreshMarkings([])}
 }
 boardSelect.onchange=ownerSelect.onchange=placeSelect.onchange=physicalScope.onchange=()=>{drawPhysical();refreshBoardNav()};
 function graphControls(){
  const blocked=busy||!selected()||dirty()||networkDirty();
  const p=selected();
  const unsaved=layoutDirty(),subjectBlocked=blocked||unsaved;
  layoutSave.disabled=layoutDiscard.disabled=blocked||!unsaved;
  layoutDensity.disabled=layoutArrange.disabled=blocked||!currentLayout?.modules.length;layoutReset.disabled=blocked||(!positions.size&&!manualPaths.size&&!colors.size&&cardWidth===gate.defaultCardWidth);
  nodeType.disabled=blocked||!nodeType.options.length;nodeId.disabled=blocked;
  nodeAdd.disabled=subjectBlocked||!nodeId.value.length||!nodeType.options.length;
  nodeRemove.disabled=subjectBlocked||chosenNode===null||!p||!own(p.nodes,chosenNode);
  edgeSelect.disabled=blocked||!edgeSelect.options.length;edgeRemove.disabled=subjectBlocked||!edgeSelect.options.length;
  nodeSelection.textContent=chosenNode===null?'Аппарат не выбран':'Выбран аппарат '+JSON.stringify(chosenNode);
  for(const {group,rect,key} of nodeElements){
   const active=key===chosenNode;group.setAttribute('aria-pressed',String(active));group.setAttribute('aria-disabled',String(blocked));group.setAttribute('tabindex',blocked?'-1':'0');
   rect.setAttribute('fill',active?'#fff4df':'#fcfdf9');rect.setAttribute('stroke',active?'#b36b18':'#91a39a');
  }
  const record=edgeElements.find(e=>e.key===edgeSelect.value)||null;
  if(segmentRecord!==record){
   segmentRecord=record;
   const segments=record?.segments||[];
   segmentSelect.replaceChildren(...segments.map(s=>{
    const option=el('option',null,(s.index+1)+' · '+(s.horizontal?'H — горизонтальный':'V — вертикальный'));
    option.value=String(s.index);return option
   }));
   // The previous longest-vertical default remains convenient, but all
   // nonzero segments are explicitly selectable, including terminal leads.
   const defaultSegment=segments.reduce((best,s)=>!s.horizontal&&(!best||s.length>best.length)?s:best,null)||segments[0];
   if(defaultSegment)segmentSelect.value=String(defaultSegment.index)
  }
  const colorKey=record?.key;
  colorInput.disabled=blocked||!record;colorAuto.disabled=blocked||!record||!colors.has(colorKey);
  colorInput.value=record?gate.connectionColor(colorKey,colors):'#000000';
  colorMode.textContent=record?(colors.has(colorKey)?'Ручной цвет':'Автоматический цвет'):'Нет выбранной связи';
  segmentSelect.disabled=blocked||!segmentSelect.options.length;
  for(const {line,key,segments} of edgeElements){
   const active=key===edgeSelect.value;
   line.setAttribute('stroke',gate.connectionColor(key,colors));
   line.setAttribute('stroke-width',active?'3.5':'1.5');
   line.setAttribute('data-color-mode',colors.has(key)?'manual':'auto');
   for(const s of segments)s.handle.setAttribute('display',!blocked&&active&&String(s.index)===segmentSelect.value?'inline':'none')
  }
  connectionId.disabled=blocked;graphAdd.disabled=subjectBlocked||chosen.length!==2||!connectionId.value.length;graphClear.disabled=blocked||!chosen.length;
  graphSelection.textContent=chosen.length?chosen.map(portKey).join(' → '):'Порты не выбраны';
  for(const {group,dot,key} of portElements){
   const active=chosen.some(a=>portKey(a)===key);
   group.setAttribute('aria-pressed',String(active));group.setAttribute('aria-disabled',String(blocked));group.setAttribute('tabindex',blocked?'-1':'0');
   dot.setAttribute('fill',active?'#15803d':'#fff');dot.setAttribute('stroke',active?'#15803d':'#475569')
  }
 }
 function choosePort(address){
  if(busy||!selected()||dirty())return;
  const key=portKey(address),at=chosen.findIndex(a=>portKey(a)===key);
  if(at>=0)chosen.splice(at,1);else if(chosen.length===2)chosen=[address];else chosen.push(address);
  graphControls()
 }
 function screenPoint(e){
  const pt=diagram.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
  const matrix=diagram.getScreenCTM();if(!matrix)throw Error('LAYOUT_VIEWPORT');
  const p=pt.matrixTransform(matrix.inverse());return [p.x,p.y]
 }
 function cancelDrag(){
  if(!drag)return;
  const d=drag;drag=null;d.ghost.remove();
  if(diagram.hasPointerCapture(d.pointerId))diagram.releasePointerCapture(d.pointerId)
 }
 function startDrag(e,kind,key,item,index=null){
  if(e.button!==0||busy||dirty()||networkDirty()||!selected()||drag)return;
  e.preventDefault();e.stopPropagation();
  const start=screenPoint(e),ghost=kind==='node'
   ?svg('rect',{x:item.x,y:item.y,width:item.width,height:item.height,fill:'none',stroke:'#15803d','stroke-dasharray':'5 3','stroke-width':2,'pointer-events':'none'})
   :svg('line',{x1:item.points[index][0],y1:item.points[index][1],x2:item.points[index+1][0],y2:item.points[index+1][1],stroke:'#15803d','stroke-dasharray':'5 3','stroke-width':2,'pointer-events':'none'});
  diagram.append(ghost);drag={kind,key,item,index,start,ghost,horizontal:kind==='edge'&&item.points[index][1]===item.points[index+1][1],pointerId:e.pointerId};
  try{diagram.setPointerCapture(e.pointerId)}catch(err){cancelDrag();layoutStatus.textContent='Перемещение недоступно: '+String(err.message||err);return}
  layoutStatus.textContent='Перемещение…'
 }
 function delta(d,e){
  const p=screenPoint(e);return [Math.round(p[0]-d.start[0]),Math.round(p[1]-d.start[1])]
 }
 diagram.addEventListener('pointermove',e=>{
  if(!drag||drag.pointerId!==e.pointerId)return;
  const d=drag,[dx,dy]=delta(d,e);
  if(d.kind==='node'){d.ghost.setAttribute('x',d.item.x+dx);d.ghost.setAttribute('y',d.item.y+dy)}
  else if(d.horizontal){const y=d.item.points[d.index][1]+dy;d.ghost.setAttribute('y1',y);d.ghost.setAttribute('y2',y)}
  else{const x=d.item.points[d.index][0]+dx;d.ghost.setAttribute('x1',x);d.ghost.setAttribute('x2',x)}
 });
 diagram.addEventListener('pointerup',e=>{
  if(!drag||drag.pointerId!==e.pointerId)return;
  const d=drag,[dx,dy]=delta(d,e);cancelDrag();
  if(busy||dirty()||!selected()){layoutStatus.textContent='Перемещение отменено';return}
  const shift=d.horizontal?dy:dx;
  if(d.kind==='edge'?!shift:!dx&&!dy){layoutStatus.textContent='Раскладка не изменена';return}
  const nextPositions=new Map(positions),nextPaths=new Map(manualPaths);
  try{
   if(d.kind==='node')nextPositions.set(gate.addressKey(d.item.address),[d.item.x+dx,d.item.y+dy]);
   else nextPaths.set(d.key,slideElectricalSegment(currentLayout,d.key,d.index,shift));
   const candidate=electricalProjection(selected(),nextPositions,nextPaths,cardWidth);
   positions=nextPositions;manualPaths=new Map(candidate.edges.filter(e=>e.manual).map(e=>[e.id,e.points]));drawDiagram(true,candidate);controls();
   layoutStatus.textContent='Раскладка изменена; черновик не сохранён; инженерная модель не изменена'
  }catch(err){
   const code=String(err.message||err);
   layoutStatus.textContent=code==='LAYOUT_OVERLAP'?'Недопустимое перекрытие аппаратов или зазора':code==='LAYOUT_ROUTE_COLLISION'?'Сегмент пересекает аппарат или недопустим':'Недопустимая раскладка: '+code
  }
 });
 for(const event of ['pointercancel','lostpointercapture'])diagram.addEventListener(event,e=>{if(drag&&drag.pointerId===e.pointerId){cancelDrag();layoutStatus.textContent='Перемещение отменено'}});
 layoutArrange.onclick=()=>{
  if(layoutArrange.disabled)return;
  try{
   const width=Number(layoutDensity.value),next=gate.arrangeElectrical(currentLayout.modules,width),candidate=electricalProjection(selected(),next,new Map(),width);
   positions=next;manualPaths=new Map();cardWidth=width;drawDiagram(true,candidate);controls();
   layoutStatus.textContent='Авторасстановка: маршруты перестроены; черновик не сохранён. Цвета сохранены. Сохраните или отмените правку.';
  }catch(e){layoutStatus.textContent='Авторасстановка отклонена: '+String(e.message||e)}
 };
 layoutReset.onclick=()=>{
  if(layoutReset.disabled)return;
  positions.clear();manualPaths.clear();colors.clear();cardWidth=gate.defaultCardWidth;layoutDensity.value=String(cardWidth);drawDiagram(true);controls();layoutStatus.textContent=layoutDirty()?'Автоматическая раскладка (черновик не сохранён)':'Автоматическая раскладка'
 };
 function drawDiagram(preserve=false,prepared=null){
  cancelDrag();portElements=[];nodeElements=[];edgeElements=[];segmentRecord=null;segmentSelect.replaceChildren();diagram.replaceChildren();
  if(!preserve){
   const saved=selected()?gate.layoutState(selected()):null;
   positions=saved?.positions||new Map();manualPaths=saved?.manualPaths||new Map();colors=saved?.colors||new Map();cardWidth=saved?.cardWidth??gate.defaultCardWidth;focusedOccurrence=null;
   if(saved)prepared=saved.projection;
   chosen=[];chosenNode=null;connectionId.value='';nodeId.value='';
   const options=keys=>keys.sort().map(key=>{const o=el('option',null,key);o.value=key;return o});
   nodeType.replaceChildren(...options(Object.keys(selected()?.moduleTypes||{})));
   edgeSelect.replaceChildren(...options(Object.keys(selected()?.connections||{})));
   layoutStatus.textContent=selected()?.layout?'Сохранённая раскладка':'Автоматическая раскладка'
  }
  const p=selected(),layout=prepared||(p?electricalProjection(p,positions,manualPaths,cardWidth):{modules:[],edges:[],width:520,height:120,right:440});
  currentLayout=layout;
  if(![...layoutDensity.options].some(o=>o.value===String(cardWidth)))layoutDensity.append(option(String(cardWidth),'Ширина '+cardWidth));
  layoutDensity.value=String(cardWidth);refreshOccurrenceTree(layout.modules);
  diagram.setAttribute('viewBox','0 0 '+layout.width+' '+layout.height);diagram.setAttribute('width',layout.width);diagram.setAttribute('height',layout.height);
  diagram.append(svg('rect',{width:layout.width,height:layout.height,fill:'transparent'}));
  for(const edge of layout.edges){
   const line=svg('polyline',{'data-connection':edge.id,points:edge.points.map(q=>q.join(',')).join(' '),fill:'none',stroke:gate.connectionColor(edge.id,colors),'stroke-width':1.5});
   line.append(svg('title',{},JSON.stringify(edge.id)+': '+edge.ends.map(portKey).join(' → ')));diagram.append(line);
   const segments=electricalSegments(edge).map(segment=>{
    const {index,horizontal}=segment,b=edge.points[index],c=edge.points[index+1];
    const handle=svg('circle',{cx:(b[0]+c[0])/2,cy:(b[1]+c[1])/2,r:7,fill:'#fff',stroke:'#15803d','stroke-width':2,'data-layout-edge':edge.id,'data-segment-index':index,display:'none'});
    handle.style.cursor=horizontal?'ns-resize':'ew-resize';
    handle.append(svg('title',{},'Переместить '+(horizontal?'горизонтальный':'вертикальный')+' сегмент '+JSON.stringify(edge.id)+' №'+(index+1)));
    handle.addEventListener('pointerdown',e=>startDrag(e,'edge',edge.id,edge,index));
    return {...segment,handle}
   });
   edgeElements.push({line,key:edge.id,segments});
   const hit=svg('polyline',{points:edge.points.map(q=>q.join(',')).join(' '),fill:'none',stroke:'transparent','stroke-width':12,'pointer-events':'stroke','aria-hidden':'true'});
   hit.addEventListener('click',()=>{if(busy||dirty())return;edgeSelect.value=edge.id;graphControls()});diagram.append(hit)
  }
  for(const m of layout.modules){
   const g=svg('g',{'data-occurrence':portKey(m.address),class:focusedOccurrence===portKey(m.address)?'studio-focused':''});
   const rect=svg('rect',{x:m.x,y:m.y,width:m.width,height:m.height,rx:4,fill:'#fcfdf9',stroke:'#91a39a'});g.append(rect);
   const fullLabel=m.address.join(' / ')+' · '+m.type;
   const titleLimit=Math.max(8,Math.floor((m.width-36)/7));
   const title=svg('text',{x:m.x+7,y:m.y+17,class:'drawtag'},m.address.at(-1));title.append(svg('title',{},fullLabel));
   const subtitle=svg('text',{x:m.x+7,y:m.y+30,class:'drawlabel','pointer-events':'none'},Array.from(m.type).length>titleLimit?Array.from(m.type).slice(0,titleLimit-1).join('')+'…':m.type);subtitle.append(svg('title',{},m.type));
   const tone=facadeTone(p.moduleTypes[m.type]?.facade);
   g.append(svg('path',{d:'M'+(m.x+4)+' '+(m.y+4)+'h'+(m.width-8),stroke:tone,'stroke-width':3,'pointer-events':'none'}),subtitle);
   if(m.address.length===1){
    const key=m.address[0],header=svg('g',{role:'button','aria-label':'Аппарат '+JSON.stringify(key),'data-node':key,tabindex:0});
    header.append(svg('rect',{x:m.x+2,y:m.y+2,width:m.width-4,height:32,fill:'transparent'}),title);
    const pick=()=>{if(busy||dirty())return;chosenNode=chosenNode===key?null:key;graphControls()};
    header.addEventListener('click',pick);header.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick()}});
    nodeElements.push({group:header,rect,key});g.append(header)
   }else g.append(title);
   for(const port of m.ports){
    const key=portKey(port.address),group=svg('g',{'data-port':key,role:'button','aria-label':key,tabindex:0});
    const label=port.address.at(-1)+(port.mapped?'':' · не сопоставлен');
    group.append(svg('rect',{x:m.x+4,y:port.y-12,width:m.width+10,height:24,fill:'transparent'}),svg('text',{x:m.x+16,y:port.y+4,fill:'#253f3e','font-size':13},Array.from(label).slice(0,Math.floor((m.width-34)/6)).join('')));
    const dot=svg('circle',{cx:port.x,cy:port.y,r:5,fill:'#fff',stroke:'#475569','stroke-width':2});group.append(dot,svg('title',{},key));
    group.addEventListener('click',()=>choosePort(port.address));group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choosePort(port.address)}});
    portElements.push({group,dot,key});g.append(group)
   }
   const grip=svg('rect',{x:m.x+m.width-24,y:m.y+8,width:16,height:18,rx:3,fill:'#e2e8f0',stroke:'#64748b','data-layout-node':portKey(m.address)});
   grip.style.cursor='move';grip.append(svg('title',{},'Переместить аппарат '+portKey(m.address)));
   grip.addEventListener('pointerdown',e=>startDrag(e,'node',portKey(m.address),m));
   g.append(grip);diagram.append(g)
  }
  for(const {segments} of edgeElements)for(const {handle} of segments)diagram.append(handle);
  if(!layout.modules.length)diagram.append(svg('text',{x:16,y:40,fill:'#475569','font-size':14},'Нет аппаратов для отображения.'));
 }
 let globalModel=null,detailModel=null,detailPositions=new Map(),detailBuses=new Map(),detailDrag=null;
 const savedNetworkScope=()=>selected()?.layout?.network?.[globalScale.value]??null;
 const draftNetworkScope=()=>gate.networkScopeValue(detailPositions,detailBuses);
 const savedNetworkSignature=()=>{const v=savedNetworkScope();return JSON.stringify(v?gate.networkScopeValue(new Map(Object.entries(v.positions)),new Map(Object.entries(v.buses))):null)};
 function networkDirty(){return !!selected()&&globalMode.value==='detail'&&detailLayout.value==='free'&&JSON.stringify(draftNetworkScope())!==savedNetworkSignature()}
 function loadNetworkScope(){const v=savedNetworkScope();detailPositions=detailLayout.value==='free'?new Map(Object.entries(v?.positions??{})):new Map();detailBuses=new Map(Object.entries(v?.buses??{}));}
 const globalKey=x=>JSON.stringify(x);
 const groupName=n=>(n.kind==='unplaced'?'Без места · ':'')+n.address.slice(1).join(' / ');
 function globalControls(){
  const blocked=busy||!selected()||dirty()||layoutDirty()||!(workspace==='network');
  globalScale.disabled=globalMode.disabled=blocked||networkDirty();
  detailLayout.disabled=blocked||networkDirty()||globalMode.value!=='detail';
  const editing=blocked||globalMode.value!=='detail'||detailLayout.value!=='free'||!detailModel;
  detailArrange.disabled=editing;detailReset.disabled=editing||!detailPositions.size;
  detailSave.disabled=detailDiscard.disabled=editing||!networkDirty();
  busSelect.disabled=blocked||!detailModel?.buses.length;
  busId.disabled=busMembers.disabled=editing;
  busApply.disabled=editing||!busId.value.trim()||busMembers.selectedOptions.length<2;
  busRemove.disabled=editing||!detailBuses.has(busId.value);
  detailTerminal.disabled=blocked||!detailModel?.terminals.length;
  detailWire.disabled=blocked||!detailModel?.conductors.length;
  globalGroup.disabled=blocked||!globalModel?.nodes.length;
  globalBundle.disabled=blocked||!globalModel?.edges.length;
  globalOpen.disabled=blocked||!globalModel?.nodes.some(n=>globalKey(n.address)===globalGroup.value&&n.address[0]==='place')
 }
 function globalSelection(){
  globalList.replaceChildren();
  if(!globalModel){globalInfo.textContent='Нет проекции';globalControls();return}
  const n=globalModel.nodes.find(x=>globalKey(x.address)===globalGroup.value),b=globalModel.edges.find(x=>globalKey(x.address)===globalBundle.value);
  function member(x,category){
   const li=el('li',null,category+' '+globalKey(x.address)+'; концы: '+globalKey(x.ends)+'; '+(x.marking?gate.markingPalette[x.marking.color][0]:'маркировка неизвестна'));
   li.setAttribute('data-global-member',globalKey(x.address));globalList.append(li)
  }
  const all=globalModel.edges.flatMap(x=>x.members).concat(globalModel.internal,globalModel.incomplete,globalModel.free);
  if(b){globalInfo.textContent='Пучок: '+b.members.length+' проводников; не электрическое объединение.';for(const x of b.members)member(x,'Проводник')}
  else if(n){
   globalInfo.textContent=groupName(n)+'; аппаратов: '+n.members.length+'; пучков: '+n.bundles.length;
   for(const a of n.members){const li=el('li',null,'Аппарат '+globalKey(a));li.setAttribute('data-global-apparatus',globalKey(a));globalList.append(li)}
   for(const x of all.filter(x=>x.groups.some(a=>globalKey(a)===globalKey(n.address))))member(x,'Проводник')
  }else{
   globalInfo.textContent='Проводников: '+globalModel.total+'; пучков: '+globalModel.edges.length+'; внутри групп: '+globalModel.internal.length+'; неполных: '+globalModel.incomplete.length+'; свободных: '+globalModel.free.length;
   for(const x of globalModel.internal)member(x,'Внутри группы');for(const x of globalModel.incomplete)member(x,'Неполный');for(const x of globalModel.free)member(x,'Свободный')
  }
  for(const n of globalSvg.querySelectorAll('[data-global-group]'))n.setAttribute('stroke-width',n.getAttribute('data-global-group')===globalGroup.value?3:1);
  for(const x of globalSvg.querySelectorAll('[data-global-bundle]'))x.setAttribute('stroke-width',x.getAttribute('data-global-bundle')===globalBundle.value?5:2);
  globalControls()
 }
 function refreshGlobal(){
  cancelDetailDrag();detailPositions=new Map();detailBuses=new Map();detailModel=null;detailSvg.replaceChildren();detailList.replaceChildren();detailTerminal.replaceChildren(option('','—'));detailWire.replaceChildren(option('','—'));detailStatus.textContent='';
  const detailed=globalMode.value==='detail';globalCoarse.hidden=detailed;detailPanel.hidden=!detailed;globalTitle.textContent=detailed?'Сеть связей':'План объектов';
  if(workspace==='network'){for(const k of ['plan','network'])navButtons.get(k).setAttribute('aria-pressed',String(k===(detailed?'network':'plan')));
   const crumb=globalView.querySelector('.crumb');if(crumb)crumb.replaceChildren(uiIcon('house'),document.createTextNode('Проект  ›  '+globalTitle.textContent))}

  if(detailed){globalModel=null;loadNetworkScope();refreshDetail();return}
  globalModel=null;globalSvg.replaceChildren();globalGroup.replaceChildren(option('','—'));globalBundle.replaceChildren(option('','—'));
  if(!(workspace==='network')||!selected()){globalSelection();return}
  try{
   globalModel=gate.globalPhysicalNetwork(selected(),globalScale.value);
   globalSvg.setAttribute('viewBox','0 0 '+globalModel.width+' '+globalModel.height);globalSvg.setAttribute('width',globalModel.width);globalSvg.setAttribute('height',globalModel.height);
   const choose=(target,value,other)=>{if(target.disabled)return;target.value=value;other.value='';globalSelection()};
   for(const b of globalModel.edges){
    const id=globalKey(b.address),line=svg('polyline',{'data-global-bundle':id,points:b.points.map(p=>p.join(',')).join(' '),fill:'none',stroke:gate.connectionColor(id,new Map()),'stroke-width':Math.min(5,2+Math.log2(1+b.members.length)),tabindex:0,role:'button','aria-label':'Пучок '+id+' · '+b.members.length});
    line.style.cursor='pointer';line.append(svg('title',{},'Проводников: '+b.members.length));
    line.onclick=()=>choose(globalBundle,id,globalGroup);line.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();line.onclick()}};
    const segments=b.points.slice(1).map((q,i)=>({a:b.points[i],q,length:Math.abs(q[0]-b.points[i][0])+Math.abs(q[1]-b.points[i][1])})).sort((a,b)=>b.length-a.length);
    const s=segments[0],x=(s.a[0]+s.q[0])/2,y=(s.a[1]+s.q[1])/2;
    globalSvg.append(line,svg('text',{x,y:y-4,'text-anchor':'middle',fill:'#315f9c','font-size':11,'font-weight':700,stroke:'#edf1ed','stroke-width':3,'paint-order':'stroke','pointer-events':'none'},String(b.members.length)));
    globalBundle.append(option(id,b.groups.map(a=>a.slice(1).join(' / ')).join(' — ')+' · '+b.members.length))
   }
   for(const n of globalModel.nodes){
    const id=globalKey(n.address),box=svg('rect',{'data-global-group':id,x:n.x,y:n.y,width:n.width,height:n.height,rx:4,fill:n.kind==='unplaced'?'#fff4df':'#fcfdf9',stroke:'#879d91',tabindex:0,role:'button','aria-label':groupName(n)});
    box.style.cursor='pointer';box.onclick=()=>choose(globalGroup,id,globalBundle);box.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();box.onclick()}};
    globalSvg.append(box,svg('text',{x:n.x+10,y:n.y+13,class:'map-kind','pointer-events':'none'},({board:'ЩИТ',building:'ЗДАНИЕ',room:'ПОМЕЩЕНИЕ',unplaced:'БЕЗ МЕСТА'})[n.kind]??n.kind),svg('text',{x:n.x+10,y:n.y+30,class:'drawtag','pointer-events':'none'},groupName(n).slice(0,29)),svg('text',{x:n.x+10,y:n.y+43,class:'drawlabel','pointer-events':'none'},'Аппаратов: '+n.members.length+' · внутри: '+n.internal.length));
    globalGroup.append(option(id,groupName(n)))
   }
   globalSelection()
  }catch(e){globalModel=null;globalSelection();globalInfo.textContent=String(e.message||e)}
 }
 function detailSelection(){
  detailList.replaceChildren();
  if(!detailModel){detailInfo.textContent='Нет проекции';globalControls();return}
  const terminal=detailModel.terminals.find(t=>globalKey(t.address)===detailTerminal.value),wire=detailModel.conductors.find(w=>globalKey(w.address)===detailWire.value);
  const bus=detailModel.buses.find(b=>b.id===busSelect.value),members=bus?new Set(bus.members.map(w=>globalKey(w.address))):null;
  const rows=wire?[wire]:terminal?detailModel.conductors.filter(w=>(w.ends??[]).some(a=>globalKey(a)===globalKey(terminal.address))):members?detailModel.conductors.filter(w=>members.has(globalKey(w.address))):detailModel.conductors;
  detailInfo.textContent=bus?'Визуальная шина '+JSON.stringify(bus.id)+'; проводников: '+bus.members.length+'; НЕ электрическое объединение':terminal?'Клемма '+globalKey(terminal.address)+'; мировая точка: '+(terminal.pointKnown?'известна':'неизвестна')+'; проводников: '+rows.length:wire?'Проводник '+globalKey(wire.address):'Клемм: '+detailModel.terminals.length+'; проводников: '+detailModel.total;
  for(const w of rows){
   const item=el('li',null,globalKey(w.address)+'; '+w.assignment+'; концы: '+globalKey(w.ends)+'; '+(w.marking?gate.markingPalette[w.marking.color][0]:'маркировка неизвестна'));
   item.setAttribute('data-detail-member',globalKey(w.address));detailList.append(item)
  }
  for(const node of detailSvg.querySelectorAll('[data-detail-wire]')){
   const k=node.getAttribute('data-detail-wire'),highlight=k===detailWire.value||!!members?.has(k);
   const incident=!!terminal&&rows.some(w=>globalKey(w.address)===k);
   node.setAttribute('stroke-width',highlight||incident?5:2);node.setAttribute('opacity',wire||terminal||members?highlight||incident?'1':'.22':'1');node.setAttribute('data-bus-selected',String(!!members?.has(k)))
  }
  for(const node of detailSvg.querySelectorAll('[data-detail-bus]'))node.setAttribute('stroke-width',node.getAttribute('data-detail-bus')===busSelect.value?3:1);
  for(const node of detailSvg.querySelectorAll('[data-detail-terminal]'))node.setAttribute('r',node.getAttribute('data-detail-terminal')===detailTerminal.value?5:3);
  globalControls()
 }
 function paintDetail(model){
  detailModel=model;detailSvg.replaceChildren();
  const previousTerminal=detailTerminal.value,previousWire=detailWire.value,previousBus=busSelect.value;
  busSelect.replaceChildren(option('','—'),...model.buses.map(b=>option(b.id,b.id+' · '+b.members.length)));
  if(model.buses.some(b=>b.id===previousBus))busSelect.value=previousBus;
  const chosenMembers=new Set(Array.from(busMembers.selectedOptions).map(o=>o.value));
  busMembers.replaceChildren(...model.conductors.filter(w=>Array.isArray(w.ends)&&w.ends.every(a=>a!==null)).map(w=>option(gate.addressKey(w.address))));
  for(const opt of busMembers.options)opt.selected=chosenMembers.has(opt.value);
  detailTerminal.replaceChildren(option('','—'),...model.terminals.map(t=>option(globalKey(t.address))));
  detailWire.replaceChildren(option('','—'),...model.conductors.map(w=>option(globalKey(w.address))));
  if(model.terminals.some(t=>globalKey(t.address)===previousTerminal))detailTerminal.value=previousTerminal;
  if(model.conductors.some(w=>globalKey(w.address)===previousWire))detailWire.value=previousWire;
  const width=model.width,height=model.height;
  detailSvg.setAttribute('viewBox','0 0 '+width+' '+height);detailSvg.setAttribute('width',width);detailSvg.setAttribute('height',height);
  const selectItem=(el,value,other)=>{if(el.disabled)return;el.value=value;other.value='';busSelect.value='';detailSelection()};
  function activate(n,fn){n.style.cursor='pointer';n.onclick=fn;n.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn()}}}
  for(const b of model.buses){
   const {x,y,width,height}=b.corridor,strip=svg('rect',{'data-detail-bus':b.id,x,y,width,height,rx:4,fill:'#f1f5f9',stroke:'#64748b','stroke-dasharray':'5 3',tabindex:0,role:'button','aria-label':'Визуальная шина '+b.id});
   activate(strip,()=>{if(busSelect.disabled)return;busSelect.value=b.id;chooseBus()});
   strip.append(svg('title',{},b.id+' · '+b.members.map(w=>globalKey(w.address)).join('; ')));
   detailSvg.append(strip,svg('text',{x,y:y-8,fill:'#334155','font-size':11,'pointer-events':'none'},short(b.id)+' · '+b.members.length))
  }
  for(const w of model.conductors){
   if(!w.points)continue;
   const id=globalKey(w.address),points=w.points.map(q=>q.join(',')).join(' '),color=w.marking?gate.markingPalette[w.marking.color][1]:'#2563eb';
   if(w.marking?.color==='white')detailSvg.append(svg('polyline',{points,fill:'none',stroke:'#475569','stroke-width':5,'pointer-events':'none'}));
   const line=svg('polyline',{'data-detail-wire':id,points,fill:'none',stroke:color,'stroke-width':2,tabindex:0,role:'button','aria-label':id,...(w.stub?{'stroke-dasharray':'4 3'}:{})});
   activate(line,()=>selectItem(detailWire,id,detailTerminal));line.append(svg('title',{},id));detailSvg.append(line);
   if(w.marking?.color==='pe')detailSvg.append(svg('polyline',{points,fill:'none',stroke:'#f2d848','stroke-width':2,'stroke-dasharray':'6 5','pointer-events':'none'}));
   if(w.stub){const q=w.ends[0]===null?w.points[0]:w.points.at(-1);detailSvg.append(svg('circle',{cx:q[0],cy:q[1],r:3,fill:'white',stroke:'#64748b','pointer-events':'none'}))}
  }
  let previousGroup=null;
  for(const c of model.cards){
   const k=globalKey(c.address),group=globalKey(c.group),rect=svg('rect',{'data-detail-card':k,x:c.x,y:c.y,width:c.width,height:c.height,rx:4,fill:'#fcfdf9',stroke:'#91a39a'});
   rect.append(svg('title',{},c.address.join(' / ')+' · '+c.type+' · '+c.group.slice(1).join(' / ')));rect.style.cursor=detailLayout.value==='free'?'move':'default';
   if(detailLayout.value==='vertical'&&previousGroup!==group)detailSvg.append(svg('text',{'data-detail-group-label':group,x:c.x,y:c.y-17,class:'map-kind','pointer-events':'none'},c.group.slice(1).join(' / ')));
   previousGroup=group;
   const compact=c.terminals.length<=12;
   rect.addEventListener('pointerdown',e=>startDetailDrag(e,c));detailSvg.append(rect,svg('path',{d:'M'+(c.x+4)+' '+(c.y+(compact?18:4))+'h'+(c.width-8),stroke:facadeTone(selected().moduleTypes[c.type]?.facade),'stroke-width':3,'pointer-events':'none'}));
   const tag=c.address.join(' / '),limit=Math.floor((c.width-12)/6.5);
   detailSvg.append(svg('text',{x:c.x+6,y:c.y+(compact?32:17),class:'drawtag','pointer-events':'none'},tag.length>limit?tag.slice(0,limit-1)+'…':tag),svg('text',{x:c.x+6,y:c.y+(compact?45:30),class:'drawlabel','pointer-events':'none'},c.type.length>limit?c.type.slice(0,limit-1)+'…':c.type));
   if(detailLayout.value==='free'){
    const label=c.group.slice(1).join(' / '),name=c.address.join(' / ');
    if(name.length<=13)detailSvg.append(svg('text',{'data-detail-group-label':group,x:c.x+c.width-7,y:c.y-8,'text-anchor':'end',class:'map-kind','pointer-events':'none'},label.length>19?label.slice(0,18)+'…':label))
   }
   for(const t of c.terminals){
    const id=globalKey(t.address);
    const label=t.address.at(-1),name=label.length>7?label.slice(0,6)+'…':label;
    detailSvg.append(svg('text',{x:t.x+(t.dx?-9:0),y:t.y+(t.dy<0?12:t.dy>0?-6:4),'text-anchor':t.dx?'end':'middle',class:'terminal-label','pointer-events':'none'},t.dx?short(label):name));
    const dot=svg('circle',{'data-detail-terminal':id,cx:t.x,cy:t.y,r:3,fill:t.pointKnown?'#fff':'#f59e0b',stroke:'#5680a2','stroke-width':1.6,tabindex:0,role:'button','aria-label':id});
    activate(dot,()=>selectItem(detailTerminal,id,detailWire));dot.append(svg('title',{},id));detailSvg.append(dot)
   }
  }
  detailSelection()
 }
 function refreshDetail(){
  detailModel=null;detailSvg.replaceChildren();detailList.replaceChildren();detailTerminal.replaceChildren(option('','—'));detailWire.replaceChildren(option('','—'));
  if(!(workspace==='network')||!selected()){detailSelection();return}
  try{paintDetail(gate.detailedPhysicalNetwork(selected(),globalScale.value,detailPositions,detailBuses))}
  catch(e){detailModel=null;detailSelection();detailInfo.textContent='Детальная проекция недоступна: '+String(e.message||e)}
 }
 function detailPoint(e){
  const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(detailSvg.getScreenCTM().inverse());
  return [q.x,q.y]
 }
 function cancelDetailDrag(){
  const d=detailDrag;detailDrag=null;if(!d)return;
  d.ghost.remove();if(detailSvg.hasPointerCapture(d.pointerId))detailSvg.releasePointerCapture(d.pointerId)
 }
 function startDetailDrag(e,c){
  if(e.button!==0||detailDrag||busy||dirty()||layoutDirty()||!(workspace==='network')||globalMode.value!=='detail'||detailLayout.value!=='free')return;
  e.preventDefault();const start=detailPoint(e),ghost=svg('rect',{x:c.x,y:c.y,width:c.width,height:c.height,fill:'none',stroke:'#15803d','stroke-dasharray':'5 3','pointer-events':'none'});
  detailSvg.append(ghost);detailDrag={c,start,ghost,pointerId:e.pointerId,project:id,head:view.head,scale:globalScale.value};
  try{detailSvg.setPointerCapture(e.pointerId)}catch(err){cancelDetailDrag();detailStatus.textContent='Перемещение недоступно';return}
  detailStatus.textContent='Перемещение…'
 }
 function detailDelta(d,e){const p=detailPoint(e);return [Math.round(p[0]-d.start[0]),Math.round(p[1]-d.start[1])]}
 detailSvg.addEventListener('pointermove',e=>{
  if(detailDrag?.pointerId!==e.pointerId)return;const d=detailDrag,[dx,dy]=detailDelta(d,e);
  d.ghost.setAttribute('x',d.c.x+dx);d.ghost.setAttribute('y',d.c.y+dy)
 });
 detailSvg.addEventListener('pointerup',e=>{
  if(detailDrag?.pointerId!==e.pointerId)return;
  const d=detailDrag,[dx,dy]=detailDelta(d,e);cancelDetailDrag();
  if(busy||dirty()||layoutDirty()||id!==d.project||view?.head!==d.head||globalScale.value!==d.scale||globalMode.value!=='detail'||detailLayout.value!=='free'){detailStatus.textContent='Перемещение отменено';return}
  if(!dx&&!dy){detailStatus.textContent='Раскладка не изменена';return}
  const next=new Map(detailPositions);next.set(gate.addressKey(d.c.address),[d.c.x+dx,d.c.y+dy]);
  try{const model=gate.detailedPhysicalNetwork(selected(),d.scale,next,detailBuses);detailPositions=next;paintDetail(model);controls();detailStatus.textContent='Сессионная раскладка изменена; черновик не сохранён; инженерный документ не изменён'}
  catch(err){detailStatus.textContent='Перемещение отклонено: '+String(err.message||err)}
 });
 for(const event of ['pointercancel','lostpointercapture'])detailSvg.addEventListener(event,e=>{if(detailDrag?.pointerId===e.pointerId){cancelDetailDrag();detailStatus.textContent='Перемещение отменено'}});
 detailLayout.onchange=()=>{cancelDetailDrag();loadNetworkScope();refreshDetail();controls();detailStatus.textContent='Раскладка загружена'};
 detailArrange.onclick=()=>{if(detailArrange.disabled)return;try{const positions=gate.arrangePhysicalNetwork(selected(),globalScale.value),model=gate.detailedPhysicalNetwork(selected(),globalScale.value,positions,detailBuses);detailPositions=positions;paintDetail(model);detailStatus.textContent='Авторасстановка — черновик';controls()}catch(e){detailStatus.textContent=String(e.message||e)}};
 detailReset.onclick=()=>{if(detailReset.disabled)return;cancelDetailDrag();try{
  const positions=new Map(),model=gate.detailedPhysicalNetwork(selected(),globalScale.value,positions,detailBuses);
  detailPositions=positions;paintDetail(model);controls();detailStatus.textContent='Вертикальная раскладка (черновик)'
 }catch(e){detailStatus.textContent=String(e.message||e)}};
 detailDiscard.onclick=()=>{if(detailDiscard.disabled)return;cancelDetailDrag();loadNetworkScope();refreshDetail();controls();detailStatus.textContent='Черновик отменён'};
 detailSave.onclick=()=>{if(detailSave.disabled)return;const value=draftNetworkScope(),scale=globalScale.value;return commit(()=>gate.changeNetworkLayout(db,view,id,scale,value))};
 function chooseBus(){
  detailTerminal.value=detailWire.value='';const b=detailModel?.buses.find(b=>b.id===busSelect.value);busId.value=b?.id??'';
  const members=new Set((b?.members??[]).map(w=>gate.addressKey(w.address)));
  for(const opt of busMembers.options)opt.selected=members.has(opt.value);detailSelection()
 }
 function changeBus(remove){
  if(remove?busRemove.disabled:busApply.disabled)return;
  const next=new Map(detailBuses),id=busId.value;
  if(remove)next.delete(id);else next.set(id,Object.fromEntries(Array.from(busMembers.selectedOptions).map(o=>[o.value,true])));
  try{
   const model=gate.detailedPhysicalNetwork(selected(),globalScale.value,detailPositions,next);
   detailBuses=next;paintDetail(model);busSelect.value=remove?'':id;chooseBus();controls();detailStatus.textContent='Состав визуальной шины изменён; черновик не сохранён'
  }catch(err){detailStatus.textContent='Шина отклонена: '+String(err.message||err)}
 }
 busSelect.onchange=chooseBus;busId.oninput=busMembers.onchange=globalControls;busApply.onclick=()=>changeBus(false);busRemove.onclick=()=>changeBus(true);
 detailTerminal.onchange=()=>{detailWire.value=busSelect.value='';detailSelection()};detailWire.onchange=()=>{detailTerminal.value=busSelect.value='';detailSelection()};
 globalScale.onchange=globalMode.onchange=refreshGlobal;
 globalGroup.onchange=()=>{globalBundle.value='';globalSelection()};globalBundle.onchange=()=>{globalGroup.value='';globalSelection()};
 globalOpen.onclick=()=>{
  if(globalOpen.disabled)return;
  const n=globalModel.nodes.find(x=>globalKey(x.address)===globalGroup.value);
  if(!activateWorkspace('physical'))return;
  if(n.kind==='board'){physicalScope.value='board';boardSelect.value=n.address[1]}
  else{physicalScope.value='common';placeSelect.value=n.address[1]}
  drawPhysical();refreshBoardNav();work.scrollTop=0
 };
 function controls(){
  const p=selected();for(const [key,b] of navButtons){b.disabled=busy;b.setAttribute('aria-pressed',String(workspace==='network'?(key===(globalMode.value==='aggregate'?'plan':'network')):key===workspace))}select.disabled=busy||!view||!Object.keys(view.projects).length;name.disabled=busy||!p||rawDirty()||layoutDirty()||networkDirty();raw.disabled=busy||!p||nameDirty()||layoutDirty()||networkDirty();
  rename.disabled=busy||!nameDirty()||rawDirty()||layoutDirty()||networkDirty();apply.disabled=busy||!rawDirty()||nameDirty()||layoutDirty()||networkDirty();discard.disabled=busy||!(dirty()||mountDirty);discard.lastChild.textContent=mountDirty?'Отменить монтаж':'Отменить правку';refresh.disabled=busy||pending();
  newId.disabled=newName.disabled=busy||!view||pending();
  create.disabled=busy||!view||pending()||!newId.value.length;copy.disabled=create.disabled||!p;remove.disabled=busy||!p||pending();
  exportButton.disabled=busy||!p||pending();file.disabled=busy||!view||pending();importId.disabled=busy||!view||pending()||!staged;
  importButton.disabled=busy||!view||pending()||!staged||!importId.value.length;cancelImport.disabled=busy||!staged;for(const b of boardNav.children)b.disabled=busy||pending();graphControls();mountControls();structureControls();routeControls();markingControls();globalControls();wireCreationControls();cableControls();libraryControls();calculationControls()
 }
 function show(){
  resetAdmissions();const p=selected();name.value=p?.name??'';data.textContent=serialized();raw.value=serialized();drawDiagram();refreshPhysical();refreshGlobal();refreshBoardNav();if(workspace==='inventory')refreshInventory();if(workspace==='library')refreshLibrary();if(workspace==='calculation')refreshCalculation();controls()
 }
 function render(){
  const keys=Object.keys(view.projects).sort();
  if(id===null||!own(view.projects,id))id=keys[0]??null;
  select.replaceChildren(...keys.map(k=>{const option=el('option',null,view.projects[k].name+' — '+k);option.value=k;return option}));
  if(id!==null)select.value=id;
  show()
 }
 async function load(){
  const first=view===null;
  busy=true;controls();
  try{const next=await readProjects(db);view=next;render();status.textContent='Ревизия: '+view.head}
  catch(e){view=null;id=null;select.replaceChildren();show();status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
  if(first&&view?.settings.startWorkspace==='physical')activateWorkspace('physical');
 }
 select.onchange=()=>{
  if(pending()){select.value=id;status.textContent='Сохраните или явно отмените правку проекта или раскладки';return}
  id=select.value;show();status.textContent='Ревизия: '+view.head
 };
 name.oninput=raw.oninput=newId.oninput=newName.oninput=importId.oninput=connectionId.oninput=nodeId.oninput=controls;
 nodeType.onchange=edgeSelect.onchange=segmentSelect.onchange=controls;
 discard.onclick=()=>{if(mountDirty){mountDiscard.click();status.textContent='Монтажный черновик отменён';return}show();status.textContent='Правка отменена'};
 refresh.onclick=()=>load();
 async function commit(operation,selectAfter=null,afterCommit=null){
  if(busy)return;
  busy=true;status.textContent='Выполняется операция…';controls();
  try{
   const result=await operation();
   const next=await readProjects(db);
   if(next.head!==result.head)throw Error('Запись завершена, но выбрана другая ревизия; обновите список');
   view=next;if(selectAfter!==null)id=selectAfter;if(afterCommit!==null)afterCommit();render();status.textContent='Сохранено. Ревизия: '+view.head
  }catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 }
 colorInput.onchange=()=>{
  if(colorInput.disabled||!gate.isConnectionColor(colorInput.value)||!own(selected().connections,edgeSelect.value))return;
  colors.set(edgeSelect.value,colorInput.value);controls();
  layoutStatus.textContent=layoutDirty()?'Цвет связи изменён; черновик не сохранён':'Раскладка не изменена'
 };
 colorAuto.onclick=()=>{
  if(colorAuto.disabled)return;
  colors.delete(edgeSelect.value);controls();
  layoutStatus.textContent=layoutDirty()?'Автоцвет восстановлен в черновике':'Раскладка не изменена'
 };
 layoutSave.onclick=()=>{
  if(layoutSave.disabled)return;
  const candidate=draftLayout();return commit(()=>gate.saveLayout(db,view,id,candidate))
 };
 layoutDiscard.onclick=()=>{if(layoutDiscard.disabled)return;drawDiagram();controls();layoutStatus.textContent=selected()?.layout?'Сохранённая раскладка':'Автоматическая раскладка'};
 graphClear.onclick=()=>{if(graphClear.disabled)return;chosen=[];graphControls()};
 graphAdd.onclick=()=>{
  if(graphAdd.disabled)return;
  const key=connectionId.value,ends=chosen.map(a=>a.slice());
  return commit(()=>gate.addConnection(db,view,id,key,ends))
 };
 nodeAdd.onclick=()=>{
  if(nodeAdd.disabled)return;
  const key=nodeId.value,type=nodeType.value;
  return commit(()=>gate.addNode(db,view,id,key,type))
 };
 nodeRemove.onclick=()=>{
  if(nodeRemove.disabled)return;
  const key=chosenNode;return commit(()=>gate.removeNode(db,view,id,key))
 };
 edgeRemove.onclick=()=>{
  if(edgeRemove.disabled)return;
  const key=edgeSelect.value;return commit(()=>gate.removeConnection(db,view,id,key))
 };
 rename.onclick=()=>{if(nameDirty()&&!rawDirty())return commit(()=>renameProject(db,view,id,name.value))};
 apply.onclick=()=>{if(rawDirty()&&!nameDirty())return commit(()=>gate.replaceText(db,view,id,raw.value))};
 create.onclick=()=>{if(create.disabled)return;const target=newId.value;return commit(()=>gate.createProject(db,view,target,newName.value),target)};
 copy.onclick=()=>{if(copy.disabled)return;const target=newId.value,source=id;return commit(()=>gate.copyProject(db,view,source,target),target)};
 remove.onclick=()=>{if(remove.disabled)return;const target=id;return commit(()=>gate.removeProject(db,view,target))};
 function clearImport(){staged=null;file.value='';importId.value='';importInfo.textContent='Файл не выбран';controls()}
 exportButton.onclick=async()=>{
  if(exportButton.disabled)return;busy=true;controls();
  try{
   const text=await gate.exportProject(db,view,id),filename='project.json';
   const receipt=await db.exportJson(text,filename);
   if(receipt?.initiated!==true||receipt.filename!==filename||receipt.bytes!==new TextEncoder().encode(text).length)throw Error('Некорректное подтверждение экспорта');
   status.textContent='Скачивание инициировано. Ревизия: '+view.head
  }
  catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 };
 file.onchange=async()=>{
  const selectedFile=file.files[0];clearImport();if(!selectedFile)return;
  busy=true;controls();
  try{
   const rawText=gate.decodeImport(new Uint8Array(await selectedFile.arrayBuffer())),parsed=gate.parseProject(rawText);
   staged={raw:rawText,id:parsed.id};importId.value=parsed.id;
   importInfo.textContent='Проект '+parsed.project.name+' — '+parsed.id+(own(view.projects,parsed.id)?'. Идентификатор занят: задайте новый свободный ключ.':'');
   status.textContent='Файл проверен. Для импорта подтвердите идентификатор.';
  }catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 };
 cancelImport.onclick=()=>{clearImport();status.textContent='Импорт отменён'};
 importButton.onclick=()=>{if(importButton.disabled)return;const target=importId.value,rawText=staged.raw;return commit(()=>gate.importProject(db,view,rawText,target),target,clearImport)};
 await load()
}

# Дальнейшее развитие после R1–R5 — инвентаризация и рабочий план P0

## Основание и фиксированная граница

Владелец принял последовательность: инвентаризация и актуализация требований → многопроектность → конструктор модулей → переносимая библиотека → развитие инженерной модели → применение в AES. Это разрешение на подготовку и последовательную разработку, не автоматическая приёмка всех будущих фундаментальных решений. #2 — управляющая задача; #74/#7 — формат; #6 — платформа; #78 — конструктор и библиотека. #76 закрыта, результат не отменён.

BASE: 6eb624aaabb56d2fbf2a3044e748090268e17127, TREE 96c2d2a4c07742a56adf87a6c61c4feb558cd7e9, опубликованная AES Studio 2.2.65. HTML 230977 bytes SHA256 c02773c2e903d524e4a6561a4664a25a31c8c433971717ac2ac124346c01e132. [Post-merge CI](https://github.com/netkeep80/aes-studio/actions/runs/49026122603) 3/3 SUCCESS; [HTTPS byte-exact](https://github.com/netkeep80/aes-studio/actions/runs/49026122603/job/150799647688). RepoGuard 6.3.0 pin e6525dc4033f08e7c8b04f2a4695b529f6a0a2eb, HTML_DBMS 5.1.0 pin 75d647bba6082d2934ebc78a48f679ac8204f3c1. Новая разработка ведётся от этого дерева, без переключения публикации на другой редактор.

## 1. Различение областей реализации

| Область | Публичная 2.2.65 | Исследовательское свидетельство в BASE | Следствие |
|---|---|---|---|
| Сборка | designer/build.py: shell + CSS + core + model/engineering/physical-ui/ortho/diagram/wiring/overview/editor | studio5-build.cjs/bundle.cjs собирают отдельный /5 target, не Pages | Сохранять первый GUI, не публиковать второй target вместо него |
| Модель | model.js: AES/3, boards/nodes/links/areas/cables, nested wires, order; engineering.js: checks/stock | studio5-gate.cjs emptyProject/admitProject: AES/research-s5-c1b, local moduleTypes/conductorTypes/cableTypes, connections/physical/scenarios | Не объединять форматы через runtime-конвертер; исследовать единую нативную модель и перенос семантики по срезам |
| Сохранение | editor.js exportHtml: новый genesis {entry:current}; start: open и readState /entry; localStorage одного рабочего проекта и отдельного демо, past/future в памяти | platform-witness.cjs: native Patch, изоляция, copy, delete, история/atomicity; studio5-gate readView/submit/replaceProject | ST-BR-02/ST-CON-02 не выполнены публично; один root и штатная история — следующий отдельный шаг |
| CRUD проектов | Один рабочий проект, demo; newProject заменяет текущий, undo возвращает | studio5-gate create/copy/remove, studio5-entry selection/rename, studio5-project-test/browser | Переиспользовать проверенный контракт и сценарии; не переносить готовую оболочку |
| Обмен проектов | JSON только текущий AES/3, strict parse, отказ AES/2 | gate encodeProject/decodeImport/planImport/exportProject, MPR-D, transfer tests: {projects:{key:document}} | Нужен один принятый контракт и коллизии без замены других проектов |
| Библиотека | kinds в JS, custom ports у аппарата; отдельной общей библиотеки нет | studio5-build создаёт /library.moduleTypes.Pin; gate explicitly project-local, no shared-library mutation. closure-witness.cjs exports planDefinitions/refs/blank, tests closure/conflicts | #78 описывает 2.2.59, не BASE. Нет designer/studio5-gate.cjs lines 919–969 и файла definition-closure.cjs в BASE. Планировщик есть в closure-witness; до применения аудит зависимости и чистого API, не копирование всей ветки |
| Электричество/физика | links from/to с wires, кабель/жила, DIN, зоны, ортогональные маршруты; порты одновременно используются как графические точки подключения | port-witness, cable-closure-witness, composition-witness, internal-cable-witness, spatial-witness; studio5-gate physicalView, routes, placement | Различение портов и клемм, составные части и общие физические участки не подключены к текущему редактору |
| Схемы | board, grouped/free, object/building plan; r4/r5 visual evidence | studio5-layout/network, S6-C4a–g-B1: physical occurrences and detailed network; B1 session-only | Не заменять текущую сохраняемую раскладку на сессионную; интеграция только по сопоставимым сценариям |
| Расчёт | engineering.js calculateCircuit: заданные нагрузки/источники, B1/B2, Cu, предварительные Iz/ΔU/In; не решает состояния коммутации | physical-rating-witness validateProject/assessProject; S2–S5 power, group-protection, multipole, sizing, characteristic-evidence, fault conditions | Повторно использовать подтверждённые математические функции после проверки формы и области применимости; параметрический профиль ST-DATA-14, без временного интегратора |
| Governance | RepoGuard 6.3.0, skill exact, монотонная версия, HTTPS hash | R3/R5 exact evidence | Независимая обязательная branch protection и auto-discovery skill не подтверждены; #3/#5 остаются отдельными |

Исследовательские испытания были частью успешного CI BASE; это не подтверждает промышленную полноту или пригодность каждого алгоритма на новом формате. Утверждение о сохранении семантики ограничено реально проверенными входами. Отдельный исследовательский профиль не является вторым поддерживаемым форматом публичной Studio.

## 2. Инвентаризация 50 карточек (группы, без изменения норм)

Просмотрены нормативные тексты, lifecycle и заявленные ресурсы 50 карточек. Матрица — первичная классификация, не независимая повторная приёмка каждого критерия или исчерпывающий аудит всех динамически достижимых состояний. P = опубликованный объём, W = отдельное свидетельство, G = существенный разрыв, H = историческая или управляющая норма. P/W не означают полное исполнение каждого требования.

| ID (префикс ST-) | Класс | Граница/следующий этап |
|---|---|---|
| ARCH-01, ARCH-02 | H/P | Исторический перенос и воспроизводимость; R1–R5 exact; не возобновлять поддержку старого формата |
| BR-01 | P/W | Один документ схемы и физики; полный общий проводящий участок и одна темпоральная ревизия ещё не интегрированы |
| BR-02, CON-02 | W/G | M1–M3: одна DBMS с кодом, settings/library/projects и историей, без персистентного прикладного журнала |
| DATA-01 | P/G | KVM семи коллекций; P0-01..03 ниже, #74 |
| DATA-03 | P/W | Проверки ссылок, диагностика и строгая схема — расширить корпус до подключения новых коллекций |
| DATA-04, DATA-07 | W/G | M1–M3: проектный ключ и изоляция локальных ID |
| DATA-05, DATA-10, DATA-11, DATA-12 | W/G | M4/M5: локальные определения, композиция, вложенные адреса, явные внутренние отношения |
| DATA-06 | W/G | M3: переносимый JSON с ровно одним внешним ключом проекта, текущий экспорт AES/3 отличается |
| DATA-08, DATA-09 | P/W/G | M4/M6: порт≠клемма, идентичность намерения и проверка физического исполнения |
| DATA-13, DATA-14 | W/G | M6: характеристики с условиями, неизвестность, дискретные режимы/непрерывные величины без временного моделирования |
| DATA-15 | P/W | M4/M6: единицы, геометрия, реальные длины отдельно, внутренние маршруты |
| FR-01 | P/W | Текущая правка clone→check→publish в памяти; M1/M2 atomicity на штатном HEAD |
| FR-04, FR-10, FR-18 | W/G | M6: пассивные графы, прямой/обратный поиск, неполнота и общие участки |
| FR-09 | P/W | Редактирование трассы без изменения электрических концов; сохранять прежние тесты |
| FR-11, FR-12, FR-13, FR-14, FR-15, FR-16, FR-17 | W/G | M2: CRUD/переключение/изоляция/отмена в одном контейнере |
| FR-19 | W/G | M4/M5: атомарное включение шаблона, транзитивная коллизия |
| FR-20 | P | Номер конкретной сборки; сохранять в автономном HTML |
| FR-21 | W/G | M6: пределы общих участков, напряжения, UNKNOWN при неполноте, допуск источников |
| IF-01, IF-02 | P/W | R4/R5: отказ AES/2 и duplicate JSON, сохранение исходных данных; M3 расширить на пакет |
| IF-03, IF-04, IF-05, IF-06, IF-07, IF-08 | W/G | M3/M5: проект отдельно от всей DB, зависимости, коллизии, перенос и атомарность |
| QA-02 | W/G | M1–M3: ресурсные ограничения /5, не вводить собственную квоту количества проектов |
| RULE-01 | P/W | Назначение кабельной жилы единственное, M4/M6 проверять общие пути |
| GOV-01, GOV-02, GOV-03 | P | RepoGuard pin, каждый merge +1, Pages byte-exact; не снимать проверки |
| R2-01, R4-01, R5-01 | H/P | Принятые контрольные этапы, R5 lifecycle accepted фиксируется этой правкой; не трактовать scoped PASS как завершённость всей целевой SRS |

В #78 упомянут ST-FR-22, которого нет среди 50 карточек BASE. Это историческая ссылка, не существующая норма. В #2 устаревший заголовок о ходе #76; состояние #76 closed/completed. Актуализация — комментарии/этот документ; не удалять историю и не изобретать недостающую норму без отдельного основания.

## 3. P0 — открытые дефекты и решения #74

### P0-01. Подтверждённая зависимость координат пользовательских портов от порядка свойств

ST-DATA-01: порядок свойств словаря не имеет предметного значения. R4-C тест permute меняет только верхние словари и wires/diagramRoutes, demo не имеет custom nodes. В точном HTML 2.2.65 исполнен действительный nodeBox из wiring.js с двумя входами p1,p2, один аппарат 120×54. Оба варианта checkModel PASS, assert.deepEqual документов PASS. Координаты: p1=40, p2=80 при p1,p2; p1=80, p2=40 при p2,p1. Геометрия и выбор портов зависят от Object.entries(nodePorts(n)); это конкретный воспроизводимый пробел прежней приёмки.

Репродуктор Node (не входит в HTML и не объявляет дефект успешным критерием):
```js
const fs=require('node:fs'),assert=require('node:assert/strict');
const h=fs.readFileSync(process.argv[2],'utf8');
const s=[...h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
const core=s.slice(0,s.indexOf("'use strict';\nconst glyphs="));
const box=s.slice(s.indexOf('function nodeBox('),s.indexOf('function drawBox('));
const api=new Function(core+'\n'+box+'\nreturn {makeDemo,checkModel,setEntity,nodeBox};')();
const a=api.makeDemo();
api.setEntity(a,'nodes','custom-a',{kind:'custom',tag:'XA',name:'Custom',rating:'',note:'',width:0,place:null,ports:{p1:{label:'P1',medium:'AC',dir:'in'},p2:{label:'P2',medium:'AC',dir:'in'}}});
api.checkModel(a);
const b=structuredClone(a);
b.nodes['custom-a'].ports=Object.fromEntries(Object.entries(b.nodes['custom-a'].ports).reverse());
api.checkModel(b);assert.deepEqual(a,b);
const pos=m=>Object.fromEntries([...api.nodeBox('custom-a',m.nodes['custom-a'],0,0,120,54).pins].map(([k,p])=>[k,{x:p.x,y:p.y}]));
console.log(pos(a),pos(b));assert.notDeepEqual(pos(a),pos(b));
```
Целевой критерий исправления: assert.deepEqual(pos(a),pos(b)), реальные GUI import/export и маршрут с адресами портов совпадают. Предложение для автоматической раскладки без заданной геометрии: единое каноническое упорядочивание ключей custom ports в существующей точке вычисления порядка; сохранить фиксированные фасады встроенных типов. Если требуется явно заданное расположение клемм, выразить его геометрией, а не зависимостью от сериализации. Старый произвольный порядок custom портов мог быть виден пользователю; изменение этого наблюдения предъявить на приёмку. Не вводить ещё один массив ID или новый маршрутизатор.

### P0-02. Различение порядка, множества и адреса

#74 строже общего ST-DATA-01: множества как KVM, фиксированные роли именованные, вложенные адреса escaped JSON Pointer, массивы только обоснованные упорядоченные величины. Принятый ST-R4-01 сохраняет order.{boards,nodes,links,areas,cables}, wireOrder как последовательности ссылок ради прежнего наблюдаемого порядка. Удалять их без эквивалентности нельзя. Это явное различие областей требований, которое следует согласовать, не ослабляя #74. design.members сейчас массив уникальных ссылок на выбранные нагрузки; математически группа — множество, порядок влияет лишь на арифметическое накопление. Предложение: KVM membership true и определённый порядок суммирования по ключу с проверяемой численной эквивалентностью; не считать погрешность IEEE754 основанием сохранять предметное дублирование. Решение о наборе допустимых последовательностей и совместимости существующих проектов требует отдельной приёмки. Не добавлять runtime migration.

### P0-03. Исследовательская форма не прошла полное требование #74

В реальных fixtures BASE: port-project moduleTypes.Cross.ports.in=["a","j"] — множество, integrated-project quantities.Uin.across=["PV+","PV-"] — именованные ориентации; fixed.F0.ends, connections.E1.ends — фиксированные концы; Cabinet.bindings.pIn.target=["M","a"] — путь; spatial-project mountAccess=[["PV+"],...] и terminal attachment.materials=["Cu"] — множества. studio5-gate формирует также JSON.stringify составных массивов адресов. Это исторические исследовательские представления, не автоматически допустимая нативная форма. До встраивания соответствующего среза классифицировать все входы, динамические выходы и ссылочные адреса, получить тестовые свидетели равенства, устранить излишние формы в том же срезе. Не переносить массивы в публичный формат. Вопрос #74 остаётся open; не объявлять HOLD всей ранее принятой поставки автоматически, но не закрывать критерий полноты.

## 4. Утверждённая последовательность: рабочая декомпозиция, без реализации сейчас

| Контрольная точка | Содержание и наблюдаемый выход |
|---|---|
| P0 | Настоящая инвентаризация и согласование расхождений (#2/#7/#74). P0-01 отдельный минимальный исправляющий PR с тестом перестановки custom ports и сохранением R5. Для P0-02 согласовать исчерпывающий список допустимых последовательностей; P0-03 — воротá каждого переносимого исследовательского среза. |
| M1 | Исследовать и предъявить минимальный нативный контейнер одной HTML_DBMS/5.1.0 для существующего AES/3, root projects/settings/library и исполнение по штатному контракту. Сравнить встроенный core и хост /5 с оригинальным GUI; выбрать один вариант на основании двухпроектного доказательства. Не создавать альтернативную БД, журнал, runtime-конвертер, новый RPC или новую оболочку. Два проекта с одинаковыми локальными ключами, одно изменение — одна штатная транзакция, старый HEAD открывается, второй проект/библиотека неизменны, отмена/ошибка/устаревший HEAD не коммитят. |
| M2 | Подключить существующий GUI к одному выбранному механизму хранения: список, создание/открытие/переименование/копирование/удаление, переключение без записи. Сохранить выбор щита, проводку, формы, отмену/повтор; явно согласовать судьбу незавершённых правок и undo в общей истории (штатная транзакция, не второй журнал). Два реально редактируемых проекта, один автономный HTML, повторное открытие без сети. Синтетический демо отдельно от рабочей БД. |
| M3 | Самодостаточный экспорт выбранного проекта {projects:{key:document}}, импорт со свободным ключом и явной коллизией/отказом, весь HTML сохраняет все проекты, библиотеку, настройки и штатную историю. Строгий JSON, экранированные ключи, изоляция, атомарность, независимые контейнеры. Полноценная многопроектность принимается пользователем здесь; зависимые определения добавляются по M4/M5 без изменения контракта без основания. |
| M4 | #78 конструктор: нативные локальные definitions и экземпляры, реальные порты/клеммы, простая и составная модель (две части одного типа), габариты, внутренние отношения, два предпросмотра в действующем GUI. Сначала #7 семантика/адреса KVM и тестовый корпус, затем один минимальный перенос; reuse closure-witness/composition/port only after audit. Общий шаблон и локальные значения имеют различимую область правки. |
| M5 | #78 библиотека и перенос: выбранный модуль с точным транзитивным замыканием, весь каталог, импорт/объединение с конфликтом дочернего ключа, без изменения старых проектов; повторный эквивалентный импорт без новой копии и пустой ревизии. Один формат пакета после приёмки. |
| M6 | Инженерные срезы #7: электрические намерения/порты/клеммы и обратная связность, физические общие участки, размещение и внутренние трассы, характеристики/режимы/нагрузка, защита и условные fault bounds. Разделить по S2–S5 и точным критериям. Не превращать исследовательские свидетели в невалидированные производственные рекомендации. Только параметрические расчёты без симуляции времени. |
| M7 | Прикладной проект AES: отдельный потребитель Studio, реальные данные и проектные ограничения проверяются инженером; универсальная Studio не зависит от конкретного дома. |

Нумерация P0/M1–M7 — рабочая декомпозиция ранее принятого порядка, не новые нормативные обязательства. На каждом этапе один открытый Draft PR, exact BASE/HEAD/TREE, все прежние применимые тесты, новые целевые отрицательные проверки, автономный HTML и авторская приёмка перед merge. Существующий CI не ослаблять; сравнение при новых функциях сохраняет инварианты прежних экранов и явно выделяет согласованные изменения. Каждый merge +1 и проверка HTTPS. Ни одного параллельного продуктового редактора, legacy, дублирующих идентификаторов и необоснованного рефакторинга. RepoGuard и ANet Memory сохраняются, платформу не обновлять без отдельного основания. #78 не начинать функционально раньше M4. #2/#3/#5/#6/#7/#74/#78 не закрывать по факту этой инвентаризации.

## P0-01 — реализация после авторской приёмки инвентаризации

BASE ac1e0c90782e0a9c10a938db820eb3e1119c2423, 2.2.66. Владелец разрешил канонический порядок автоматически размещаемых пользовательских портов. Единственный источник последовательности portEntries(n) возвращает пары ключ–ссылка, сортируя только custom по лексикографическому порядку ключа (не locale); nodePorts остаётся прямым доступом к каноническому словарю. nodeBox, редактор портов и выбор концов связи используют этот порядок. Встроенные типы сохраняют исходную последовательность; геометрическая формула, маршрутизатор, данные и формат не меняются. Никаких массивов ID в документе, вторых определений, изменений ядра или legacy.

На точном исходном HTML 2.2.66 новый тест p0-port-order.cjs воспроизвёл RED (позиции in/p2 и A/out различаются). На локально проверенной правке PASS: in=30,p1=60,p2=90 на входной стороне, A=40,out=80 на выходной; все встроенные типы сохраняют прежний порядок. Проверка не меняет порядок свойств исходного объекта. Нативный CI исполняет тест на реальном HTML и расширенный браузерный сценарий: импорт двух эквивалентных документов с физической связью, три точных DOM/PNG пары, обе формы, JSON roundtrip. Все прежние испытания неизменны. Результат CI фиксируется отдельно; P0-02/03 остаются исследованием, не разрешением менять формат.

Первый запуск P0-01: Node/сборка, RepoGuard и multiproject PASS; браузерное сравнение остановилось. Локальный Chromium на действительном HTML показал, что тест последовательно сравнивал columns и free: переход на страницу не сбрасывает netMode, который сохраняется после предыдущего шага. При явном выборе columns в обоих наблюдениях 3 пары DOM/PNG и 2 формы совпадают, JSON roundtrip PASS. Исправлена только подготовка одинакового состояния теста, условия равенства не ослаблены; повторный нативный CI обязателен.

## P0-02 — исследование канонической формы значимого порядка

На действительном HTML 2.2.66 проверены потребители: model.js entries/wireEntries, put/drop/checkCollection; editor.js initial board, меню, CRUD; diagram.js свободная раскладка и spread; overview.js/wiring.js группы и отводы; engineering.js/physical-ui.js расчётная группа. В демо 5 order-списков, 28 wireOrder, 4 design.members. Пять order-коллекций и wireOrder содержат 93 ссылки на ключи, уже имеющиеся в канонических словарях. Маршруты routes[board] и diagramRoutes[view][key].points — геометрические последовательности, не коллекции идентичностей.

A. Если порядок не несёт наблюдаемого смысла, использовать детерминированный обход ключей, как P0-01. Если порядок действительно нужен для сохранения конкретной раскладки, не удалять его. Исследовательский кандидат: один скалярный ordinal/rank в каноническом значении, а не второй список ключей. Для всех 33 коллекций фактического demo + 4 специальных ключа щитов ('2','1','__proto__','constructor') независимо проверено: 97 значений (93+4), построение rank, перестановка свойств и сортировка по rank в точности восстанавливают исходные последовательности, удаление rank восстанавливает исходные значения. Это конечный тест представимости, не изменение формата или GUI. Требуются проверка уникальности/границ рангов, вставка, удаление, перестановка, сохранение ссылок и точных GUI/расчётов. Не хранить одновременно rank и прежнюю order/wireOrder. Вариант предпочтителен для значимого порядка при требовании #74, но требует отдельной авторской приёмки, поскольку R4 уже принят с другой формой. Альтернатива оставить последовательности ссылок как специально обоснованное исключение требует явного согласования нормы #74. Не меняем норму ради старого кода.

B. design.members — непорядковый набор, UI представлен флажками, валидатор запрещает повторы. Тест на реальном calculateCircuit 2.2.66: room/socket/appliance, AC1 230 V pf=1, 23/46/69 W, c16 B2. Оба порядка допустимы; current 0.6000000000000001 против 0.6 A; выбранное сечение 1.5 mm² и номинал 1 A одинаковы. Различие 1.1102230246251565e-16 A — численная последовательность накопления, не физический порядок. Исследовательская форма members:{room:true,socket:true,appliance:true}; детерминированный обход ключей, сохранение математической семантики, отдельные пороговые тесты около выбора номинала/допустимости. Не вводить произвольный допуск и не менять формулы. Нельзя обещать побайтовое равенство всех вещественных результатов. Формат пока не меняется.

Решение владельца требуется по A/B до реализации: сохранение ранее значимого порядка без повторного списка идентичностей, membership KVM. Никаких runtime-конвертеров, автоматической конверсии AES/3 или двух валидаторов. При несовместимом изменении сначала согласовать версию и сохранность исходного файла; не объявлять существующие проекты новыми автоматически.

## P0-03 — инвентаризация всех статических исследовательских JSON

Точное дерево 2.2.66, 16 файлов research/multiproject/*.json: cable-project 77, characteristics-project 97, connection-limits-project 266, hybrid-b-project 100, hybrid-c-project 150, hybrid-c2-project 234, hybrid-project 54, hybrid-time-project 42, integrated-library 17, integrated-project 73, internal-cable-project 238, mounting-project 184, passive-fixtures 48, port-project 91, s4-final-project 344, spatial-project 325. Рекурсивный обход считает каждый массив один раз, включая вложенные. Итого 2340. Предварительная классификация по окружающему полю и пути, а не по содержимому чисел или виду первого элемента (например, все вложенные выражения в equations считаются как expression, адрес внутри ends — address):

| Семантический класс | Массивов | Кандидат/действие |
| --- | ---: | --- |
| Множества (ports, mountAccess, innerMountAccess, closedContacts, contactGroups.members, attachment.materials) | 268 | Словарь ключ→true; вложенный адрес как экранированная каноническая строка, проверка уникальности и разрешения целей |
| Фиксированные роли (ends, across, legacy passive fixtures) | 394 | Именованные концы, для напряжения положительный/отрицательный; не менять ориентацию или отождествлять клеммы |
| Адреса (target/core/node/terminal, вложенные ends и mountAccess) | 1176 | Один escaped JSON Pointer с определённой областью и типом цели; не JSON.stringify tuple, не склейка через произвольный разделитель |
| Коллекции законов equations/constraints | 66 | Исследовать семантику равенства, повторов и необходимости адреса. Не генерировать ID без основания; отдельная приёмка минимальной формы |
| AST выражений/guard/reset | 270 | Объекты с именованными операндами, явная роль операции и единиц; тест математической эквивалентности, без нового исполнителя |
| Геометрия/числовые диапазоны (pointsMm, pointUm, originUm, sizeUm, ambientC, sectionMm2 и исторические cableRoutes) | 160 | Кандидаты допустимых числовых последовательностей: проверить размерность и единицы, упорядоченность; не преобразовывать механически |
| Массивы ожидаемых результатов в passive-fixtures/expected | 6 | Только тестовый оракул, не формат проекта |
| Всего | 2340 | Не равно количеству дефектов |

Классификация покрывает все статические массивы по пути, но не является исчерпывающим аудитом динамических результатов или доказательством корректности каждого случая. Например, смена представления members/ports/ends требует проверки полноты/пассивной связности; адреса — строгой области идентичности и JSON Pointer escaping; выражения — доказательства равенства на математических свидетелях S3–S5. Контрпример неоднозначной склейки: ключ "a/b" и путь ["a","b"] должны различаться (/a~1b против /a/b), а "~" должен экранироваться как ~0. Форма адреса должна указывать на соответствующую сущность, а не вводить её вторичный ID.

При переносе каждого M-среза: точная инвентаризация затронутых динамических структур и потребителей, минимальная нативная форма, тот же математический алгоритм, независимый корпус исходов, перестановка ключей, отрицательные ссылки/коллизии, полный CI, GUI-приёмка. Не переписывать весь research заранее; не включать исторические исследовательские arrays в публичный формат. Вопросы #7/#74 остаются открытыми. P0-03 статическая инвентаризация выполнена, динамическая полнота — воротá соответствующих M-срезов. M1 не начинает перенос этих форм в AES/3.

Повторный нативный запуск a21599b (49091394058) снова остановился на board: исходное сравнение наследовало состояние редактора после R4 CRUD/undo/redo. Причина тестовой расходимости пока не считается окончательно доказанной в CI. Исправление подготовки испытания: две независимые offline browser contexts, одинаковые исходные состояния, один и тот же документ с переставленными ключами, точное сравнение всех прежних DOM/PNG и форм. Локальный Chromium на действительном коде (set_content, не file://) подтвердил совпадение всех пяти наблюдений. Ни одна предметная строка не меняется. Нативный CI необходимо повторить.

## P0-04 — физические клеммы и точки ввода проводов

Владелец предъявил дефект визуального присоединения проводов. [Issue #87](https://github.com/netkeep80/aes-studio/issues/87). Подтверждён анализом исходников: deviceFace создаёт декоративные винты независимо от nodeBox, провода берут координаты функционального порта, а текстовые a/b физического проводника не участвуют в геометрии. P0-01 не исправляет физическое присоединение. Рабочее направление: единый адрес и геометрия физической клеммы в KVM, общий источник для фасада, выбора конца и маршрута; неопределённые физические концы диагностируются, не угадываются. Предлагаемый порядок — после отдельной приёмки #86, перед M1, с согласованием области M4/M6. Точные схемы реальных аппаратов требуют подтверждённых данных. Не менять существующую публикацию, не добавлять второй маршрутизатор; отдельная приёмка геометрии и физической семантики. #87 открыт; реализация не начата.

P0-01 принят, #86 merged, main 4c52ddc96a602ef8d1913ba31429aed8dc8d352e TREE 5af78873c59dce21d16199d004f5587300fd65f3, 2.2.67 опубликована, 3/3 post-merge SUCCESS, HTTPS byte-exact SHA256 89f1c20024bd13dccafc2798c5e8996cfc33f349bd1dcb1d24653ef060a77a33. Владелец разрешил P0-04. [P0-04-TERMINALS.md](P0-04-TERMINALS.md): минимальный контракт, исполняемое свидетельство A, рабочая форма AES/4 и границы B/C. Изменение формата и судьба прежних обозначений подлежат отдельной авторской приёмке, A отдельно не объединять. Дефект ещё не исправлен, #87 открыт. P0-02/03 остаются открытыми.

P0-04 принят, #88 merged, 2.2.68 опубликована и проверена, #87 closed. P0-02/03 R2 зафиксированы в #74 comment 7671645958; владелец принял AES/5. [P0-02-AES5.md](P0-02-AES5.md) — контракт и реализация; P0-03 остаётся обязательной проверкой соответствующего среза, не переносить весь research.

## P0-03 / M1-A — нативный контейнер AES/5 (исследование)

BASE b3b54974b1289900f3141048e31e86a9707a5a47, автор принял P0-02 R3, TREE ca743009f84fadc71c713a0e458f00aa2c082604. #74/#7/#6 остаются открыты. В опубликованном редакторе exportHtml создаёт новый genesis с entry:current, localStorage хранит один проект, past/future — прикладная история в памяти. В исследовательском host /5 уже есть штатный read/patch, но gate принимает AES/research-s5-c1b, не AES/5. Перенос всего gate или подмена GUI запрещены.

M1-A: тест-only designer/m1-native.cjs берёт два действительных makeDemo из собранного редактора, одинаковые локальные ключи и различные данные, внешние ключи P/2~x и __proto__. Корень entry:null/settings/library/projects; сравниваются штатные транзакции встроенного и pinned Node core, один commit, изоляция, отмена, отрицательный test, отказ невалидного AES/5 до stage, stale HEAD и историческое открытие. В тесте открываются дополнительные существующие экспорты core; runtime и сборка редактора не меняются. Корень с entry:null не является полным ST-BR-02: код всё ещё находится в HTML, не в БД. Ни новый RPC, ни адаптер формата, ни второй исполнитель не создаются. Это только первый нативный свидетель, до решения по хосту нужно воспроизвести тот же AES/5 с неизменным GUI и фактическим штатным host /5, включая сохранение/открытие всей истории. Не заявлять M1 PASS до сравнения и авторского решения; P0-03 остаётся обязательной проверкой каждого M-среза.

## M1-B — штатный host, исследовательский GUI-срез

M1-A HEAD 6482fd763ebd6f24d02fa947d511ec93cbcc6fcd, 3/3 CI SUCCESS, native witness PASS: https://github.com/netkeep80/aes-studio/actions/runs/49111522622. M1-B проверяет действительный host /5.1.0, один root entry/settings/library/projects с двумя нативными AES/5. Входной код собирается из точных файлов публичного редактора; модель, валидатор, CSS, shell, физические и электрические рендереры, маршрутизаторы и формулы не переписываются. Исследовательская сборка заменяет только границу запуска, выбора проекта и записи (вместо localStorage/genesis штатный read/getHead/patch); не содержит второго core, не подключает research-gate, не меняет RPC. На этом срезе разрешён только rename проекта; остальные изменения намеренно отказаны, не считать CRUD/Undo/Redo/импорт/экспорт принятыми. Сохранение всего HTML — только host. Сравнение точного CSS, DOM/SVG трёх щитов, реальные формы выбора и переименования, отмена trusted preview, один commit, неизменность всего root вне title, native save и offline reopen с историей. Библиотека и настройки — синтетические записи, не их функциональный редактор. Не заявлять полную GUI-эквивалентность или готовность M1 до CI и авторского решения; артефакт исключительно для исследования. Полный путь асинхронных правок/Undo/Redo требует M2, без прикладного персистентного журнала. Stale guard M1-A уже проверен; гонка getHead→RPC и отзыв сессии подлежат отдельному браузерному испытанию.

M1-B R1: build 49112798815 остановлен строгим тестом duplicate runtime storage: проверка захватила слово genesis. в поясняющем тексте диалога (не вызов API). R2 устраняет этот текстовый ложный сигнал без ослабления запрета; повторный native/browser CI обязателен.

M1-B R2: native build PASS, CSS and all 3 board DOM/SVG exact PASS in Chromium; browser stopped waiting for exact accessible label «Проект» of the native select. R3 uses the explicit name attribute inside the visible original dialog and asserts the exact two project keys and chosen value before submitting. No acceptance criterion is removed. R2 run 49112890179, job 151076507264; repeat full CI required.

M1-B R3: 49113117127/151077224695 — сборка и 3/3 точных DOM/SVG щитов PASS, оба ключа в select PASS, реальное подтверждение не переключает проект. Host pin sandbox=allow-scripts (без allow-forms), CSP form-action none; исходный обработчик зависит от submit. R4: в исследовательском entry существующая форма/валидация/единый onSubmit сохраняются, кнопка подтверждения и Enter обрабатываются непосредственно (reportValidity), без браузерной отправки формы. Не менять host и его CSP. Добавлено реальное испытание отзыва sandbox при незавершённом trusted preview через поле IDH, открытия исторического и текущего HEAD и побайтовой эквивалентности JSON-снимка БД. getHead+test выбранного проекта не является общим атомарным CAS всего HEAD; в текущем host смена IDH/редактор/отзыв session прерывают RPC, host guard фиксирует epoch/session/revision при RPC. До испытаний не утверждать полноту защиты от всех гонок, ABA или внешних записей. R4 native/browser CI обязателен.

## M2-A — принятый M1 и асинхронная граница

Владелец принял M1-B R4 FINAL HEAD 7103aba2ba4ef609480c1990db4c7219c12fd41b TREE 3ab51310a88dccd56859fd1844ab6e1e6bb841d1, 3/3 CI SUCCESS, штатный host как основу, PR #90 не объединять. M2-A расширяет тот же research entry: единый commitProjects, изменение модели только после ответа штатного patch и проверенного readback; формы/перетаскивание/трассы ожидают commit, ошибка отмены не закрывает форму, проектные add/copy/remove используют test коллекции. Исходные предметные файлы и опубликованная сборка не меняются; статические точные замены остаются исследовательским монтажом, не runtime-конвертером и не окончательной архитектурой production. Один источник предметных функций. Ввод последнего пустого контейнера/удаление последнего проекта и демо-политика остаются M2, не объявлять полную CRUD-приёмку. Импорт/экспорт M3. Undo/Redo: pinned sandbox API предоставляет только read текущего HEAD/getHead/patch/exportJson; historyOpen/historyPage/historyEvent доступны хосту, не sandbox. Открытие старого IDH отзывает session; запись в исторический HEAD может разрушить successor и не является корректной отменой. Без исторического чтения через действующий контракт нельзя обещать полноценный Undo/Redo на штатной истории в приложении без дублирующего журнала. Не добавлять API и не хранить snapshots/past/future. Штатная история хоста доступна; окончательное решение отдельно, не считать M2 закрытым. M2-A браузер: отмена и повторная отправка реальной формы щита, подтверждение, create/copy/delete/cancel, сравнение root и числа записей. Все прежние M1 тесты сохраняются; полное покрытие остальных GUI-операций и проверка гонок ещё требуется.

M2-A R2: в исходном R1 M1 browser ожидал прежнюю семантику закрытия формы при отмене, несовместимую с новым требованием сохранения черновика; сохраняется проверка неизменности HEAD и модели, добавлены точная сохранность поля и повторное подтверждение той же формы. Планирование CRUD перемещено внутрь единственной блокировки до чтения коллекции, чтобы не допускать конкурентную подготовку. Проверить полный CI, не объявлять PASS по исходникам.

M2-A R3: R2 HEAD 2f6fe9b515408d9f295c733ecc2785cce6fd837a, TREE 7cbf18f90cbbef4f8f8e3cd779cd9d3783c89588 — 3/3 workflow SUCCESS, including native browser/offline and candidate evidence (49114484193). R3: selected key/model are null iff collection is empty; last removal is a native remove with exact dictionary test, checked readback /projects={}, no synthetic project; project menu exposes only valid actions and create-first uses normal native add. Project selection and picker use the same busy lock; project-scoped selections and drafts are reset on switch; dialog cancel/input blocked while transaction in progress. Native GUI test extensions: real pin gesture on second project; cancel/retry route, exact physical terminals and native history; apparatus create/placement drag on first; last delete/cancel, offline empty reopen, create-first, full root equality at each isolation check. Local pinned assembly and syntax PASS; Chromium unavailable in local executor; full native CI required. No change to source/model/math/platform or production entry.

### M2 history research: native navigation versus compensation

On pinned HTML_DBMS/5.1.0, trusted historyOpen/historyPage return authenticated event ordinal, head and predecessor. The existing JSON editor opens an event snapshot or anchor, revoking the application session. Native preparePatch at a predecessor with an existing successor reports occupied; commit without explicit overwrite rejects SUCCESSOR_OCCUPIED. This is not Undo. The test-only m2-history.cjs replays the native origin/tip, rejects an occupied write with byte-identical physical records, then appends compensating title change and redo at the actual tip. All four IDHs open, old physical records unchanged; code/library/settings/peer exact. This demonstrates feasibility of non-destructive compensation by trusted host using native replay, not an integrated GUI Undo/Redo implementation. The sandbox cannot enumerate history or read a historic IDH through its current getter. A pair of different histories may yield the same current project while having different prior values; current read/getHead/patch cannot recover the predecessor payload, and getHead is an opaque identifier, not that payload. Restore by native historical navigation is manual, whole-container, session-revoking, and unsafe to edit at the predecessor. No application journal, runtime converter, API changes or new executor. A minimal integrated solution would require a separately agreed trusted-host action reconstructing values from native history and writing compensation at verified tip; its event-selection and redo policy must be specified. Do not silently use successor overwrite or add RPC. M2 remains open; M3 exchange and production migration remain separate. PR #90 DRAFT, no merge.

M2-A R3 CI 51932098637/160563206626: build (including history witness), RepoGuard and multiproject PASS; previous smoke and M1 DOM/SVG/history/revocation PASS. M2 physical wire submit and confirmation completed; Python root comparison stopped on missing special key __proto__. R4 hardens the evidence boundary: transfer JSON text instead of Playwright object serialization, parse in Python, assert exact initial KVM keys. Also harden M1 comparison. No test/criterion removed; must rerun before concluding whether native roots are isolated.

M2-A R4 CI 51932299934/160563848558: source/build/RepoGuard/multiproject and M1 PASS. Hardened JSON-text proof passed initial special keys, real physical pin gesture and wire save on __proto__, isolated root and route cancel/retry, apparatus creation on P/2~x. Test stopped waiting for transaction preview after Playwright drag_to. R5 uses actual mouse down/multiple moves/up on identical source and target (including repeated move over target for native dragover) and logs observed DOM event types and toast on failure; no synthetic patch or lowered acceptance. Re-run required.

M2-A R5 CI 51932591101/160564771602: native build and previous M1/physical GUI steps PASS; gesture trace records dragstart only, no dragover/drop/dragend after real mouse moves, no transaction. R6 replaces HTML drag/drop event plumbing in static research assembly with Pointer Events for the same original placement buttons, using pointer capture as existing wire/diagram interactions do; same destination cell, same original change mutation and validator, no second implementation or new RPC. Native device image/styles untouched, only draggable attribute is removed. Reopen placement fixture separately after CRUD/empty assertions so independent results remain observable. Full browser CI required; no claim that cause is universal across browsers.

M2-A R6 CI 51932956228/160565924534: build, RepoGuard, multiproject, M1, pin/route/apparatus, create/copy/delete, last-delete cancel/retry and exact empty cold reopen succeeded through the respective assertions. Browser then timed out matching exact text «Нет проектов.» inside .empty which also contains the create button. R7 targets that actual DOM element, explicitly checks the message, absence of project select and presence of create button; no application code change or criterion reduction. Continue create-first and real pointer placement assertions and full CI.

## GLOBAL AUDIT G152 — принятая владельцем коррекция

[Полный аудит](https://github.com/netkeep80/aes-studio/pull/90#issuecomment-8101504690),
[контрпримеры](https://github.com/netkeep80/aes-studio/pull/90#issuecomment-8101391499),
[редакция плана](https://github.com/netkeep80/aes-studio/issues/2#issuecomment-8101515397).
Authority ANet G152: 70526b436080a2176eaacf329a5fa6c304ca2446.
Владелец принял результаты и коррекцию, подтвердил HOLD M2-B R4 и поручил R5:
регрессии D01–D05, исправление причин, повторный независимый аудит. D04 —
запрет обычной записи приложения на занятый successor; отдельная явно
подтверждаемая административная перезапись сохраняется.

M2-C: после устранения блокирующих замечаний завершить нативную интеграцию
оригинального GUI непосредственно в исходных модулях; один entry, один host,
одна транзакционная граница, без текстовых замен поведения во время сборки,
второго ядра, localStorage сохранения или второго журнала. Старые автономные
файлы не переписывать. Отдельная пустая рабочая БД и synthetic demo.
До производственного выпуска требуются допуск upstream и точный pin, полная
матрица нативных проверок и отдельное разрешение владельца; PR #90/#82 не merge.

M3-A: перед окончательной фиксацией переносимого формата исследовать конечную
семантику составных аппаратов, область локальных ключей, вложенные экземпляры,
канонические адреса, терминалы, внутренние отношения и замыкание зависимостей.
Без реализации конструктора на этом этапе. M3-B: переносимый проект, одна
нативная транзакция импорта, конфликт/отказ без записи. M4 — конструктор, M5 —
библиотека и перенос модулей. M6 декомпозировать по связности, пространственной
геометрии, материалам и общим участкам, режимам и характеристикам, защите и
аварийным расчётам; M7 — отдельный прикладной AES. P0-03 контроль KVM каждого
переносимого среза продолжается. D06–D08 остаются в реестре до предметного
решения, не выводить принятие новой нормы из принятия рабочего плана.

# M3 FINAL AUDIT R1 — HOLD, без отмены авторской приёмки исследованных срезов

27.12.2026. Автор принял M3-B R1 FINAL **в исследованном объёме**, после чего поручил итоговый аудит M3. M3-A R2 и M3-B R1 не переписываются и не объявляются непринятыми. Выход из M3 и начало M4 пока не рекомендованы: найдено отождествление различных собственных ключей в исходном GUI, подтверждены ещё три границы/дефекта. Архитектуру, нормативы, lifecycle, принятый код, pin, версии и рабочие PR этот аудит не изменяет.

## 1. Воспроизведение исходной контрольной точки

- ANet Memory G157: authority `d6f1589c54732023af956d8e95b32015f47a7dab`, root SHA-256 `311ea7fcaac146d76b8fd8c64af5e008a1af51f5f8e2d7f7212a0ed13e63fdd5` (739906 bytes, recovered exact file and live manifest). application_effects_allowed=false.
- AES Studio [Draft #90](https://github.com/netkeep80/aes-studio/pull/90): `9517a1feeebddc9f10eb37b867fbb4f8241e6a7d` TREE `cb65cb8a91c79d9aa28974affd501cd366c03711`, main `b3b54974b1289900f3141048e31e86a9707a5a47` published 2.2.69. M3-A R2 accepted `30262181ab2a2c3213f518f1d28342f1bae69acf` TREE `a069f8b0ea8c9731f857b5c63f2909d0950ef593` is ancestor.
- HTML_DBMS [Draft #82](https://github.com/netkeep80/html_dbms/pull/82): `ef89dd7ecb64f874cc1679248093d975df7ab3ad` TREE `7a9b138ccc21e3e5fb75230af93e7d4af3d4e2ab`. Pin exact shell/core, publicationApproved=false. No release authorization.
- 26 exact source blobs of Studio/platform and M3-A witnesses compared to GitHub; 23 exact research dependencies compared (2 overlap; 47 distinct). Fresh deterministic empty/demo builds with CI version 2.2.70 exactly reproduce `17a7c8551177413033b2a27877b3547e0e1d925b8590b6baa60bfd40a0100cfb` (282302 bytes) and `d7cd99431c9da1f84637cebff23103e5e64c2a80c31082903a3e0d73a1858aec` (290399 bytes). Re-read actual logs of all three workflows on this exact tree: [native build and browser](https://github.com/netkeep80/aes-studio/actions/runs/52083614414) SUCCESS (jobs 161045863247, 161045863426; deployment SKIPPED); [RepoGuard 6.3.0](https://github.com/netkeep80/aes-studio/actions/runs/52083614432) SUCCESS J1 285/285, J2 52 rooted; [platform witness](https://github.com/netkeep80/aes-studio/actions/runs/52083614450) SUCCESS. These are existing real Chromium results, not a fresh Chromium run of the new counterexamples.
- Re-ran exact Node tests `r5-integration`, `m1-native`, `m2-history`, `m3b-portable` (2026 parser texts and 23 bad files). Re-ran historical named research witnesses (116), M3-A R1 (9), R2 (52 including all 512 type graphs). All passed in their respective scopes.

## 2. Independent closure witness

`research/multiproject/m3-final-witness.cjs` extracts exact pure transfer/parser and existing asynchronous `projectAddition`, `commitProjects`, `exportProject`, `studioPicker`, `opt` from the exact delivered source. A test-only adapter uses the real pinned `HTML_DBMS` core to read, prepare, cancel, commit, undo/redo and cold-replay independent native stores. It does not duplicate product logic, simulate all trusted host UI, implement a new executor or become a product module. Source and destination expected values are fixed independently of actual output. Node `assert.deepStrictEqual` and native root Patch `test` compare typed JSON values (no Python bool/int coercion). Existing calculator and physicalRows compared only for equality, not engineering accuracy. `m3-final-picker.py` independently parses the real renderer markup with lxml, not Chromium. Run from repository root with Node 24 and Python/lxml:

```sh
node designer/build-native.cjs /absolute/platform /tmp/aes-demo.html 2.2.70 demo
node research/multiproject/m3-final-witness.cjs designer /absolute/platform /tmp/aes-demo.html /tmp/aes-option-cases.json
python3 research/multiproject/m3-final-picker.py /tmp/aes-option-cases.json
```

A01: exact source export, cancellation and no write. A02: independent destination with different settings, differing same-key catalogue data and occupied project key; cancel, unfinished route, explicit remap, exact whole root, one append and every previous record unchanged. A03: cold replay, equality of physical projection and existing calculation, historical export, occupied successor refusal, compensating Undo/Redo. A04: 96 round trips with unordered map permutation, own keys, special names, Unicode, numeric zero and nullable/absent data, native equality. A05: A→B→C, each has independent settings, library and project conflicts; new outer keys, unchanged entire internal documents, different existing catalogue data not imported/replaced; physical projection and existing calculation equal after cold replay, source and intermediate store immutable during export. A06: six explicit G152 negatives (AES/2, AES/4, literal duplicate, escaped duplicate, broken ref, candidate M4 schema) refused before patch. For real file/host preview/cancel/negative bytes/empty collection and history use verified exact R1 Chromium log.

All six groups PASS in investigated scope. New audit intentionally reports counterexamples as observed behavior; a successful execution of witness is not a declaration that these counterexamples are good behavior. Raw Node log SHA-256 `96cd373b8b69cbd910aa2fd3d955dc513cb9362d4ac8eb32409b716cf83f8acc`; lxml log `40635822fb5e6b8770807d7ab4b72809312991dc6d48b94907c746534783fb43`.

## 3. Findings

### F02 — P1, identity through HTML rendering (new)

[projectAddition](https://github.com/netkeep80/aes-studio/blob/9517a1feeebddc9f10eb37b867fbb4f8241e6a7d/designer/editor.js#L90-L113) admits any nonblank string <=160. [studioPicker](https://github.com/netkeep80/aes-studio/blob/9517a1feeebddc9f10eb37b867fbb4f8241e6a7d/designer/editor.js#L422-L427) builds `option value` with the exact key as HTML attribute text. `esc` escapes markup chars, not NUL or line endings. Six projects with keys A\u0000Z, A\rZ, A\nZ, A\r\nZ, __proto__, A/~Z were all actually added by native commits and exact stored keys read back. Independent HTML parser of the exact resulting selector (7 options including ordinary) gives A\uFFFDZ instead of A\u0000Z; A\rZ, A\nZ and A\r\nZ all become A\nZ. This is a concrete non-injective mapping from valid native identities to GUI option values, resulting in unavailable selection or selection of another project (risk of edits to wrong project). No database corruption was executed; raw markup and independent HTML parse prove aliasing, actual Chromium regression required before fix acceptance. Ordinary special names survived. **Block M3 closure.** Do not normalize/rename stored identities. Native GUI may set option.value via DOM property or equivalent lossless transient binding; no persisted alternate IDs. Test all three disjoint keys concurrently, selection, export, re-open, edit and exact unaffected peers in Chromium; include own keys and Unicode variants.

### F01 — P2, D06 admission gap now exposed through import

[checkPhysical](https://github.com/netkeep80/aes-studio/blob/9517a1feeebddc9f10eb37b867fbb4f8241e6a7d/designer/engineering.js#L78-L85) checks the board exists, points and range, not incident physical relationship. On `line2/w2` both ends lie in `main`; `routes.solar=[{x:11,y:22},{x:11,y:33}]` passes decode/checkModel and a real native append. GUI board geometry includes a wire only if one or both end devices appear in that board and physical inputs are defined ([drawGeometry](https://github.com/netkeep80/aes-studio/blob/9517a1feeebddc9f10eb37b867fbb4f8241e6a7d/designer/wiring.js#L81-L94)). This route is not applicable in the current editor. D06 known; the import now carries it into independent DB. Clarify before enforcing: active current-model board route belongs to incident board; transit routes not represented by this editor belong to future explicit M6 semantics, not silently inferred. Define treatment of moving/removing endpoints/boards and unknown geometry, no silent deletion of existing data/drafts. Add exact negative import with no append and GUI CRUD regressions; no duplicate validator just for import. Until author decision and correction, no claim of full semantic admission ST-IF-04. D07 numerical and D08 lifecycle remain separate, not modified.

### F03 — P2 applicability/resource-policy gap (known limit, demonstrated newly)

Existing [portable-project.js](https://github.com/netkeep80/aes-studio/blob/9517a1feeebddc9f10eb37b867fbb4f8241e6a7d/designer/portable-project.js#L1-L18) and [host exportJson](https://github.com/netkeep80/html_dbms/blob/ef89dd7ecb64f874cc1679248093d975df7ab3ad/src/app.js#L158-L165) both intentionally cap UTF-8 transfer at 8 MiB. R1 was accepted within this bound. A new counterexample, 2300 legitimate unplaced load nodes within the 3000 entity limit, using CJK fields within existing string maxima, yields 9,071,408 portable bytes; full state with entry 9,256,290 bytes (native state cap 33,554,432). `checkModel`, native genesis proof and read of last node PASS; exact encoder refuses export, 8,388,608 cap. No data loss, but universal portable export of every admissible current AES/5 project is not proved and actually false. Need explicit author resource-policy decision: retain a documented bounded scope with visible preflight for portability (do not silently prohibit or shrink valid documents) OR research and approve safe increase of existing host exportJson limit, with resource and security evaluation and exact boundary tests. No new RPC, splitting format, compression/legacy conversion, pin change, or rule change without approval. M3 closure must state scope and decision; no claim that increasing size alone guarantees native commit (whole-state, work, history limits also apply).

### F04 — P2 diagnostics ST-DATA-03 (new concrete witness)

[checkModel](https://github.com/netkeep80/aes-studio/blob/9517a1feeebddc9f10eb37b867fbb4f8241e6a7d/designer/model.js#L189-L196) correctly refuses dangling node references; distinct `line1/from/node=missing-A` and `line2/from/node=missing-B` both yield only «Линия должна соединять два разных устройства.» No path/target, despite ST-DATA-03 criterion requiring identification of problematic reference. Atomic refusal holds. Provide stable human-readable canonical source path + target for reference errors in the single existing validator (project key separate), test both distinct failures and no mutation. Do not start a parallel validation subsystem.

## 4. Normative trace — scope vs full implementation

The accepted requirements are unchanged (including lifecycle). Audit uses direct texts from exact product head. `PASS scope` means only current AES/5 and available transport evidence, not formal lifecycle admission or physical certification.

| Requirement | Conclusion / evidence |
|---|---|
| ST-BR-02 | PASS current storage, two+ native projects and one native history, full HTML reopen confirmed previous CI and fresh replay |
| ST-DATA-01 | PASS persisted KVM, map permutation, no duplicate own ID; GUI identity F02 blocks complete operational closure |
| ST-DATA-03 | refusal PASS, diagnostics F04, route applicability F01 |
| ST-DATA-04 | native collection PASS; F02 GUI alias |
| ST-DATA-05 | M3-A local dependency kernel research PASS; product type dictionary/constructor M4/M5 open |
| ST-DATA-06 | envelope and preserved outer key PASS for admission/transfer; re-select F02, transport bound F03 |
| ST-DATA-08 | current physical terminal roles preserved; M3-A finite witness PASS, full passive conductivity M4/M6 |
| ST-DATA-09 | preserved electrical intents in exact JSON + M3-A native relations; no new solver |
| ST-DATA-10 | R2 research 512 type graphs, 25 DAG/487 cycles; product composite types M4 |
| ST-DATA-11 | native canonical escaping and R1/R2 typed relative paths research PASS; F02 external GUI encoding distinct concern |
| ST-DATA-12 | research boundary/ownership/explicit edges and historical witnesses PASS scope; product composite M4/M6 |
| ST-DATA-14 | R2 scalar domain/scope, null vs zero, no time executor; M4/M6 parameter/quantity/mode integration open |
| ST-DATA-15 | exact routes/geometry preservation, F01 applicability; M6 physical lengths and true geometry open |
| ST-FR-19 | dependency-first collision counterexample research PASS; real shared library inclusion M5 |
| ST-IF-01 | AES/2,/4 and proposed grammar negative, native browser wrong format earlier; source file never altered |
| ST-IF-02 | literal + escaped duplicate, native strict parser 2026 texts, previous actual browser duplicate PASS/refusal |
| ST-IF-03 | exact selected current/historical project export, no writes, prior native host preview PASS in <=8 MiB scope; F02,F03 wider closure |
| ST-IF-04 | one transaction and exact failure/cancel/stale evidence; F01 domain gate, F04 diagnostics; post-confirmed write readback failure cannot imply rollback |
| ST-IF-05 | explicit outer key remap, occupied project refusal; A→B→C differing unused catalogues kept; F02 identity, product type conflicts M5 |
| ST-IF-06 | current AES/5 has no external data dependencies for built-in kinds and local custom ports; A→B→C scope PASS; future T1/T2 user definitions M4/M5 research only |
| ST-IF-07 | A→B→C exact root, own keys, rank, nullable values, physical projection and existing calculations equal; actual new browser chain and identity F02 needed; F03 scope |
| ST-IF-08 | actual JSON and full HTML distinct, stored entry/settings/library/projects/history preserved; existing CI and native replay |
| ST-P002-01 | existing author-approved minimality technical scope; lifecycle false/false/false unchanged D08, no invented author normative change |

## 5. M4 readiness and corrected exit gate

M3-A R2 has enough researched semantic foundation: KVM, finite acyclic graph of type definitions independent of electrical cycles, explicit immediate-child boundary bindings, relative typed occurrence addresses, own keys, no globally expanded IDs, count by DAG with saturating witness budgets; no physical conductance from membership/port incidence. Parameter precedence explicit per-occurrence override (null/0 distinct) > explicit literal/immediate parent alias > own default. No time solver. Native patch pointer is not a virtual occurrence address. Imported whole project remaps only outer key. Inclusion of a selected type/catalogue must compute dependency closure and compare parent values after remap, not literal equivalence of owner definitions; M5 only. Full product schema, physical mounting access, calibrated resource limits, modes/characteristics and domain verification remain not accepted production semantics. No need redesign M1/M2, no need start another engine or runtime format.

Recommended **M3-C (closure correction) R1** before M4:
1. Reproduce F02 in real Chromium and fix lossless selector at original GUI boundary; exact GUI key, head, root, previous records, peer mutation witness, cold reopen, import/explicit remap/export both direct and after selection. Same test should fail before fix. Keep source keys intact, no artificial persisted identity.
2. Agree current-route ownership/transition rule, repair D06 in existing model gate + same CRUD transaction, preserve drafts/data through relocations; F01 rejection and normal incident-board route positive.
3. Decide F03 transport bound explicitly (maintain current ≤8 MiB scope with warning/preflight, or separate audited existing host-cap change). Include exact cap-one/cap/cap+one tests, large native proof, whole-store/resource refusal and no partial writes. No hidden change to upstream or norms.
4. F04 diagnostic path/target and exact refusal.
5. Actual Chromium A→B→C with independently generated different settings/catalogues/current projects, all previous tests, strict negative and native Undo/Redo; exact build+CI+RepoGuard; repeat independent audit. Author M3 FINAL acceptance then M4 first simple/composite type research-to-product specification. #90/#82 remain open Draft, no merge or publication. Platform acceptance/release/pin change still independent explicit user gate.

Limitations: no new browser execution in local workspace (Chromium binary absent); independent HTML parse proves aliasing but user-visible behavior needs actual Chromium red/green. A→B→C adapter uses exact source functions/native core, not actual host dialogs, which earlier CI did test for two containers. Not exhaustive of all concurrency, browsers, arbitrary graphs or engineering attestation. No product modifications and no claim of new CI on the research-only evidence branch. All prior accepted scopes preserved; conclusion HOLD for **M3 close**, not rollback of the user's M3-B R1 acceptance.

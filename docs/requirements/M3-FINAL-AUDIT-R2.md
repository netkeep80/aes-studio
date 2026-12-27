# M3 FINAL AUDIT R2 — independent re-audit after accepted M3-C R2

**Verdict: HOLD M3 closure; F01–F04 confirmed fixed within the accepted scope, new F05 needs correction.** This does not revoke author acceptance of M3-A R2, M3-B R1 or M3-C R2 in their investigated scopes. M4 remains open, not started. No merge or publication authorization.

## 1. Identity and owner decisions

- ANet Memory G159, authority `bd12096af6523243aebe33c04886e47f46a37430`, root SHA-256 `45d1e48c72a58cc079dd3754c9d08b8fbedfadd4511c8bd8adeb2eb3891fd29f` (761075 bytes), exact verification.
- AES Studio [PR #90](https://github.com/netkeep80/aes-studio/pull/90), OPEN Draft, audited HEAD `43641d666fa4a52a00bddc99dc99aeb20920ed94`, TREE `0ea1289b71f43ce1032632a5b2e5f8475ec06c8a`. Main `b3b54974b1289900f3141048e31e86a9707a5a47`, published 2.2.69.
- HTML_DBMS [PR #82](https://github.com/netkeep80/html_dbms/pull/82), OPEN Draft, exact pin `ef89dd7ecb64f874cc1679248093d975df7ab3ad`, TREE `7a9b138ccc21e3e5fb75230af93e7d4af3d4e2ab`, publicationApproved:false. No platform changes.
- Owner explicitly accepted M3-C R2 FINAL in investigated scope, confirmed F01 (reject invalidating changes to a retained manual physical route until explicit reset; current incident board + both physical terminal geometries; transit M6) and F03 (retain existing 8 MiB UTF-8 transfer bound with visible preflight, valid larger native documents remain unaffected; host cap increase separate), requested repeated final M3 audit, and forbade merging #90/#82.
- No normative text/lifecycle mutation. New report and test witness are research evidence, not product runtime.

## 2. Verification and reproducibility

Compared exact Git blob hashes of 26 original product/test/CI files, five M3-A research files (one old local documentation copy had trailing newline difference; retrieved exact candidate), five pinned host files. The 23 relevant requirement YAML cards were retrieved at audited HEAD. All executed product/research code and host core match candidate bytes. No local browser installed: the existing actual Chromium evidence is from exact R2 CI, not a fresh browser execution for this audit.

| Check | Result |
|---|---|
| R2 GitHub Actions | 3/3 workflow SUCCESS, including [native build and browser](https://github.com/netkeep80/aes-studio/actions/runs/52088182909), [RepoGuard 6.3.0](https://github.com/netkeep80/aes-studio/actions/runs/52088182923), [platform witness](https://github.com/netkeep80/aes-studio/actions/runs/52088182924); deploy skipped |
| RepoGuard | J1 291/291, J2 52 rooted, exact merge tree |
| CI-version 2.2.70 HTML rebuild | local and CI identical; empty 284427 bytes SHA-256 `5c76e1c4467989cb0e2fef5714b7e334a60ebd944acc9c5fd8b645234ae2e643`; demo 292524 bytes SHA-256 `a0c0b6c90c53beeb48969ad9182ccbf08518a9908aac80e78520e117dcbafe33` |
| Fresh local R5/M1/M2 native and host history witnesses | PASS |
| Fresh M3-A R1/R2 | 9/9 and 52/52 groups PASS, 2954 distinct canonical addresses, 512 finite directed type graphs (25 DAGs/487 cyclic) |
| Fresh M3-B | linked parser parity 2026 texts, 23 negative cases, exact whole state and native history PASS |
| Fresh M3-C | F01/F04 native gate, F03 byte boundaries 8388607/8388608/8388609, native overlimit proof and independent fixture PASS |
| Fresh independent A01–A06 | 96 semantic round trips, A→B→C independent settings/library, remap/collision/cancel, historical view, rollback refusal, native Undo/Redo, cold replay PASS |
| Independent F01 | 108 cases — 10 positive, 98 negative, exact ownership and geometry oracle PASS |
| Independent F02 | 13 distinct native keys plus ordinary key, actual arguments to Option, no write PASS; earlier exact CI tested actual Chromium RED/GREEN over 8 distinct keys |
| Independent F04 | six dangling references with exact escaped source and target refusal PASS |
| New independent F05 | three deterministic counterexamples with native append: FAIL GUI data preservation; PASS native history integrity |

Raw fresh replay log SHA-256 `d68751200bc346ca4a99139936904575432530edd855fa2397fb35727189139d`; independent witness stdout SHA-256 `37201cb2eb5af6c967345f329711d2640ca6cd3f31812ceb58f778eec5170189`, reproduced byte-for-byte in an additional run. A successful witness exit means observations reproduced, not that a counterexample is accepted behavior.

Reproduction from the exact candidate (path arguments are an exact checkout and pinned platform):
```sh
node designer/build-native.cjs /path/to/html_dbms /tmp/studio-demo.html 2.2.70 demo
node research/multiproject/m3-final-r2-witness.cjs designer /path/to/html_dbms /tmp/studio-demo.html
```
The second command is a separate research witness. It extracts the actual entry source and validates it using the exact native test loader. Its form adapter captures initial values without browser normalization, executes the exact production submit closures, and routes actual patch operations to the pinned native core, not a replacement editor or DB. The earlier real Chromium tests remain evidence for F01–F04 and A→B→C. A new Chromium regression is required for F05.

## 3. F01–F04 closure in accepted scope

F01 — incident board and two known physical terminal entries. Matrix independently enumerates endpoint placement in {none,main,solar}, owner in {main,solar,reserve}, both entry availability booleans. Native rejection precedes preview; real R2 Chromium also observed refusal preserving the unsaved form, explicit reset then board CRUD. Transit rule not inferred. F02 — no persisted alternate IDs; raw JSON keys passed to DOM Option, observed live Chromium old alias and new correct selection/export/edit/cold replay. F03 — 8 MiB is explicit supported transfer bound, not cap on every native state. Both native and GUI refusal over cap, no write. F04 — current model gate emits canonical source/target paths with escaping, independent examples include board, terminal, area, member, port and cable. No duplicate parser, state journal or calculation executor.

## 4. F05 — P2, blocking M3 closure: unchanged/unrelated form data changed after successful import

### F05a: no-op project title apply
Source [editor.js L335–340](https://github.com/netkeep80/aes-studio/blob/43641d666fa4a52a00bddc99dc99aeb20920ed94/designer/editor.js#L335-L340). Valid title `"  Imported metadata  "` is imported exactly using the real decoder and native commit. The form callback gets the exact original untouched value, calls trim(), and creates a native revision with `"Imported metadata"`. No user field change. The same effect follows in a text input containing ordinary spaces; this is independent of CR/LF HTML tokenizer behavior.

### F05b: edit only board name changes other data
Source [editor.js L250–257](https://github.com/netkeep80/aes-studio/blob/43641d666fa4a52a00bddc99dc99aeb20920ed94/designer/editor.js#L250-L257), actual [areaField](https://github.com/netkeep80/aes-studio/blob/43641d666fa4a52a00bddc99dc99aeb20920ed94/designer/physical-ui.js#L7) defaults to empty selector when absent. Input board with `location: "  Zone A  "` and no area property is valid and imported unchanged. User edits only name. Handler produces intended name plus unintended `location: "Zone A"` and new `area: ""`. Exact root oracle compares both expected unintended changes and untouched peer/settings/library; prior physical records are identical.

### F05c: no-op apparatus Apply loses explicit null and trims note
Source [editor.js L275–300](https://github.com/netkeep80/aes-studio/blob/43641d666fa4a52a00bddc99dc99aeb20920ed94/designer/editor.js#L275-L300). Valid imported q1 includes `xy:null`, `freeXY:null`, `note:"  Imported note  "`. Test controls return unchanged values and terminal rows. On Apply, the exact handler reconstructs the node, trims note and fails to retain these two explicitly present null values because truthiness guards omit them. The real core commits precisely this difference and no other data. Null is not identical to absence in the portable JSON document. The witness verifies the full expected root, including the peer and entry/settings/library, one new physical record per action and all previous records retained. Compensating Undo and Redo and cold replay were exercised, preserving the unintended mutations. Hence F05 is not a transaction/history failure. It is an admitted model → form → model round-trip failure.

### Why the green CI is insufficient
The M2-B browser no-op apparatus test intentionally verifies ordinary form values and absent optionals; the M3-C browser title edit verifies one ordinary title change, not imported noncanonical text or explicitly null optional fields. Prior tests assert exact change for their chosen fixtures; they do not prove all valid admitted model values. The previous R1 audit deliberately carried CR/LF notes and nullable values through portable transport, but did not submit those forms unchanged. Additional source-level risks (other text trim(), HTML input normalization, optional fields, numeric form limits) should be investigated and tested; not all are confirmed defects by this witness.

The functional M3 transfer identity remains true for tested values (I(E(P))=P modulo approved outer key remap and KVM map order). Operation through a previously accepted ordinary editor is not guaranteed: with no-op save S, S(I(E(P))) differs from P. This is inconsistent with preservation of project metadata/engineering properties and the already established exact no-op/isolated-edit discipline. Treat as one underlying class of defect, not three unrelated architecture changes.

## 5. Requirement and plan status

The previous M3 final R1 23-card trace remains the baseline. Re-evaluation of every relevant card:
- ST-BR-02, ST-DATA-01/04/06, ST-IF-01/02/03/04/05/08: PASS current transfer/native scope, with 8 MiB bound and outer key rules. F01/F02/F03/F04 scope closed.
- ST-DATA-03/15: PASS tested current reference/route gate; future transit/geometry M6. F05 explicitly present geometry metadata loss concerns GUI editing, not dangling reference admission.
- ST-DATA-05/08/09/10/11/12/14, ST-FR-19, ST-IF-06: prior research/native scopes retained; actual type dictionary, composed apparatus constructor, dependencies and physical behavior M4/M5/M6 open.
- ST-IF-07: direct A→B→C equivalence PASS. Operational preservation after ordinary editor submission FAIL (F05); no claim of full closure.
- ST-P002-01: no formal lifecycle change; previous author-approved technical scope remains. D07 numerical edge and D08 normative lifecycle tracked separately.
- M1 and M2 accepted scoped unchanged. M3-A/B/C R2 accepted in their investigated scopes. **M3 final audit HOLD**, M4 not started. No roadmap expansion or architecture redesign.

Proposed M3-C R3 (narrow GUI-preservation correction; don't change accepted F01/F03):
1. Actual Chromium red regression on exact R2, using portable import of the above fixture, unchanged Apply and unrelated-field edit. Compare exact expected whole root, head, store; no-op must make no native patch and append no record.
2. Investigate all original forms that reconstruct or normalize valid imported data, including project title, board/node, areas, links, cable/wire and calculation settings. Distinguish intentional user edit from unchanged control, present null from absent optional, and raw stored text from display representation. Use only a minimal transient form baseline if necessary; existing change()/checkModel/sameJSON and native transaction boundary stay authoritative. Preserve untouched raw fields, attributes and typed values. Do not prohibit valid imported data or normalize the whole model to evade the counterexample. No new persisted IDs/schema/history/RPC, legacy converters, alternative GUI or executor.
3. Add exact per-field edit and no-op references for affected forms (plain surrounding whitespace, CR/LF/NUL/unicode where admitted, explicit null/absence, zero, existing keys/optional metadata), cancel/host refusal, stale head, cold reopen, A→B→C re-export after no-op and one field edit. Ensure genuine edits work, not simply disable forms.
4. Full native Chromium regression/RepoGuard and reproducible candidate; repeat focused final audit. Author acceptance before M4. Keep #90 and #82 Draft unmerged and main unchanged.

Limitations: not exhaustive of every valid field, browser, concurrent state, future composed apparatus, physical attestations or 8 MiB live host preview at exact bound (fresh encoder/decoder test and existing GUI preflight confirmed). F05 reproduced through exact closures and actual native core with test form adapter, not fresh Chromium; do not claim new live browser execution. No product modifications in this audit.

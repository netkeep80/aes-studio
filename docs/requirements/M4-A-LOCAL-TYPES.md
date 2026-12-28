# M4-A R2 — native local type declarations (candidate)
29 December 2026. Author accepted M3-C R3 and M3 FINAL AUDIT R3 in
investigated scope. M3 is complete in that scope; no PR merge or publication.
This is the first implementation slice of M4, not full M4 completion or
author acceptance of a complete apparatus format.

Baseline PR #90 HEAD 386de89f2029297655bef33221e255a15157999e,
TREE 7633780aee353ad6ac07302f46220e97a929a1e2. Platform PR #82
ef89dd7ecb64f874cc1679248093d975df7ab3ad unchanged, publication still gated.
ANet Memory G161 authority 163d0d4f9244809bb430809e4997f0e5d2faf7b4.

## Native structural increment
In the complete current AES/5 project an optional nonempty `moduleTypes`
object contains local types by key. Each type has name (same native text
policy), width (existing DIN module count 0–48), ports, terminals and
optional nonempty parts/fixed/bindings/wires maps. These are the M3-A R2
passive structural grammar plus the two existing presentation fields.
No discriminator for a second model, no ID fields, no rank on unordered
collections. Old valid AES/5 project data is unchanged; an explicitly
empty optional dictionary is not admitted. No automatic migration.
The historical research-only slice, arbitrary fields, parameters and new
instance fields are still rejected. The complete apparatus format is not
yet fixed. Existing native node types are not converted or copied.

The shared project gate uses native key/address, port and terminal
validation and strict shape. Relative endpoints have precisely the
ownership rules of M3-A R2. Type DAG validation is iterative,
dependency-first, includes unused types and repeated child dependencies.
A physical cycle is permitted. No expanded topology, connectivity solver,
occurrence count or parameter evaluator is created. Compact very deep
DAGs are only declarations here; before instance admission or expansion,
calibrate and enforce a separate virtual resource policy (M4-B).
Native JSON/resource check and record/container restrictions remain.

## Original GUI
A local type list is available in the existing Tools dropdown.
Create/edit/delete through ordinary modal and existing change/commitProjects
boundary. Same port and terminal control readers as the original node
form; unchanged properties remain exact, including imported text.
Two child parts can refer to one definition. Relations use the documented
relative terminal addresses (no raw JSON). Dependency break and cycle
are refused before native transaction; an occupied type key is never
implicitly overwritten. Last deletion removes the optional map. Host
confirmation, cancellation, Undo/Redo, equality/no-op, portable file and
project isolation reuse the existing M2/M3 mechanisms. Existing CSS and sidebar are byte-identical to the accepted original; the R1 CSS/sidebar delta was detected by the immutable M1-B Chromium comparison and removed rather than weakening that test. No change to
library, settings, host, RPC, history, calculations, wiring or renderers.

## Tests and scope of evidence
- Local exact baseline build 2.2.70 SHA-256
  a6f3448595454d2ad68d5179bedafd61c626fe8f6a3d947fd57f5c475c7d0f48:
  new admitted fixture fails old gate (RED).
- Exact model witness: 25 negative admission AND portable import cases,
  independent 512 graph cycle oracle, 1500 dependency levels without
  expanded graph, explicit physical loop, escaped keys and repeated parts,
  cold proof, native cancellation/append/stale, whole root and immutable
  previous records. Local M1/M2/M3B/R5 witnesses and rebuild pass.
- Chromium witness: exact immutable M3 control vs candidate; real GUI,
  native previews and downloads; exact independent expected whole roots,
  no-op, invalid reference/cycle/dependency, compensations, portable
  import/export, project isolation. Local Chromium executable was missing;
  actual browser and RepoGuard results must be checked on the exact CI HEAD.
  No test claims made before results arrive.

## Remaining M4
M4-B: native instance representation referencing one local definition,
typed absolute addresses, calibrated virtual counts, parameter profile,
placement/access semantics and reuse of actual renderers. No copying
definitions into instances or second math implementation. M4-C: complete
constructor GUI previews, placement/wiring, both project scopes and
author acceptance of complete M4; library inclusion/import/export M5
per Issue #78 and approved sequence. Physical/mode/characteristic
integration remains subject to M4/M6 requirements and explicit review.
D06–D08 and broader P0 audits are not closed by this increment.

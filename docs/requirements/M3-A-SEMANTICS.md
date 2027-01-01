# M3-A R1 — semantics before portable serialization

2026-12-27. Research proposal, not a normative amendment, product schema,
release, or author acceptance. Based on GLOBAL AUDIT G152 and G154. The owner
accepted M2-C R2 FINAL in the investigated scope. Keep both PRs open and
unmerged; do not change the accepted platform release or publicationApproved.

## Exact inputs and evidence

- AES Studio [PR #90](https://github.com/netkeep80/aes-studio/pull/90):
  HEAD 4479c6d0f7fe375d931188231ec111c438589573,
  TREE 72e5271027847c4df6ada660f1e57bd77cb7a277;
  CI runs 52004576984, 52004576952, 52004576960 successful.
- HTML_DBMS [PR #82](https://github.com/netkeep80/html_dbms/pull/82):
  HEAD ef89dd7ecb64f874cc1679248093d975df7ab3ad,
  TREE 7a9b138ccc21e3e5fb75230af93e7d4af3d4e2ab;
  runs 52000357781 and 52000357809, five successful jobs.
  The candidate shell SHA-256 is
  acea571efb5c3dcae5e129abc3a6a36814adde4ea38bd6a9c8c0ff108c9c38fb;
  native core SHA-256
  6fe59e516ac583172b86844ca29bcaa37f4d0be2448325b38c4d07882a02606a.
  Exact local build of empty and demo HTML matched remote blobs byte for byte.
  Native history test and independent 60-operation oracle passed. Native
  browser steps were verified in CI, not repeated locally. No new RPC.
  Technical admission recommended in this scope, formal platform approval
  and release/pin/publication are separate owner decisions.
- The accepted native model is designer/model.js, engineering.js, AES/5.
  Existing code is strict: the proposed composite data is NOT admitted by
  checkModel. Preserve the native validator. No silent relaxation, no new
  format/version selected here.

Reproducible, with Node 24, from the AES checkout of this research branch
and a checkout of the exact HTML_DBMS candidate:

    for t in composition closure portable-project port hybrid hybrid-b s2-final m3a-semantics; do
      node research/multiproject/"$t"-witness.cjs /absolute/path/to/html_dbms
    done

Seven existing research witnesses: 22 + 24 + 8 + 25 + 7 + 6 + 24 = 116
named assertions PASS. New finite witness 9/9 PASS (including 2,954
distinct encoded addresses and exact native-state comparison, not a
whole edited project's observed state copied into the expectation).
Verified exact Git blobs for source dependencies before running.
Historical witnesses prove selected behavior, not admission of their
old array-based data, synthetic contact projections, or clone/strip paths.
No historical runtime is transferred, and no new solver is added.
This research-only branch has no dedicated CI run; the CI evidence above
belongs to the exact input commits.

## 1. Identity and hierarchy

ST-DATA-01/05/06/10/11: project key belongs to the collection, not the
project body; type definitions are local to the project. Let a finite
set of named definitions T contain a KVM of local parts, each referring
to a definition. All references must resolve, including unused definitions,
and all type dependencies must form a DAG. Reject cycles even if unreachable.
The finite occurrence set is the recursive unfolding from each root
apparatus. Different positions remain different occurrences even when
their types and values match. Cardinality of a definition's expansion is
n(T)=1+sum_(part in T) n(type(part)). Termination follows by induction in
dependency-first topological order; expansion can be exponential in DAG
size, so define and test explicit resource bounds before admission.

Use existing address/addressParts escaping for typed occurrence paths:

    /nodes/P/parts/M/parts/K
    /nodes/P/parts/M/parts/K/terminals/t
    /nodes/P/parts/M/wires/W

A logical occurrence path is NOT necessarily a JSON Pointer into the
materialized project: nested parts may come from project-local type definitions.
Relative definition-level references, e.g. /parts/K/terminals/t, resolve
in that definition's own scope. Only declared typed references may be
rewritten during definition transfer. Keys like a/b and nested a then b
are distinct; ~ escaping reversible; __proto__ is an own key, not an
inherited value. Existing root key restrictions are not changed. The
codec is not a semantic validator; allowed key ranges and grammar need
normative confirmation, including whether empty tokens are allowed.
No global synthetic IDs for parts or contacts; no duplicate own id and
no persisted expanded graph. Rank only where order has semantic meaning.

## 2. Functional ports, physical terminals and conductivity

ST-DATA-08/09/12: port is a functional role, not a physical terminal.
AES/5 stores terminal -> {port:true} incidence; derive inverse membership
without a second stored incidence. A port mapped to two mandatory
terminals requires both; an empty set is unknown, not connected.
Aliases sharing an actual terminal have a zero-length path. Alternatives
are not silently converted to a mandatory set.

Define the physical relation on full terminal occurrence addresses.
Include declared fixed conducting relations, explicit boundary bindings,
internal wires in their owning occurrence, and external project wires.
Containment, type equality, name equality and intent do not add edges.
Every edge endpoint must resolve and satisfy domain and ownership rules.
For fixed-role pairs use named endpoints, not positional arrays. Internal
wire identity is owning occurrence + local key. Unordered sets use KVM.
Keep intent relations separate. Existing graph witnesses establish this
distinction; the finite new witness tests the address and native terminal
primitives, not a new graph traversal or proof of arbitrary physical
behavior. No assertion of engineering safety is justified by connectivity
or by preselection from load intent alone.

## 3. Parameters and modes

ST-DATA-14: fixed type declaration defines quantity, unit, default,
provenance and admissible value domain; each occurrence may override only
its declared quantity, not redefine unit or physical dimension. The same
type in two positions need not have the same instance value or contact state.
For example a leaf default 80 degC, with override 85 at P/M/K, does not
change Q/M/K or the shared definition. No implicit parameter inheritance
by name or parent, no ambient global setting in a portable project.
Absent override means declared default; explicit unknown, where the domain
permits it, must not be conflated with absence or zero. Unknown-vs-default,
cross-level explicit parameter binding and observable scenario state
need a candidate representation, counterexamples and owner review.
Preserve existing named independent modes, explicit scope and units.
No implicit temporal solver or new expression interpreter.

## 4. Consequences for M3-B, not implementation

ST-IF-03/04/05/06, ST-FR-19: portable project must carry its transitive
definition closure and necessary project data, with no mutable shared
catalogue/global-settings dependency. Project external key collision is
distinct from definition key collision. Compare definitions after
dependency remapping: Parent with equal syntax but references to
semantically different Leaf definitions is not equal. Do not rewrite
free text or mutate existing definitions. Validate entire payload and
dependency closure before transaction (strict duplicate-key parsing).
No overwrite implicitly. One native transaction, exact expected state,
unchanged settings, library and other projects; cancel or failure changes
nothing, preserve prior physical revisions. Reopening retains exact data.
Test duplicate/escaped keys, missing definitions, cycles, nested key
ambiguity, conflicting dependencies, unexpected fields, wrong version,
invalid quantities and cancellation/stale state. The new witness tests
only storing a finite sample as opaque JSON through native core; it is
NOT an application importer or evidence of its GUI.

## 5. R1 scope and R2 completion criteria

R1 establishes the necessary direction, finite examples, and candidate
invariants before schema design. No production code, existing requirements,
version, or publication gate changed. Proposed R2: specify the exact
minimal candidate KVM grammar and validation domains, prove/verify
relative resolution, dependency closure and conflict examples,
parameter scope including missing/unknown/override; establish resource
bounds and reject all referenced counterexamples using native primitives
and existing algorithms, no parallel runtime. Review differences against
AES/5 and ST-DATA before choosing the serialization contract. M3-B
import/export and M4 constructor are not started; D06–D08 and engineering
attestation remain tracked. Author acceptance required before progressing
past a presented final research baseline.


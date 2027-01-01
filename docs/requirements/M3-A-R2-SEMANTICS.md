# M3-A R2 FINAL — candidate semantics for finite composite apparatus

27 December 2026. **Scoped research PASS, presented for author acceptance.**
M2-C R2 author acceptance is unchanged. This is a research contract for
M3-A, not a normative amendment, a second production schema, M3-B
import/export implementation, M4 constructor, or a new mathematical runtime.

Inputs:
- M2-C R2 accepted HEAD 4479c6d0f7fe375d931188231ec111c438589573,
  TREE 72e5271027847c4df6ada660f1e57bd77cb7a277 (PR #90).
- M3-A R1 HEAD 34572bcd17878f6e2388b7fb70c28656856656e2,
  TREE 4be56ca16ae022a4ff81a0150913544375c3a344.
- Exact HTML_DBMS candidate PR #82 HEAD ef89dd7ecb64f874cc1679248093d975df7ab3ad,
  TREE 7a9b138ccc21e3e5fb75230af93e7d4af3d4e2ab; core SHA-256
  6fe59e516ac583172b86844ca29bcaa37f4d0be2448325b38c4d07882a02606a.
- ANet Memory G155 authority 0403b94f52e87d7e20ba04a7215074d243cb183d;
  restored exact SHA-256 7950bdee8a610004d558a779133b57c7df33c1fc02669db8d511a3e84231c0b4.
- Exact normative texts re-read: ST-DATA-01/05/06/08/09/10/11/12/14,
  ST-FR-19, ST-IF-03/04/05/06; Issues #2, #7 and #74. R2 does not
  declare any new requirement accepted. RepoGuard evidence links only.

## 1. Minimal structural kernel

Use JSON objects as KVM. No duplicate identity, no synthetic occurrence
or terminal ID, no persisted expansion, no duplicate reverse incidence.
Rank is absent from the unordered collections in this kernel. Current
AES/5 meaningful ranks in the original GUI are untouched.

The following *abstract slice* is the R2 finite witness grammar; it is
not itself a complete project and deliberately lacks a format discriminator.
The existing AES/5 checkModel rejects it. A future complete apparatus type
will contain more domain data (manufacturer/characteristics, geometry,
cable constraints, modes and other already researched fields); the grammar
is not an assertion that those can be removed or ignored.

| Scope | Required fields | Optional fields (if present, nonempty maps) |
|---|---|---|
| Slice | moduleTypes, nodes | overrides |
| Definition value | ports, terminals | parts, fixed, bindings, wires, parameters |
| Part value | type (local definition key) | parameters (child assignment map) |
| Root instance in the slice | type | none |
| Functional port metadata | label, medium, dir | none (native validation) |
| Terminal value | ports (port -> true), entry | none (native validation) |
| Fixed relation value | a, b (relative terminal addresses) | none |
| Internal wire value | a, b (relative terminal addresses) | none |
| Boundary binding map | own terminal key -> { child terminal address: true } | none |
| Declared scalar parameter value | quantity, unit, min, max, default, nullable, source | none |
| Child assignment | number or null, OR {from: relative parent parameter address} | none |
| Override key/value | absolute occurrence address -> {declared parameter key: number or null} | none |

Every collection above is KVM, including fan-out boundary binding sets.
The required empty ports/terminals maps are permitted. Optional absent
collections have empty meaning and an explicitly empty optional map is
rejected by this candidate to avoid redundant representations. Root
node keys use the existing AES/5 ASCII policy; local type, part,
relation, terminal and parameter keys are nonblank, max 80 UTF-16 code
units, no C0/DEL; the native JSON gate rejects isolated surrogates.
Keys are exact, never normalized, case-folded or trimmed in lookup.
Native port key/label/medium/direction/terminal entry policies are reused;
these are proposed local key rules, not a change to any existing rule.
Keys a/b, a~b, __proto__, constructor and numeric strings are allowed
where local key rules permit them. A missing own key is never inherited.

Example (fragment, no complete type/project format):
    "parts": {
      "K": { "type": "Leaf" },
      "R": { "type": "Leaf" }
    },
    "bindings": {
      "a": { "/parts/K/terminals/a": true, "/parts/R/terminals/a": true }
    },
    "wires": {
      "W": { "a": "/parts/K/terminals/b", "b": "/parts/R/terminals/b" }
    }

Type, root instance, local part and local wire have different scopes.
An instance's type definition is shared by reference; a second instance
does not copy the type. The only persisted identity of a wire W inside
a part M of P is that local wire key in the definition plus its owning
occurrence path when observed. No arbitrary global ID for it.

## 2. Typed address grammar and ownership

Let k be a legal key (encoded with the current AES/5 address codec).
Notation is a grammar, not serialized arrays:

    root-occurrence := /nodes/k
    occurrence := root-occurrence (/parts/k)*
    terminal := occurrence /terminals/k
    port := occurrence /ports/k
    internal-wire := occurrence /wires/k
    relative-terminal := (/parts/k)* /terminals/k
    parent-parameter := /parameters/k

The last two only mean something with a specified declaration scope.
The root-occurrence and relative paths are resolved by traversing the
parts KVM via type references, not by walking a materialized JSON tree.
An actual JSON Patch pointer addresses stored data; an occurrence address
is not itself a pointer into an expanded document. Reuse address,
addressParts, own-key lookup and native checkTerminals/validatePorts
rather than inventing a codec. Semantic grammar rejects wrong namespaces,
empty tokens, missing intermediate keys and malformed escape sequences.
Relocating the external project key does not change any internal address.

In the finite passive kernel, check owned endpoints as follows:
- fixed: two distinct own terminals;
- boundary binding: one own terminal (key) and a nonempty set of
  immediate-child terminal addresses, not functional ports;
- wire: two distinct own or immediate-child terminal addresses.
  An owned physical wire may terminate at the container's own physical
  terminal; this need not be represented as a non-wire binding. Parallel
  wires retain distinct real local keys. A relation's a/b are roles for
  endpoints, not evidence of unidirectional physical conductivity.
- No local relation may escape its occurrence or bypass a child boundary.
  Crossing levels composes explicit boundary relations, not implicit
  ancestor/descendant conductivity. For external project connections,
  resolve the typed absolute endpoint; access/attachment permission
  still requires the declared mounting/geometry rules in M4/M6. Address
  resolution alone is NOT permission to route a wire to a buried terminal.

A reusable declaration never points to another project's instance. The
root node's existing functional ports and physical wires in AES/5 are
not changed by this research. Imported module definitions use relative
references resolved in their own type scope; no global addressing inside
a reusable definition.

## 3. Mathematical invariant and resource accounting

Let G_T=(T,E) have an edge (A,B) for every part of type A referring to B.
Topological validation includes unused definitions and missing dependencies.
Acyclicity is required for composition, NOT for the physical relation.
An electrical cycle (three explicit fixed relations forming a closed
loop) is a valid structural example, not a type cycle.

For every type t, let w(t) be the vector of counts of its own occurrence,
terminals, port incidences, explicit relations and parameter declarations.
For a part p of t with referenced type u(p):

    C(t) = w(t) + sum over p in parts(t) of C(u(p)).
    D(t) = 0 for no parts; otherwise max over p of (1 + D(u(p))).

Total project count is the sum of C(type(root)) over distinct root
instances; depth is the maximum root depth. Each root occurrence counts
once. Proof: in a finite DAG use dependency-first induction. For leaves
there is one occurrence and exactly its declared local objects. Each
child adds a disjoint copy of the relative occurrence domain, because
its distinct key prefixes its address; sum accounts for repeated types
without collapsing their instances. Explicit relations appear once per
owner occurrence. Topological ordering succeeds iff no directed cycle
exists (including unused). Therefore counts can be computed without
materializing a second graph or inventing occurrence IDs.

A compact type graph can expand exponentially (e.g. binary repeated parts
in d levels produce 2^(d+1)-1 occurrences). R2 uses native assertJson for
stored payload size, depth, number and scalar domain; virtual cardinalities
are checked separately by saturating each count at its budget + 1 and
refusing an excess before expansion. Depth is checked independently.
No full physical graph is built. Work depends on explicit input and
dependency edges, not expanded topology; the finite test's sorted keys
add ordering cost. Witness budgets (3000 occurrences, 65536 terminals,
incidences, relations and parameters each, depth 16) are **test budgets**,
not author-approved product maxima or a timing/memory benchmark. They
are parameterized, including exact boundary and one-excess rejection.
Calibrate the actual runtime resource policy at M4/M6 and apply the
existing native state/record/container budgets without relaxation.
No assumption that a permitted JSON size implies safe virtual expansion.

Electrical intent is separate (ST-DATA-09). The physical relation adds
only explicit fixed/boundary/wire edges; two terminals related to the
same functional port are not thereby conducting. For mandatory terminal
sets both must be physically connected; empty means unknown; two roles
on the same physical terminal allow a zero-edge path. The historical
research proves selected connectivity behavior; R2 itself does not
implement or run another physical connectivity solver.

## 4. Scalar parameter scope (candidate, no expression interpreter)

A declaration fixes quantity and unit, finite inclusive numeric range,
default including explicit null where nullable, nullability, and provenance
source. Source is a description, not attested engineering provenance.
Native N0 numeric domain applies. The witness checks exact quantity and
unit equality on a binding; it does not certify physical unit names or
real equipment ratings. No unit conversion is implied.

Precedence for an instance parameter:
1. explicit override of that exact occurrence+declared name (including
   null and numeric zero);
2. if an immediate parent part has an assignment, its literal or an
   explicitly referenced parameter of that immediate parent;
3. otherwise its own type default.

A name appearing in the parent has no effect unless explicitly bound.
Literal null and override null are allowed only for a nullable target;
absence is not null or zero. Parameter name cannot be undeclared; unit,
quantity, provenance, range or type definition cannot be overridden by
an instance. An explicit assignment from a parent uses the parent's
effective value. A binding must have identical quantity and unit;
the parent's numeric domain must be included in the child's, and a
nullable source requires a nullable target. This conservative rule
avoids a hidden invalid assignment for some otherwise admitted parent
value. All aliases point upward one level while resolving, so termination
follows by decreasing occurrence depth. No arbitrary reference to an
other instance, no expression evaluation, no implicit propagation.
A child override supersedes the part assignment only at that occurrence.
For e.g. P/M/K, parent override 85 may propagate down via two explicit
aliases; explicit null at P/M/K masks it; independent Q/M/K remains 80;
a sibling literal 75 remains 75. A type repeat with no explicit binding
uses its own default even if the parent has a same-name parameter.

This is a recommended scalar substitution profile, not a new physics
engine. Contact status, discrete modes, scenario observations, conditions,
physical dimensions and engineered characteristics remain in their accepted
research semantics (ST-DATA-14). Integration of those fields and the
existing mathematical algorithms belongs to M4/M6 and must not clone
historical projection/strip runtimes.

## 5. Portable document and dependency collision consequence

Distinguish:
- Whole-project export (M3-B): ST-DATA-06 requires the envelope {"projects":{"P":{...}}} with exactly one
  project key (the original key P) and the full versioned engineering
  document, with its local definitions. Do not silently drop
  existing unused local definitions (the requirement does not require
  copying an unused external catalogue definition). Do not carry entry,
  unrelated projects/settings/library/history. New external project key
  on collision, **unchanged internal document**, no re-identification of
  internal entities. Verify semantic equality using native strict JSON
  and native Patch test. Do not change the accepted AES/5 format in order
  to ship import/export of its currently supported projects. Any future
  incompatible apparatus schema choice is separate author review.
- Inclusion of a selected library template (future M5): compute all
  necessary local definition dependencies; compare definitions after
  dependency substitution in topological order (ST-DATA-05, ST-FR-19).
  For Leaf differing in value/provenance, equal literal Parent referring
  to Leaf is NOT a valid reuse. Resolve collision without modifying
  existing values; only typed part.type references change. Relative
  occurrence addresses, parameter aliases, names and provenance text
  are unchanged. Compare native JSON semantics, not property enumeration
  or whole observed state. In R2 the counterexample is an explicit small
  mapping (Leaf~1, Twin~1, Pack~1), NOT a new generic import planner or
  automatic naming policy; historical closure witness covers additional
  dependencies and conflicts. The native root key policy and separate
  local type key domain remain distinct.

Whole-project import must first validate the entire admitted file, including
the supported format and references. Then perform one native atomic
transaction and never overwrite an occupied key implicitly. Exact expected
root comparison includes peers/settings/library and previous records, not
just the selected project. R2 stores the *illustrative slice* as opaque
JSON in isolated native test transactions to witness cancellation, append,
cold reopen, stale refusal and immutable prior records. Studio itself
still rejects the slice; no importer is shipped or claimed tested here.

## 6. Trace and independent counterexamples

| Normative source | R2 research coverage (not product implementation) |
|---|---|
| ST-DATA-01/10/11 | strict KVM fields, own keys and namespaces, 512 directed type graphs with independent finite transitive-closure cycle oracle; distinct occurrences, no duplicate id, rank, arrays; exact count/depth and resource counterexamples |
| ST-DATA-08/09/12 | native port/terminal incidence, explicit boundary/wire ownership, fan-out, cycles allowed in physical relations, no fabricated relation from containment; historical composition/port witnesses |
| ST-DATA-14 | explicit parent alias, literal, override, default/null/0, range/unit/quantity/scope and unknown counterexamples; past hybrid witnesses, no new math or time executor |
| ST-DATA-05/06, ST-FR-19 | dependency closure including unused validation, finite transitive remap counterexample, native equality, full portable project key remains external |
| ST-IF-03/04/05/06 | native opaque state comparison, strict parser, cancel/stale/refusal and cold reopen; M3-B product import/export tests still required |

Run Node 24 from the exact research tree with the exact platform checkout:

    for t in composition closure portable-project port hybrid hybrid-b s2-final m3a-semantics m3a-r2; do
      node research/multiproject/"$t"-witness.cjs /absolute/path/to/html_dbms
    done

Results 116/116 historical named checks, 9/9 R1 groups (2954 codec cases),
52/52 R2 groups (512 type graphs, 25 accepted acyclic, 487 rejected cyclic).
26 exact dependency blobs independently compared with GitHub source before
running. R2 console-log SHA-256
c797a69caba7f98f3ba9510be074768abae6736801ccce6d625fd9a7388e215b.
Finite corpus/counterexamples are reproducible; neither exhaustive for
arbitrary size nor new browser/adequacy/physical-engineering attestation.
No dedicated CI on the research branch; the previously accepted PR #90
and platform #82 CI evidence remains attached to their unchanged heads.
Research-only witness is not imported/exported by production and has no
module exports. RepoGuard version, rules, workflow and normative/lifecycle
text unchanged. Added documentary artifact relations only.

## 7. Decision and next gate

M3-A R2 scoped completion recommendation: use the finite semantic kernel,
explicit typed addresses, separate local definition and occurrence scope,
native data gate and explicit parameter assignments as the foundation.
Accept in investigated scope only. The exact complete composite apparatus
format/version, physical mounting access policy, calibrated resource
limits, physical property/mode/profile fields and exact actual engineering
proofs are deliberately not accepted here. No implicit legacy support,
runtime conversion, duplicated journal/RPC, new mathematical executor.
M3-B should implement and test whole-project portable JSON on the existing
admitted model using the existing native host, with these semantic
invariants for future M4/M5 extensions. No merging, publication, version
bump or accepted platform pin change without separate author decision.
D06-D08 remain tracked. Both PRs #90 and HTML_DBMS #82 remain Draft/open.

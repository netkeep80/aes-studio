# R3 — candidate scope and evidence index (non-normative)
No second normative SRS. Canonical candidates: requirements/*.rg.yaml; all lifecycle flags false pending explicit owner review. Sources: [owner decision #2](https://github.com/netkeep80/aes-studio/issues/2#issuecomment-7418774498), [F3-B acceptance and boundaries #7](https://github.com/netkeep80/aes-studio/issues/7#issuecomment-7421712763), [R3 protocol #3](https://github.com/netkeep80/aes-studio/issues/3#issuecomment-7417612766). These are research witnesses, not production implementation or migration acceptance. Requirements currently cover the limited demonstrated mathematical profile, not all of SRS.
## Index / evidence
- ST-BR-01: Единая модель проекта
- ST-DATA-01: Идентичность и ссылочная целостность
- ST-RULE-01: Уникальность жилы
- ST-FR-03: Композиция модулей
- ST-FR-04: Проверка электрического намерения
- ST-FR-06: Минимальное управление
- ST-FR-05: Физическая ведомость
- ST-FR-08: Физическое размещение
- ST-FR-09: Независимость представлений
- ST-FR-01: Атомарная правка
- ST-IF-01: Импорт целевого формата
- ST-CON-02: Граница платформы
- ST-PROJ-01: Воспроизводимая исследовательская приёмка
## Open release obligations (not accepted)
- ST-UR-01: user-facing path and reverse tracing (internal path demonstrated, complete UI/provenance not yet). ST-UR-02: visual constructor and catalog identity/version UX.
- ST-QA-01: autonomous HTML browser save/open, file://, no network, RPC admission, user recovery, conflicts; measured resource/profile and accessibility/browser matrix.
- ST-CON-01: actual distribution and independence from AES, synthetic demos, no installation data. ST-PROJ-01 production build/asset provenance and branch protection pending.
- ST-MIG-01: separate M0–M8 historical transfer, rights/provenance and old byte preservation, no legacy in target.
- Domain: numerical electrical calculation profiles, component data sources, input completeness, no safety certification; electrical coil excitation and physical timing; model completeness and reachability of explicit worlds; full BOM and geometry beyond scoped DIN.
- Two full independent project workflows, F1-A original 29 executable unavailable, complete SRS review and fresh-chat ANet still pending.
- Experimental resource limits are not release quotas. No automated assertion that physical models are correct. No constraints/projections added without a concrete need.
## Evidence policy
Research base F3-B 86d416e5511e18f624fb8b7c2653e465d0dabf72, CI 47406950230. Native RepoGuard pin exact. Initial bootstrap cannot use a pre-existing accepted gate on main (only LICENSE); validate candidate self-snapshot and exercise frozen BASE-owned witness locally in isolated Git objects. Later real PR gate must use accepted BASE, read candidate Git objects only, no candidate scripts in trusted gate. Ordinary CI remains separate. No required check claimed. No merge in R3.

## R4 audit / corrective candidate (non-normative)
- Audited R3 exact 8362ca579f315a79cda8028616c328a6f82a50c2; separate audit commit b8b8997e9f59db67697ad28d2503ff8ace8497c6, CI 47409662083. A03/A04 confirm silent hold with null input and divergent complete outcomes; A05 confirms unhandled TypeError for null state. A01/A02/A06/A07–A11 are controls, not additional defects.
- R4 correction chooses a deterministic complete-snapshot step only. Partial descriptions remain valid, topology may return UNKNOWN, step must diagnose incomplete input/state without choosing values. No new fields, language, solver, or platform API. All 13 cards remain candidates; ST-FR-06 wording refined. Its previous intermediate-state obligation concerns scenario-specific trace checks, not a generic reachability engine. See Issue #3 for review.
- Research adapters retain historical replay code and execute embedded test bodies on import; not production modules or an approved runtime footprint. Standalone F2-A parser/old dense validation are retained only as historical witnesses; use native platform parser at admission where available. Root physical/views are required in integrated fixture although prior structural adapter treats them as optional; explicit integrated diagnostics observed, production shape to be frozen later.
- Do not interpret 35/35 R3 or any later J1 as author approval or full SRS. Final product scope and two full workflow examples remain before product acceptance. Migration and main gate remain unstarted.

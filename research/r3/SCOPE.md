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

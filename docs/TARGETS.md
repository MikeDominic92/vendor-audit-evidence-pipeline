# Focus Profiles

The `?profile=` query parameter changes which workspace section opens first (the Role Focus control in the header sets the same value). It does not change data, scoring or copy, and no organization names or logos are displayed.

| Profile | Query values | Opens on | Emphasis |
|---|---|---|---|
| Third-Party Risk | `third-party-risk`, `tprm`, `principal`, `mozilla` | 02 Evidence Triage | Verbatim evidence, the risk ledger and the three triage buckets |
| GRC Engineering | `grc-engineering`, `grc` | 03 NIST OSCAL Map | Control mappings, the SOC 2 to ISO/IEC 42001 crosswalk, OSCAL 1.2.1 export |
| SOAR Automation | `soar-automation`, `soar`, `tines` | 05 Tines Story Export | The flat six-stage story and its import-ready JSON |

Changing the Focus profile selector rewrites `?profile=` with `history.replaceState`, so the URL can be shared. **Reset Demo** clears it.

## Competencies this repository demonstrates

| Domain | Evidence in this repo |
|---|---|
| Third-party vendor risk | 30-packet triage with verbatim citations, data-class thresholds, critical-control floors, SME routing |
| Evidence-grounded GRC automation | Shared gate rules, deterministic scoring, OSCAL 1.2.1 assessment results with v5 UUIDs |
| Prompt-injection resistance | Line quarantine, skeleton-view detection, 13/13 planted probes blocked, live adversarial tester |
| SOAR story design | Flat Tines export with placeholders, bucket triggers and an OSCAL archive stage |

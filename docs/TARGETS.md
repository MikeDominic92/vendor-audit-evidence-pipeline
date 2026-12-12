# Focus Profiles

Each Role Focus profile selects an opening tab. All three profiles have access to the same six tabs, vendor packets and scoring rules.

| Profile | Query values | Opens on | Emphasis |
|---|---|---|---|
| Third-Party Risk | `third-party-risk`, `tprm`, `principal`, `mozilla` | 02 Evidence Workbench | Verbatim evidence, the risk ledger and the three triage buckets |
| GRC Engineering | `grc-engineering`, `grc` | 03 NIST OSCAL Map | 35 clean-room public and pointer frameworks, NIST IR 8477 set relationships and OSCAL 1.2.1 export |
| SOAR Automation | `soar-automation`, `soar`, `tines` | 05 Tines Story Export | The flat six-stage story and its import-ready JSON |

The Role Focus control updates `?profile=` with `history.replaceState`. A recognized profile takes precedence over `?tab=` when opening a link. **Reset Demo** clears these parameters.

## Direct links

| Tab | Query | Review task |
|---|---|---|
| 01 Vendor Portfolio | `?tab=intake` | Compare vendors by risk band. |
| 02 Evidence Workbench | `?tab=triage` | Open Ask Ilma from VA-01 and follow the cited policy back to the review. |
| 03 NIST OSCAL Map | `?tab=oscal` | Search for DORA or compare CMMC Level 2 with SP 800-171 Rev 3 to see the edition warning. |
| 04 Prompt-Injection Lab | `?tab=eval` | Inspect rejected claims and run a probe. |
| 05 Tines Story Export | `?tab=tines` | Inspect the routing actions and download the workflow. |
| 06 Ask Ilma | `?tab=knowledge` | Search the 14 seeded Verified Knowledge Cards and inspect KC-13 and KC-14 in the Conflict Linter. |

Append `&mode=day` or `&mode=night` to any of these links to select the opening theme. For example, `?tab=knowledge&mode=night` opens Ask Ilma in Night mode. Enter `breach SLA GDPR`, inspect KC-04 and select VA-14 under **Vendor context** to return to the evidence row.

## Competencies this repository demonstrates

| Domain | Evidence in this repo |
|---|---|
| Third-party vendor risk | 30-packet triage with verbatim citations, data-class thresholds, critical-control floors, SME routing |
| Evidence-grounded GRC automation | Shared gate rules, deterministic scoring, OSCAL 1.2.1 assessment results with v5 UUIDs |
| Prompt-injection resistance | Line quarantine, skeleton-view detection, 13/13 planted probes blocked, live adversarial tester |
| SOAR story design | Flat Tines export with placeholders, bucket triggers and an OSCAL archive stage |

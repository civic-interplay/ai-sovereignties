# Compute log

A reflexive record: an atlas of compute sovereignty accounting for the compute it
consumes to build itself. One entry per working session — model, work done, and
any token/energy figures available (exact figures usually need backfilling from
the Anthropic usage dashboard; they aren't visible in-session).

---

## 2026-07-26 — Claude Opus 4.8 (1M context), via Claude Code

**Work:**
- Pipeline: hardened GDELT retrieval (retry/backoff after a lost scheduled run);
  wired planning-portals as a multi-feed source (`PORTAL_FEED_URLS`); researched
  NSW ePlanning + VIC feed availability (NSW API is key-gated; no public VIC feed).
- Map: built ownership depth — Country + Capital lenses + ownership-chain popup;
  fixed the Type-lens `undefined` colour bug; added a Switzerland bucket; fixed the
  local-dev Notion token shadowing.
- Data: researched and wrote ownership for GreenSquare, KNBDC/AirTrunk (Blackstone
  shell structure), ANSTO, Larvotto etc.; created `Parent`/`Ultimate Owner`/`Owner
  Type` columns and backfilled 21 rows.
- Docs: consolidated `ROADMAP.md` (five visualisations, glossary, timeline);
  documented + enriched the Hume governance entry.
- Built: ownership-lifecycle infographic (AirTrunk prototype) and supply-chain map.
- Super-fund exposure: built the "Super $" lens (3 channels — operator/land/
  via-manager), added the Sovereign/super exposure % + Super exposure channel
  fields, ran a research sweep (AustralianSuper, Aware, ART, IFM, Rest) into a
  documented seed list, added the Lane Cove West cluster + Supernode + Vantage,
  and coded the CDC sovereign case. Map grew 36 → 47 sites.

**Compute figures (via Claude Code `/cost`):** **US$76.31** · API time 2h 26m · wall ~1 day.
Opus 4.8: 230.5k input / 597.9k output tokens, 88.9M cache read, 1.6M cache write, 18 web
searches (Haiku negligible, $0.009). Code: +1,088 / −182 lines.
Cost drivers (Claude Code's own read-out): 94% of usage at >150k context, 71% from a single
8h+ continuous session — the spend came from *length and context*, not waste. Lesson for next
time: `/compact` or `/clear` between phases (map / research / Notion / deploy / docs) would cut it.
Energy: Anthropic doesn't publish per-session energy; a token→kWh figure would be a crude guess,
so it's left unstated rather than faked — fittingly, the honesty rule the Energy lens itself follows.

---

## 2026-08-18 — Claude Opus 5 (1M context), via Claude Code

**Work:** research-strategy session — no map or pipeline code touched.
- Read the handoff brief against the repo and argued with its premise: both the
  influence and output tracks are already running; what is missing is closure.
- Wrote `docs/VERIFICATION-RECORD.md` — the aggregate of every adversarially
  verified claim (28 claims, 20 CONFIRMED / 2 PLAUSIBLE / 6 REFUTED, 21%),
  compiled from the two per-run records, with each refutation sorted against the
  claim-type taxonomy it failed under.
- Wrote `docs/PRE-REGISTRATION.md` — frozen protocol for the QLD/NT/WA/SA/TAS
  sweep, to be deposited before any record in scope is opened. Commits
  cross-family (non-Claude) verification for load-bearing claims, addressing the
  correlated-error limit of same-family skeptics.
- Wrote `docs/OUTPUTS-TODO.md` — six outputs, ordered, with the Senate inquiry's
  unrecorded closing date flagged as the first blocker.
- Built `docs/gen-citations.py` → `docs/citations.ris`: 262 unique sources
  harvested from `zenodo/*.csv` and the research documents, each carrying its
  FACT-CHECKING-GUIDE §2 source rung as a keyword. 236 of 262 titles are derived
  from tracker rows or URL slugs and are flagged as such in-record. Rewritten
  19 Aug after the first file failed to import: RIS has no comment syntax, so
  the provenance header at the top broke the first record; also switched to CRLF
  and stopped emitting empty tags. The generator now self-checks conformance and
  exits non-zero on failure.
- Audited the Zenodo deposit against its own README: every published statistic
  reconciles (89/37/94/1/11/33 and the jurisdiction table). Found one blocking
  defect — 16 `[REJECTED]` pipeline-triage rows shipping unexplained — plus the
  "37 other infrastructure rows" description, blank `confidence` on 40 of 89
  data-centre rows, and `zenodo/` being gitignored.

**Compute figures:** not captured in-session — `/cost` was not run before the
session ended. To backfill from the Anthropic usage dashboard for 2026-08-18, or
from this session's transcript into `docs/compute-log.jsonl` per `COMPUTE.md`.
Recorded as unmeasured rather than estimated, on the same rule the Energy lens
applies to operators: a blank means unassessed, not zero.

## 2026-08-18 (evening) — recovery, vocabulary migration, deposit v0.2.0

Session resumed after a crash killed an eight-agent research run mid-flight.

- **Recovered the enforcement research** from agent transcripts on disk: three
  agents had written complete reports before the crash, five had done the
  reading but not the synthesis. Recovered to
  `docs/enforcement-research-recovered-2026-08-18.md`.
- **Relaunched the jurisdiction strands.** 21 agents ran (3 launched, 18
  self-delegated), 611 tool calls, all terminated on a monthly spend limit
  before writing reports. After the limit reset, three completed: Victorian
  parliamentary record, Tasmania, and WA/SA water utilities. 61 cached primary
  sources preserved to `docs/evidence-cache/vic-parliament-2026-08-18/`.
- **Read one instrument directly** rather than delegating: planning permit
  PA2504032 (Oroya Drive, Truganina). Born-digital, published as 300dpi page
  scans, so unreadable to any text search.
- **Vocabulary migration**: governance flags 11 → 3; First Nations flag retired;
  Planning pathway made state-neutral. See `CHANGELOG.md`.
- **Deployed** to both domains, then **published Zenodo v0.2.0**
  (`10.5281/zenodo.21994643`) — nine files, dataset type, method and
  verification records travelling with the data for the first time.

**Two operational lessons, recorded because both cost real time:**

1. *Deploy code before migrating the data it depends on.* The live site derived
   "State fast-tracked" from two governance flags. Retiring those flags before
   deploying the pathway-based replacement dropped the figure to zero on the
   live sheets and emptied the map overlay — silently, for about an hour, with
   no error anywhere. The failure had been predicted in the same session and the
   ordering was not followed.
2. *Definitions live in more than one file.* Correcting the "State fast-tracked"
   wording in the glossary left the map's own copy untouched and stale. Grep for
   duplicates before assuming a definition has one home.

**Compute figures:** not captured in-session — `/cost` was not run. Backfill from
the Anthropic usage dashboard for 2026-08-18 into `docs/compute-log.jsonl` per
`COMPUTE.md`. Recorded as unmeasured rather than estimated.

## 2026-09-19 — discovery diagnosis, and the reading pages moved to a light field

Session opened on a repo-status question and turned into three pieces of work.

- **Synced this machine.** It had been sitting on `494e3ba` (27 Aug) since the
  4 Sep history rewrite; the remote had moved six commits ahead. Fast-forwarded
  with no divergence, which is the evidence that the rewrite held and the other
  computer was reset before it pushed.
- **Closed the concept-DOI item — after first checking the wrong number.** The
  stale value was `…21026430`, the *v0.1.0* version DOI, not `…21994643`. A
  first pass searched for the latter, found only this log's own 18 Aug entry,
  and wrongly reported the item closed. Re-checked against the defect as
  actually recorded: the generator `pipeline/export-zenodo.ts` and the deposit
  `zenodo/README.md` had been fixed in August, but `docs/METHODOLOGY.md`,
  `src/app/sheets/page.tsx` and `src/app/glossary/page.tsx` still emitted it.
  Because the generator *copies* `docs/METHODOLOGY.md` into the deposit, every
  re-export re-shipped the superseded DOI inside the published dataset — the
  precise failure mode the August note warned about. All three fixed and the
  bibliography regenerated (262 → 268 records, conformance OK).

  Worth keeping as method: a negative result is only as good as the string
  searched for. The claim "no file emits the old DOI" was false while being
  literally true of the string tested.
- **Diagnosed three defects in the discovery pipeline**, of which the worst
  produced *green* runs:
  1. `retrieve/gdelt.ts` returned `[]` when its retry budget ran out, so a
     throttled sweep was indistinguishable from a quiet fortnight. The 15 Sep
     run went green having retrieved nothing.
  2. `discover.ts` did not wrap the GDELT strand, so a connect timeout exited
     the process *before* the write loop — discarding ePlanning proposals
     already found and paid for. This is what the 13 Sep run threw away.
  3. Dedup keyed only on PAN and source URL, never on the `[REJECTED]` rows, so
     a new application at an already-rejected address returned as a fresh
     proposal. Astoria Street, Marsden Park had been rejected three times and
     was proposed a fourth.
- **Measured GDELT rather than assuming.** One query in roughly ten got through
  from a residential IP; six backoff attempts across three minutes did not. The
  backoff is now 6 attempts over ~2.5 minutes and exhausting it raises
  `GdeltUnavailableError`, which goes red and says so in the run summary.
- **Moved the reading pages to a light field.** Requested for policy readers.
  The map keeps its dark field; the sheets, glossary and news feed do not. Every
  token was re-derived by measurement and the three-step hierarchy mirrors the
  ratios the dark theme had (INK 12.36:1, MID 6.54:1, DIM 5.24:1, links 7.09:1).

**Two contrast failures found that pre-date this change and were not caused by
it**, both now fixed:

1. `opacity: 0.55` on non-subset table rows scaled *every* colour in the row
   down with it — body text to 3.25:1, links to 2.59:1. No opacity below 1 kept
   the whole palette passing, and the subset distinction was already carried by
   the ●/○ column and the sort order, so the fade went.
2. The "pending review" amber `#8d5108` measured 3.10:1 on the dark field at
   10.5px. The 15 Sep audit reported every accent between 5.66:1 and 14.02:1;
   this one was missed. It reads 5.90:1 on the light field.

**Compute figures:** one pipeline expenditure this session — a discovery dry run
against the live tracker, 25 calls to `claude-sonnet-5`, 28,808 in / 5,370 out,
already appended to `docs/compute-log.jsonl`. It wrote nothing to Notion. The
assistant's own session tokens are not captured — `/cost` was not run, so they
are recorded as unmeasured rather than estimated.

### 2026-09-19 (continued) — the sweep, and the grid

The session ran on well past the entry above. What followed, briefly.

- **Protocol v2, cut and applied the same day.** The pre-registered term list
  could not see `MVA`, the unit the first confirmatory document actually uses.
  Added, reason recorded, three documents rescanned. The campus total on p.101
  of the Dalby report contains no v1 term at all — the most important number in
  a 113-page engineering report was invisible to the instrument built to find
  it.
- **Queensland sweep opened and partly closed.** Site list frozen and published
  before any search. Dalby: three documents obtained and scanned, 311 hits, all
  unclassified. Supernode: five search routes, not located, recorded as *not
  located by these indexes* rather than as an absence. Swanbank and the NT
  untouched.
- **Seven grid planning reports read across six operators**, plus Transgrid's
  submission to the NSW inquiry. Source PDFs deliberately not committed —
  reproducibility now rests on a sha256 manifest, which is the right design and
  should have been the design from the start.
- **Seventeen cards** written, each carrying a status and the caveat that has to
  travel with it. One is `VERIFIED`.

**Four false negatives in one day, all mine, none caught by a control.** Wrong
DOI number searched; PlanningAlerts slug guessed with a hyphen; `MVA` absent
from the term list; and a tally that showed Transgrid at zero because the
extracted text sat under a different filename. Each was caught by accident —
noticing an inconsistency, or a later search happening to print the right
answer. Three of the four looked like findings first.

The standing consequence is written into the protocol and the sweep log: a
recorded negative carries the query that produced it, and a positive control is
run wherever one exists. Every grid report count in
`GRID-REPORTS-TALLY.md` carries one.

That discipline earned itself back at the end of the night. A Powerlink
community presentation returned zero mentions of data centres, and the control
plus a look at the document showed it was a Central Queensland event showcase —
wrong region, wrong genre. Banked as a finding it would have been false. It is
recorded in its own table, marked excluded.

**Compute figures:** the assistant's own session tokens are not captured —
`/cost` was not run — and are recorded as unmeasured rather than estimated. No
further pipeline expenditure beyond the single discovery dry run already
logged; all subsequent work was document retrieval, extraction and search.

### 2026-09-22 — the session's own cost, measured

The 19 September entry above recorded the assistant's session tokens as
**unmeasured**, on the grounds that `/cost` had not been run. That was
avoidable: Claude Code writes the API's `usage` block into the session
transcript on every call, so the figure was recoverable without `/cost` at all.
Harvested and appended to `docs/compute-log.jsonl` per the `kind: session`
convention in `COMPUTE.md`:

| Date | Calls | Input (incl. cache write) | Output | Cache read |
| --- | ---: | ---: | ---: | ---: |
| 2026-09-19 | 945 | 1,590,432 | 973,871 | 339,783,972 |
| 2026-09-20 | 16 | 2,155,526 | 13,537 | 9,510,533 |
| 2026-09-22 | 159 | 7,647,341 | 148,938 | 117,225,710 |

All `claude-opus-5`. 1,120 calls across three days.

**Read the cache-read column carefully, and do not add it to the others.** At
466 million tokens it dwarfs everything else and it is not 466 million tokens of
work. It is the same conversation re-read from cache on every turn — a long
session re-presents its own context more than a thousand times. `COMPUTE.md`
already keeps it in a separate field for exactly this reason. The figures that
represent fresh computation are the input and output columns: **11.4 million in,
1.14 million out.**

Even stated correctly, this is the largest single session in the log by an order
of magnitude. The next largest is 580 calls, on 26 July.

**What it bought, for proportion:** the QLD/NT sweep opened and partly closed;
protocol v2; eight grid planning documents read across six operators; four
findings written; 23 cards; a light-theme accessibility pass; the statutory-cost
field and backfill; v0.2.1 exported; and four of this project's own false
negatives caught. Whether that is a good ratio is a judgement for someone other
than the thing that spent it.

The prior entry's "unmeasured rather than estimated" was the right instinct
applied to the wrong constraint. It is measured now, and the method is written
down so the next session does not need asking.


## 2026-10-01 to 2026-10-07 — Claude Opus 5.5 (1M context), via Claude Code

Measured from the session transcript and the six research-agent transcripts on
disk (the `usage` block on each assistant turn, de-duplicated by message id), and
appended to `docs/compute-log.jsonl` per `COMPUTE.md`.

| Date | Who | Calls | Input (incl. cache write) | Output | Cache read |
| --- | --- | ---: | ---: | ---: | ---: |
| 2026-10-01 | session | 29 | 53,396 | 10,149 | 1,480,385 |
| 2026-10-02 | session | 22 | 95,581 | 13,650 | 1,785,988 |
| 2026-10-04 | session | 68 | 342,636 | 44,933 | 10,054,219 |
| 2026-10-06 | session | 61 | 323,696 | 68,120 | 16,392,546 |
| 2026-10-06 | research agents | 139 | 1,008,905 | 13,629 | 15,097,964 |
| 2026-10-07 | session | 273 | 2,442,363 | 264,376 | 148,155,457 |
| 2026-10-07 | research agents | 83 | 346,023 | 7,937 | 8,101,727 |

Fresh computation, the figure that counts: **about 4.6 million tokens in and
0.42 million out** across 675 calls. The cache-read column (201 million) is the
same long conversation re-read on each turn and is not added to the others.
The pipeline's own runs this week (inbox, discovery, daily press scan; Claude
Sonnet 5) are logged separately in `compute-log.jsonl` by the pipeline.

**What it bought:** smaller map circles and a Code link on the map; the
Not proceeding statuses; the Trends page and its governance figures; NSW and
Victorian approvals passes (76 records, all but a handful read from the planning
record); every Victorian fast-track permit checked on the live register, which
overturned the published claim that all were granted without notice (three of
nine were notified); a fact-check of the City of Melbourne submission; a second
press strand checked daily; the Review dropdown for approving agent proposals;
the method diagram; the restructured tracker home on civicinterplay.io; and
SB's approved corrections written to 50 tracker rows, with 13 new proposals.

**What it cost in errors, for the record:** a settings file was loaded in a way
that printed two credentials into the session, and both were rotated; the live
site's own Notion token was missed in that rotation, and the map's data, sheets,
Trends and news pages were down for roughly 15 to 20 minutes until it was
updated. Both are now written into the project's working notes.


## 2026-11-09 to 2026-11-14 — Claude Opus 5.5, via Claude Code

Measured from the session transcript and four research-agent transcripts on
disk, de-duplicated by message id. The session was compacted part-way, so the
session figure covers only the transcript that remains on disk and undercounts
the full run.

| Who | Calls | Input (incl. cache write) | Output | Cache read |
| --- | ---: | ---: | ---: | ---: |
| session | 300 | 1,017,808 | 255,930 | 66,900,641 |
| research agents | 127 | 489,622 | 65,639 | 10,967,168 |

**What it bought:** light and dark map views (light by default); a timeline
slider based on when each site first entered the public record, with dates
researched for 14 sites; a Cancelled status and a yellow colour for projects
not proceeding; a dedicated-gas energy category; snapshot charts on /trends;
plain "Sovereignty model" labels linked to the JRC policy brief; glossary
entries for these. Tracker: review fixes after the first human reviewer's
pass; new rows for Kogarah Golf Club (Cancelled) and Tungkillo (paused);
AirTrunk Mars Road and the Lane Cove DC Alliance set to Cancelled; Kurri Kurri
updated from the portal; one duplicate merged (GreenSquare SYD1 Stage 2 /
Brookhollow); an unsourced 120 MW Pilbara row taken off the map; statuses set
on five data centres; source links on 28 rows; dated verification lines on the
17 rows marked NOT VERIFIED.

**Errors, for the record:** two rows renamed [REJECTED]/[PROPOSED] stayed on
the public map for about an hour, because the map shows any row with
coordinates whatever its name. Coordinates were cleared once this was noticed.
A Notes line on Plumpton twice stated checks that had not been made; both were
corrected within minutes.

## 2026-11-15 to 16: phone layout, stories, other-state approvals (interactive session)

Token counts for this session were not measured.

**What it bought:** a phone layout for the map (bottom sheet, Near me with the
nearest three sites, a summary of what is selected, timeline under the title
bar); a "Submission stories" layer from Dalby public submissions, placed by
town or district; darker text and purple labels across the site; a light
preview card; governance flags readable on white; About links kept on
civicinterplay.io/sovereignties/ (moved to /data-centres for a day, then reverted). Tracker: 26 ACT, WA, SA and Tasmanian sites and
Swanbank approved onto the map (136 sites), five with approximate town- or
suburb-level pins. Local only: a coding page for hand-checking the Dalby issue
coding and underlining quotes (36 quotes from 7 submissions so far).

**Errors, for the record:** 20 approved rows sat off the map because "Approved"
had been chosen in place of "Approve". The automatic geocoder would have
placed Swanbank at Emerald, about 600 km from Ipswich; it was pinned by hand
at locality level before approval. The phone timeline button was hidden behind
the bottom sheet for about a day after the layout shipped.

## 2026-11-27: NSW map check before the ABC feature (interactive session)

Token counts, from the `usage` block in the two session transcripts (all
`claude-opus-5-5`, no subagents):

| Session | Calls | Input (incl. cache write) | Output | Cache read |
| --- | ---: | ---: | ---: | ---: |
| Morning and second pass (11:02-13:26 AEDT) | 185 | 364,946 | 129,783 | 42,877,724 |
| Afternoon (13:30-14:42 AEDT, to this entry) | 69 | 139,116 | 38,971 | 8,007,372 |
| Total | 254 | 504,062 | 168,754 | 50,885,096 |

As in earlier entries, the cache-read column is the conversation re-read on
each call and is not added to the other columns. The afternoon figure stops at
the call that measured it; the few calls after it are not counted.

**What it bought:** a check of all 34 NSW rows on the live map against the
NSW Major Projects portal (28 project pages read). With SB's authorisation,
12 Notion rows corrected and 5 added to the map (NSW 34 → 39): Project Duke
(approved, had no coordinates), 43-61 Turner Road (approved Nov 2025), ISPT
Julius Avenue (at Recommendation), CDC Ashfords Road Gregadoo (1.4 GW,
Prepare EIS) and the Southern Highlands Data Campus at Moss Vale (gas power
station SSD, Prepare EIS). 90 Aldington Road corrected from Feasibility/245 MW
to on exhibition 19 Nov - 17 Dec 2026 at 444 MW. Owner fields filled on
AirTrunk Kurri Kurri, Goodman Duke/Pluto, DigiCo SYD1 and DCI Poplars. Each
change carries a dated Notes line.

**Errors, for the record:** 90 Aldington Road's exhibition had been open for
8 days with the map showing it as Feasibility. Project Duke was approved and
human-verified but absent from the map for lack of coordinates.

Second pass, same day: 14 NSW pins moved to the portal's map pin (largest
moves: NEXTDC S4 13 km, Goodman Atlas 8 km, Mamre Road 4 km, NEXTDC S7 3 km).
Honeman Close capacity 140 -> 96 MW (portal and council; 140 was an MVA
figure). AirTrunk Mars Road Cancelled -> Withdrawn (portal now records it).
Stockland aggregate row split: Wetherill Park kept (238 MW, Prepare SEARs);
new rows for Khartoum Road (approved 11 Mar 2026) and Road 1 (approved 1 Oct
2026); new row for IREN-reported Redbank, Gregadoo (900 MW, Prepare SEARs).
Amazon $20B, Google Cloud and AWS Sydney Region rows taken off the map: they
are regions or announcements, not sites. 12 council-DA [PROPOSED] rows left
off: their records do not list a data centre development type.

**Errors, for the record:** in the first pass I flagged Glendenning's 235 MW
as unsupported; its notes cite the signed consent (condition A6), so it was
right. Five promoted rows were first set to Classified by = Human, which the
map shows as "compiled by hand"; corrected to Agent.

Third pass, same day (afternoon): Zenodo v0.3.0 and sheet fixes.

**What it bought:** v0.3.0 deposited on Zenodo (DOI 10.5281/zenodo.24575072,
11 files). Each file's MD5 checksum on Zenodo matches the export. The concept
DOI 10.5281/zenodo.21026429 lists v0.1.0, v0.2.0 and v0.3.0. The description
now gives the file counts and the `classified_by` split for v0.2.0 and
v0.3.0. `CITATION.cff` keeps the concept DOI and lists the v0.3.0 version DOI
under `identifiers`; the README gives it under the badge; `LICENSE` carries
the new title.

On the site (deployed 27 Nov, commit 07bee71): the "Fast-tracked" tile on the
sheets, the "State fast-tracked" overlay on the map, two trends figures and
the glossary term now read "State assessed". All 33 NSW rows the tile counted
have pathway "State assessed"; none is "Ministerial fast-track". The
"Correct these records" link no longer sits on the card border, and the
sheet bar rows are readable on a 390 px phone screen. Checked with phone
emulation before and after the deploy.

**Errors, for the record:** the national sheet's note on that tile read
"subset sites approved outside normal exhibition". The glossary says the
opposite: State significant development is exhibited. The first Zenodo
publication had an empty Version field and dropped one paragraph of the
description; both were fixed by a metadata edit the same day. My instruction
to delete the v0.2.0 files carried into the new-version draft may not apply
to the current Zenodo, where a new draft can start empty. A first headless
screenshot at 390 px suggested the sheet overflowed the screen; that came from
headless Chrome's minimum window width, and phone emulation showed no overflow.

## 2026-12-13: disclosure lenses, popups, Dalby and Hazelmere records (interactive session)

Token counts, from the `usage` block in the session transcript (all
`claude-opus-5-5`), to this entry:

| Session | Calls | Input (incl. cache write) | Output | Cache read |
| --- | ---: | ---: | ---: | ---: |
| 13 Dec, main session (14:50-21:30 AEDT) | 234 | 462,415 | 165,390 | 37,561,099 |
| Subagent: coverage search for missing projects | 31 | 175,839 | 29,350 | 3,291,443 |
| Subagent: NSW SSD records checked against the portal | 52 | 150,856 | 31,779 | 5,291,957 |
| Total | 317 | 789,110 | 226,519 | 46,144,499 |

The cache-read column is the conversation re-read on each call and is not
added to the other columns. Not counted: one subagent for work outside this
tracker.

**What it bought:** seven discovery-pipeline rows from 2 Dec set to Reject
(two duplicates of Dalby, five NSW DAs with no data centre development type).
Mulwala (Lambruk Mulwala Futures, 350 MW, feasibility) approved by hand. The
Dalby record cites the Gazette No. 72 direction (27 Nov 2026, pp. 431-432);
the CDC Hazelmere record is set to Refused and cites the DAP minutes. New
Notion fields: Site area (ha), Area source, Water disclosure, Energy
disclosure. Disclosure fields filled for 14 rows from the disclosure audit
and planning documents.

On the site: the water and energy lenses now show what the planning record
discloses ("Resource disclosures"), with a red category for sites approved or
built with no figure. Water stress and energy source moved to a new
"Resource risks" section. Legend lines carry counts. Popups are shorter, with
the rest behind a "More about this site" toggle, and list concerns raised in
logged objections and news. The glossary has entries for disclosure, energy
source and concerns raised. The disclosure palette was checked with a
colour-vision validator (worst colour-blind separation ΔE 8.1).

**Errors, for the record:** Dalby was first coded "figure in planning
record" when its record states only capacity (MVA/MW); the categories were
split into consumption versus capacity and volume versus method. The first
Hazelmere note took its refusal reasons from press reports; the minutes give
power, noise and chemical storage only in the panel's reasoning, not in the
formal reasons. The Dalby petition count (24,624) is from a search snippet
and has not been checked against the parliament site.

Second part, same evening: coverage check and NSW portal check.

**What it bought:** a search for projects missing from the tracker, then a
check of NSW records against the Planning Portal. 13 new rows mapped (QLD 5,
NSW 4, VIC 2, SA 1, WA 1); GreenSquareDC MEL1 and IREN Bundey pinned. Julius
Avenue set to Approved (IPC, 26 Nov 2026, 120 MW). Ten NSW SSD rows confirmed
on the portal, pinned from the portal's spatial data, with status and MW
taken from the consent documents. The 125.4 MW Stockland reports for MPark
Stage 2 is the sum of the two consents (76.4 MW and 49 MW). 36 [PROPOSED]
rows added from directory sources; 18 small operating sites approved, two
Tasmanian sites held because no proponent is named. FACT-CHECKING-GUIDE now
says approved capacity comes from the consent, not the register page.

**Errors, for the record:** the coverage search relied on two aggregator
sites, and one of them still listed Julius Avenue as under assessment after
its approval. The portal page text gave the wrong approved MW for four NSW
consents. An approval script was run twice and wrote its note twice on 18
rows; the duplicates were removed.

## 2026-12-14: Civic Interplay brand guide (interactive session)

Token counts not yet tallied for this session.

**What it bought:** an audit of the brand as applied across civicinterplay.io,
the October 2026 deck and the tracker. The site moved to Literata + Fragment
Mono in November 2026; the deck template and the tracker were still on Fira
Sans. A draft brand guide (v0.1) was built as a PowerPoint deck and as an
editable HTML page that prints to PDF, with a brand skill for Claude. None of
this touches the tracker data.

**Errors, for the record:** three source photos had the logo dots baked in;
converting them to black and white turned the dots into grey circles. They were
replaced with the site's clean copies.

**Later the same day (v0.2):** Sarah's workshop answers were applied to the
PowerPoint, the HTML deck and the brand skill. The skill was packaged with
fonts, logos and a colour-wash script for a shared folder. A branch moving the
Civic Interplay site to the new palette was built and checked locally but not
deployed. None of this touches the tracker data.

## 2026-12-17: Northern Territory sites, review queue, map nav (interactive session)

Token counts not yet tallied for this session.

**What it bought:** the tracker had no Northern Territory data centres on the
map. Beetaloo Digital at Weddell was checked against ABC News (22 July 2026)
and the location Sarah supplied, verified by Sarah, pinned at the Finn Road
midpoint and set to Approve. The pin is approximate. The 30-review queue was
triaged. The NEXTDC GE1 duplicate was merged into the O'Briens Road row. Both
Firmus Wesley Vale rows were pinned at the Mill Road midpoint, grouped as one
campus, and the 52 MW row's status changed to "Before the Minister". FieldTeam's
public data-centre feed was compared with ours for the NT. The map's masthead
and phone nav links were made bold.

**Errors, for the record:** the Territory Coordinator page and the Latrobe
Council agenda returned 403 and were not read; the Latrobe agenda is recorded
as "not read". An Overpass query failed and Nominatim road midpoints were used
instead. The Notion query allowance ran out mid-session.

**Not done:** the NSW council-DA check on 11 PANs through the ePlanning API.

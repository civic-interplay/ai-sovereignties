// Live GeoJSON feed for the map, sourced from the Notion
// "Critical Infrastructure Tracker — Australia" database.
//
// Every row that has both a Latitude and a Longitude becomes a map point.
// Edit the tracker in Notion → refresh the map → the change shows up.
//
// Required env vars (see README):
//   NOTION_TOKEN        – internal integration secret (starts with "ntn_" / "secret_")
//   NOTION_DATABASE_ID  – optional; defaults to the tracker below

import { isStateAssessed } from '@/lib/tracker';
import { fetchNews } from '@/lib/news';

const DEFAULT_DATABASE_ID = '8b537010f4cb4aa6b6df470f9d0d40c9';
const NOTION_VERSION = '2022-06-28';

// Always fetch fresh from Notion so edits appear on the next page load.
export const dynamic = 'force-dynamic';

type NotionProp = Record<string, unknown>;

// --- small helpers to read Notion property values safely ---------------------

function num(p: NotionProp | undefined): number | null {
  const v = p?.number;
  return typeof v === 'number' ? v : null;
}

function plain(p: NotionProp | undefined): string {
  const arr = (p?.title ?? p?.rich_text) as Array<{ plain_text?: string }> | undefined;
  if (!Array.isArray(arr)) return '';
  return arr.map((t) => t?.plain_text ?? '').join('').trim();
}

function selectName(p: NotionProp | undefined): string | null {
  const s = p?.select as { name?: string } | null | undefined;
  return s?.name ?? null;
}

function multiNames(p: NotionProp | undefined): string[] {
  const m = p?.multi_select as Array<{ name?: string }> | undefined;
  return Array.isArray(m) ? m.map((o) => o.name ?? '').filter(Boolean) : [];
}

function urlVal(p: NotionProp | undefined): string | null {
  const v = p?.url;
  return typeof v === 'string' && v ? v : null;
}

function dateVal(p: NotionProp | undefined): string | null {
  const d = p?.date as { start?: string } | null | undefined;
  return d?.start ?? null;
}

// "Earliest contestation" is a rollup (earliest date among the site's linked
// contestation items), so its date sits one level down.
function rollupDate(p: NotionProp | undefined): string | null {
  const r = p?.rollup as { date?: { start?: string } | null } | undefined;
  return r?.date?.start ?? null;
}

// Strip the leading emoji/symbol from a Notion option label, e.g.
// "🖥️ Data Centre" -> "Data Centre".
function label(value: string | null): string | null {
  if (!value) return value;
  return value.replace(/^[^\p{L}\p{N}]+/u, '').trim() || value;
}

// Collapse the rich "Infrastructure Type" into a short key the map styles on.
function kindOf(infraType: string | null): string {
  if (!infraType) return 'other';
  if (infraType.includes('Data Centre')) return 'data_centre';
  if (infraType.includes('Mine')) return 'mine';
  if (infraType.includes('Refinery') || infraType.includes('Processing')) return 'refinery';
  if (infraType.includes('Energy') || infraType.includes('Grid')) return 'energy';
  if (infraType.includes('Water')) return 'water';
  if (infraType.includes('Policy')) return 'policy';
  if (infraType.includes('Geopolitical')) return 'geopolitical';
  return 'other';
}

function sovereigntyKey(value: string | null): string {
  if (!value) return 'other';
  if (value.includes('Australian')) return 'australian';
  if (value.includes('Foreign')) return 'foreign';
  if (value.includes('Joint')) return 'jv';
  if (value.includes('Government')) return 'government';
  if (value.includes('AUKUS') || value.includes('Defence')) return 'defence';
  return 'other';
}

// "Currently disclosed": does the planning record state a water or energy
// figure for this site? Same categories as the disclosure audit
// (docs/disclosure-audit/results_audit.json: yes / partial / no). Blank in
// Notion means nobody has checked yet, and stays distinct from "not stated".
//
// "approved_unstated" is the site-level form of "approved prior to
// disclosure": the site holds an approval (or is built) and its record states
// no figure, whether or not the company has published one elsewhere. It needs
// no policy cut-off date, so it reads the same in every state.
const APPROVED_STATUSES = new Set(['Approved / permitted', 'Under Construction', 'Producing']);
function disclosureKey(value: string | null, status: string | null, kind: string): string {
  if (kind !== 'data_centre') return 'na';
  if (!value) return 'unchecked';
  // Full figure: energy consumption (GWh a year) or water volume (ML a year).
  if (value.startsWith('Consumption') || value.startsWith('Volume') || value.startsWith('Figure')) return 'figure';
  // Part of the picture on the record: energy capacity (MW / MVA) without
  // consumption, or a water method or ratio (closed-loop, WUE) without volume.
  if (value.startsWith('Capacity') || value.startsWith('Method')) return 'partial';
  if (status && APPROVED_STATUSES.has(status)) return 'approved_unstated';
  if (value.startsWith('Company')) return 'claim';
  return 'unstated';
}

// Collapse the "Water Risk" select into a short key the map styles on.
// Unset and "Not applicable" both fold into 'na'.
function waterRiskKey(value: string | null): string {
  if (!value) return 'na';
  if (value.includes('High')) return 'high';
  if (value.includes('Medium')) return 'medium';
  if (value.includes('Low')) return 'low';
  return 'na';
}

// Collapse the "Energy Source" select into a short key the map styles on.
// Energy is as material as water for a data centre — power draw, grid strain,
// emissions — so it gets its own lens.
function energyKey(value: string | null): string {
  if (!value) return 'unknown';
  // Checked first: "Gas — dedicated or on-site" also contains "on-site".
  if (value.startsWith('Gas')) return 'gas_dedicated';
  if (value.includes('on-site')) return 'renewable_onsite';
  if (value.includes('Renewable')) return 'renewable_contracted';
  if (value.includes('coal') || value.includes('gas')) return 'grid_fossil';
  if (value.includes('Grid')) return 'grid_mixed';
  if (value.includes('Nuclear')) return 'nuclear';
  return 'unknown';
}

// Reduce the multi-value "Sovereignty register" to one key for colouring, by
// precedence: the most sovereign register present wins (a site that reaches
// Productive shows as Productive even if it is also Rented).
//
// "Locational" was removed from the vocabulary on 2026-09-22. It had been
// folded in here as a synonym for Rented, which was a workaround for the field
// carrying two different frameworks at once — a per-site ownership lens and a
// typology of national strategy. The field is now the ownership lens only; the
// national typology lives in the writing. See docs/SOVEREIGNTY-REGISTERS.md.
function registerKey(regs: string[]): string {
  if (regs.includes('Productive')) return 'productive';
  if (regs.includes('Operational')) return 'operational';
  if (regs.includes('Financial')) return 'financial';
  if (regs.includes('Rented')) return 'rented';
  return 'none';
}

// Bucket the free-text "Ownership Country" into a short key the map styles on.
// A curated set aligned to the AI-infrastructure ownership landscape; extend as
// the tracker grows. Unset folds into 'other'.
function ownershipCountryKey(country: string): string {
  const c = country.toLowerCase();
  if (!c) return 'other';
  if (c.includes('australia')) return 'au';
  if (c.includes('united states') || c.includes('usa') || c.includes('u.s') || c === 'us' || c.includes('america')) return 'us';
  if (c.includes('china') || c.includes('hong kong') || c === 'prc') return 'cn';
  if (c.includes('singapore')) return 'sg';
  if (c.includes('japan')) return 'jp';
  if (c.includes('switzerland') || c === 'ch') return 'ch';
  return 'other';
}

// Bucket the "Owner Type" (structure of capital) into a short key. Match on
// keywords so the Notion option labels can carry an emoji / longer text. Order
// matters: more specific tests first (e.g. "private equity" before "private").
function ownerTypeKey(value: string | null): string {
  if (!value) return 'other';
  const v = value.toLowerCase();
  if (v.includes('hyperscaler') || v.includes('cloud')) return 'hyperscaler';
  if (v.includes('sovereign')) return 'swf';
  if (v.includes('pension') || v.includes('super')) return 'pension';
  if (v.includes('private equity') || v.includes('infra') || v.includes('fund')) return 'infra_fund';
  if (v.includes('reit') || v.includes('listed') || v.includes('public co')) return 'listed';
  if (v.includes('state') || v.includes('government') || v.includes('gov')) return 'state';
  if (v.includes('private') || v.includes('founder')) return 'private';
  return 'other';
}

// Bucket the Australian sovereign-wealth / super-fund exposure % (stored as a
// 0..1 fraction) into a short key. The activist lens: how much of a site is
// funded by Australians' own retirement/sovereign savings.
function exposureKey(v: number | null): string {
  if (v === null || v <= 0) return 'none';
  if (v < 0.15) return 'low';
  if (v < 0.4) return 'mid';
  return 'high';
}

// How the Australian super/sovereign money touches the site — the three channels
// the exposure lens colours by. Operator = owns the compute business; Land = owns
// the ground; Via-manager = funds the developer through an infra manager.
function exposureChannelKey(v: string | null): string {
  if (!v) return 'none';
  const s = v.toLowerCase();
  if (s.includes('operator')) return 'operator';
  if (s.includes('land')) return 'land';
  if (s.includes('manager') || s.includes('via')) return 'via_manager';
  return 'none';
}

async function queryNotion(token: string, databaseId: string) {
  const features: Array<Record<string, unknown>> = [];
  let updatedAt = '';
  let cursor: string | undefined;

  do {
    const res = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ page_size: 100, start_cursor: cursor }),
      cache: 'no-store',
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Notion query failed (${res.status}): ${detail}`);
    }

    const data = (await res.json()) as {
      results: Array<{ id: string; url?: string; last_edited_time?: string; properties: Record<string, NotionProp> }>;
      has_more: boolean;
      next_cursor: string | null;
    };

    for (const page of data.results) {
      const props = page.properties ?? {};
      if (page.last_edited_time && page.last_edited_time > updatedAt) updatedAt = page.last_edited_time;
      const lat = num(props['Latitude']);
      const lng = num(props['Longitude']);
      if (lat === null || lng === null) continue; // no location → not on the map

      const infraType = selectName(props['Infrastructure Type']);

      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          pageId: page.id,
          name: plain(props['Company / Project']) || 'Untitled',
          kind: kindOf(infraType),
          infraType: label(infraType),
          sovereignty: sovereigntyKey(selectName(props['Sovereignty / Governance'])),
          sovereigntyLabel: selectName(props['Sovereignty / Governance']),
          register: registerKey(multiNames(props['Sovereignty register'])),
          registers: multiNames(props['Sovereignty register']).join(', '),
          contested:
            selectName(props['Community Concern']) === '🔴 Active Opposition' ||
            selectName(props['Community Concern']) === '🟡 Emerging Concern',
          // State fast-tracked = the State, not the council, is the consent
          // authority. Read from Planning Pathway (the statutory route), not
          // from the governance flags that used to carry it — those flags are
          // analyst annotations being retired, and deriving this from them
          // would drop the overlay to zero the moment they go.
          fastTracked: isStateAssessed(label(selectName(props['Planning Pathway']))),
          // How the approval was handled. The flags are analyst findings about
          // the pathway, so the popup shows them with it rather than apart.
          pathway: label(selectName(props['Planning Pathway'])),
          publicNotice: label(selectName(props['Public notice'])),
          governanceFlags: multiNames(props['Governance Flags']).join(', '),
          tenants: multiNames(props['Tenant / model served']).join(', '),
          status: selectName(props['Status']),
          // Ownership chain: operator → parent → ultimate owner → country/type.
          // Parent, Ultimate Owner and Owner Type are optional Notion fields; the
          // map renders each row only when present, so it degrades gracefully.
          operator: plain(props['Operator']),
          parent: plain(props['Parent']),
          ultimateOwner: plain(props['Ultimate Owner']),
          ownerType: label(selectName(props['Owner Type'])),
          ownerTypeKey: ownerTypeKey(selectName(props['Owner Type'])),
          ownershipCountry: plain(props['Ownership Country']),
          ownershipCountryKey: ownershipCountryKey(plain(props['Ownership Country'])),
          // Lifecycle / ownership-transfer view: who owns the land vs who ends up
          // owning the asset, plus the key dates. Drives the popup infographic.
          landowner: plain(props['Landowner']),
          // Site area in hectares, and where that figure came from.
          siteArea: num(props['Site area (ha)']),
          areaSource: selectName(props['Area source']),
          announcementDate: dateVal(props['Announcement date']),
          approvalDate: dateVal(props['Approval date']),
          firstContest: rollupDate(props['Earliest contestation']),
          // When the site first entered the public record, and what that record
          // was (planning lodgement, government list, company announcement,
          // press). The timeline's clock. Blank until filled; the map falls
          // back to the earliest of the other dates.
          firstPublic: dateVal(props['First on public record']),
          firstPublicType: selectName(props['First public record type']),
          // Australian sovereign-wealth / super-fund exposure (0..1 fraction).
          superExposure: num(props['Sovereign/super exposure (%)']),
          superExposureKey: exposureKey(num(props['Sovereign/super exposure (%)'])),
          exposureChannel: selectName(props['Super exposure channel']),
          exposureChannelKey: exposureChannelKey(selectName(props['Super exposure channel'])),
          state: selectName(props['State / Region']),
          capacity: num(props['Capacity (MW)']),
          waterRisk: label(selectName(props['Water Risk'])),
          waterRiskKey: waterRiskKey(selectName(props['Water Risk'])),
          energySource: label(selectName(props['Energy Source'])),
          energyKey: energyKey(selectName(props['Energy Source'])),
          waterDisclosure: selectName(props['Water disclosure']),
          waterDiscKey: disclosureKey(selectName(props['Water disclosure']), selectName(props['Status']), kindOf(infraType)),
          energyDisclosure: selectName(props['Energy disclosure']),
          energyDiscKey: disclosureKey(selectName(props['Energy disclosure']), selectName(props['Status']), kindOf(infraType)),
          investmentSignal: selectName(props['Investment Signal']),
          mineralFocus: multiNames(props['Mineral Focus']),
          notes: plain(props['Notes']),
          source: urlVal(props['Source']),
          // Provenance, surfaced so the popup can say how far a claim has been
          // walked. The tracker's own standard is that nothing is quotable until
          // a human has reached a primary or official source, and most rows have
          // not been. Showing that is the argument, not an admission.
          classifiedBy: label(selectName(props['Classified by'])),
          confidence: num(props['Confidence']),
          evidenceRung: label(selectName(props['Evidence rung'])),
          // Many coordinates are street- or locality-level geocodes of a
          // published address. Where a row says so in its notes, the map should
          // say so too, rather than implying a surveyed position.
          approxLocation: /coordinates approximate|coords approximate|approximate \(/i.test(
            plain(props['Notes']),
          ),
          notionUrl: page.url ?? null,
          // Public (published-web) URL for the row, so the map can link to the
          // full entry — where the Source/report link and all the context live —
          // rather than jumping straight to a raw external URL.
          notionPublicUrl: page.id ? 'https://studio-esem.notion.site/' + page.id.replace(/-/g, '') : null,
        },
      });
    }

    cursor = data.has_more ? data.next_cursor ?? undefined : undefined;
  } while (cursor);

  return { features, updatedAt };
}

// Concerns raised about each site, from the Contestation Tracker: which
// grounds (water use, energy load, noise...) opposing or conditional items
// cite, and how many items. Supporting and neutral items are left out, so the
// popup's "Concerns raised" line counts concerns only. Covers logged items
// only: submissions inside planning documents are partly logged at best.
// If the contestation read fails, the map still loads without this line.
async function attachConcerns(features: Array<Record<string, unknown>>) {
  let items: Awaited<ReturnType<typeof fetchNews>> = [];
  try {
    items = await fetchNews();
  } catch {
    return;
  }
  const bySite = new Map<string, { n: number; grounds: Record<string, number> }>();
  for (const it of items) {
    if (!it.siteId || (it.stance !== 'Opposing' && it.stance !== 'Conditional')) continue;
    const key = it.siteId.replace(/-/g, '');
    const entry = bySite.get(key) ?? { n: 0, grounds: {} };
    entry.n += 1;
    for (const g of it.grounds) entry.grounds[g] = (entry.grounds[g] ?? 0) + 1;
    bySite.set(key, entry);
  }
  for (const f of features) {
    const props = f.properties as Record<string, unknown>;
    const entry = bySite.get(String(props.pageId ?? '').replace(/-/g, ''));
    if (!entry) continue;
    const ranked = Object.entries(entry.grounds).sort((a, b) => b[1] - a[1]);
    props.concernCount = entry.n;
    props.concernGrounds = ranked.map(([g, n]) => `${g} (${n})`).join(', ');
    props.waterConcern = (entry.grounds['Water use'] ?? 0) > 0;
    props.energyConcern = (entry.grounds['Energy load or grid'] ?? 0) > 0;
  }
}

export async function GET() {
  const token = process.env.NOTION_TOKEN;
  const databaseId = process.env.NOTION_DATABASE_ID || DEFAULT_DATABASE_ID;

  // Without a token we still return a valid (empty) FeatureCollection so the
  // map renders instead of erroring. The `error` field is a hint for devs.
  if (!token) {
    return Response.json(
      { type: 'FeatureCollection', features: [], error: 'NOTION_TOKEN not set' },
      { status: 200 },
    );
  }

  try {
    const { features, updatedAt } = await queryNotion(token, databaseId);
    await attachConcerns(features);
    return Response.json(
      { type: 'FeatureCollection', features, updatedAt },
      {
        status: 200,
        headers: {
          // Serve cached for 60s, allow stale-while-revalidate for snappy loads.
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      },
    );
  } catch (err) {
    return Response.json(
      { type: 'FeatureCollection', features: [], error: String(err) },
      { status: 502 },
    );
  }
}

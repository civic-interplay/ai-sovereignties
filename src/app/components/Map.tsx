'use client';

import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import storiesData from '@/data/stories.json';
import { CONTACT_URL } from '@/app/sheets/sheet-ui';

// Public Mapbox token. If Next inlines NEXT_PUBLIC_MAPBOX_TOKEN at build time we
// use it; otherwise the token is fetched at runtime from /api/config (build-time
// inlining is unreliable on this Next + Turbopack + OpenNext stack). Publishable
// (pk.) token, restricted by URL in the Mapbox account.
if (process.env.NEXT_PUBLIC_MAPBOX_TOKEN) {
  mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
}

// Civic Interplay chrome tokens (light-touch: dark field kept, CI furniture).
const CI_FONT = 'var(--font-fira), system-ui, sans-serif';
const CI_PURPLE = '#7D50BD';
// CI periwinkle reads better than purple for a small link on the dark field.
const CI_PERIWINKLE = '#8E9BDD';

// --- Named map views, deep-linkable via ?view= -----------------------------
// So a specific city view can be sent to someone (a council, a journalist) as a
// URL that opens on that view rather than "zoom in and look at the west".
// Zoom levels frame the metro footprint, not the CBD — the sites cluster in
// outer industrial land (Truganina, Melton, Kemps Creek), so a tight CBD view
// would miss most of them.
type CityView = { label: string; center: [number, number]; zoom: number };
const CITY_VIEWS: Record<string, CityView> = {
  au: { label: 'Australia', center: [134.0, -25.0], zoom: 3.5 },
  melbourne: { label: 'Melbourne', center: [144.87, -37.81], zoom: 8.9 },
  sydney: { label: 'Sydney', center: [150.98, -33.83], zoom: 8.9 },
  brisbane: { label: 'Brisbane', center: [153.02, -27.47], zoom: 9.0 },
  perth: { label: 'Perth', center: [115.92, -31.95], zoom: 9.0 },
  adelaide: { label: 'Adelaide', center: [138.60, -34.93], zoom: 9.2 },
  canberra: { label: 'Canberra', center: [149.13, -35.28], zoom: 9.6 },
};
const DEFAULT_VIEW = 'au';

// Phone layout (see globals.css): a title bar on top, a sheet along the bottom.
const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches;
function fitAustralia(m: mapboxgl.Map, duration: number) {
  // fitBounds is loose on the globe projection, so set the camera directly:
  // at zoom 2.55 the continent (~42 degrees of longitude) spans ~360px.
  m.flyTo({ center: [134.6, -27.4], zoom: 2.45, duration });
}

// Every layer drawn from the `sites` source, with the filter that defines what
// it draws. The stage filter is ANDed onto these rather than replacing them, so
// an overlay never survives a filter that hid the site underneath it.
// Last millisecond of a 'YYYY-MM' month, in UTC. The timeline compares this
// against each site's dates (stored as UTC milliseconds, -1 when absent).
const monthEnd = (ym: string) => Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0, 23, 59, 59, 999);

const SITE_LAYER_FILTERS: Record<string, unknown[] | null> = {
  'sites-pulse': null,
  'sites-core': null,
  'sites-edge': null,
  'sites-contested': ['==', ['get', 'contested'], true],
  'sites-fasttracked': ['==', ['get', 'fastTracked'], true],
  'sites-fasttracked-outer': ['==', ['get', 'fastTracked'], true],
  'sites-named-platform': ['==', ['get', 'namedPlatform'], true],
  'sites-named-platform-halo': ['==', ['get', 'namedPlatform'], true],
};

// Read the requested view from the URL. Unknown values fall back to the national
// view rather than erroring, so a mistyped link still lands somewhere sensible.
function viewFromUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_VIEW;
  const v = new URLSearchParams(window.location.search).get('view');
  return v && CITY_VIEWS[v] ? v : DEFAULT_VIEW;
}

// The public "publish to web" view of the Critical Infrastructure Tracker.
const NOTION_DATA_URL =
  'https://studio-esem.notion.site/8b537010f4cb4aa6b6df470f9d0d40c9?v=c9d0347781ec4900967cfff4d18a25a6';


// ---------------------------------------------------------------------------
// COLOUR SYSTEM
//
// Three separate jobs, never mixed — mixing them is what made yellow mean seven
// different things at once:
//
//   1. CATEGORICAL (identity: which kind of thing) — the seven slots below.
//      Layer / Ownership / Country / Capital.
//   2. ORDINAL (magnitude: how much, in one direction) — one hue, stepped by
//      lightness so the order is visible in the colour. Water (high→low risk)
//      and Super (direct→no link). Both previously wore identity hues, which is
//      why yellow kept landing on "the middle value".
//   3. DIVERGING (polarity: two poles that both matter) — two hues with a dim
//      middle. Energy (renewable ↔ coal/gas) and Register (owned here ↔ rented
//      offshore). These are NOT one-directional: collapsing them to a single
//      ramp forces one pole to recede, which buried `productive` — the thesis's
//      positive claim — at the dim end.
//
// OVERLAYS (contested / fast-tracked / named hyperscaler) are RESERVED: they
// never take a hue from any of the three sets, because they sit on top of
// whichever lens is active and would otherwise collide with its fills. Told
// apart by geometry rather than colour, since they are often on together:
// contested one ring, fast-tracked two rings, named hyperscaler a centre pip.
//
// Validated with the dataviz validator against this map's own surface
// (#0a0c0b), all-pairs (a dot map is an all-pairs form — any two sites can sit
// side by side). Categorical: CVD ΔE 6.4, normal-vision ΔE 17.0 (≥15 gate).
// Ordinal ramps: monotone L, adjacent ΔL ≥ 0.06, dim end ≥ 2:1 on surface.
// Slot ORDER is free to reassign for semantic fit — the all-pairs pairlist does
// not depend on order — but the SET must not change without re-validating.
// ---------------------------------------------------------------------------

// Categorical slots. Slots 4 and 5 are the Civic Interplay brand hues.
const C_OLIVE = '#929b0f';
const C_GREEN = '#067957';
const C_TEAL = '#38a1ba';
const C_PERI = '#4550b6'; // CI periwinkle hue
const C_PURPLE = '#a06cd6'; // CI purple hue
const C_ROSE = '#db687c';
const C_UMBER = '#8d5108';
// Off-scale / no-data. Deliberately outside both sets so it never reads as a
// category or as a rung on a scale.
const C_NEUTRAL = '#7f8a7c';

// Overlay ink — reserved, never a lens category.
// Contested is red because red means contested and nothing else on this map
// should claim it. Chosen at ΔE 9.3 from the water-high red, 10.4 from the rose
// categorical slot and 10.0 from energy-fossil, so it does not read as any of
// them; 5.5:1 on the field. Fast-tracked is white.
// Both keep their ring geometry (contested one ring, fast-tracked two) on top of
// the colour difference — redundant encoding, so the pair survives colourblind
// vision and a red-on-red fill alike.
const STATUS_CONTESTED = '#ff3b30';
const STATUS_INK_SOFT = '#ffffff';
// The named-hyperscaler pip. Was a lighter step of the CI purple (#c4a6f0),
// which read as too subtle in the field: luminance-close to several fills, so
// only the hairline separated it. Now a hot magenta — a hue no lens set uses,
// so it pops by chroma rather than luminance. Distinct from contested red
// (#ff3b30) by hue and by geometry (pip vs ring); the rose categorical slot is
// the nearest neighbour for CVD, where the pip-vs-fill geometry carries the
// difference. The dark hairline stays as the separator on bright fills, and a
// soft same-hue halo behind the pip gives it a small glow at metro zoom.
const OVERLAY_PIP = '#ff47e5';
// Governance flags — analyst findings about how an approval was handled. Same
// yellow the data sheets use for them, so the two views read as one vocabulary.
const FLAG_INK = '#ffd23f';
// Emphasis for a "hot" figure inside a popup (e.g. a stressed water reading).
// Popup text only — never painted on the map, so it cannot collide with a lens
// fill. Kept as a named token so it is not mistaken for a spare category hue.
const STAT_HOT = '#ff8095';

// --- Light and dark views ----------------------------------------------------
// The map was designed on a near-black field, and every lens colour was
// validated against #0a0c0b. The light view is offered for printing, slides and
// daylight screens. It keeps the lens colours as they are and changes three
// things: the basemap, the interface chrome (through the CSS variables below),
// and a thin dark outline on solid dots so the paler lens colours still have an
// edge against white. Chrome text colours in the light set are all at least
// 4.5:1 on white.
export type Theme = 'dark' | 'light';
const THEME_VARS: Record<Theme, Record<string, string>> = {
  dark: {
    '--ci-field': '#0a0c0b', '--ci-panel': '#121618', '--ci-line': '#2a302e', '--ci-border': '#3f4744',
    '--ci-ink': '#c8cfc4', '--ci-ink-strong': '#e6ebe6', '--ci-ink-muted': '#8a938c', '--ci-ink-dim': '#7f8a7c',
    '--ci-ink-soft': '#9aa39b', '--ci-link': CI_PERIWINKLE, '--ci-label': '#b9a0e8', '--ci-flag': FLAG_INK, '--ci-hot': STAT_HOT,
    '--ci-verified': '#8fae7c', '--ci-status-ink': STATUS_INK_SOFT,
  },
  light: {
    '--ci-field': '#ffffff', '--ci-panel': '#ffffff', '--ci-line': '#e3e6e1', '--ci-border': '#c9cec8',
    '--ci-ink': '#1a1d1b', '--ci-ink-strong': '#0a0c0b', '--ci-ink-muted': '#343a37', '--ci-ink-dim': '#444b47',
    '--ci-ink-soft': '#343a37', '--ci-link': '#3f4aa8', '--ci-label': '#5b2a9e', '--ci-flag': '#8d5108', '--ci-hot': '#b3261e',
    '--ci-verified': '#3d6b2f', '--ci-status-ink': '#1a1d1b',
  },
};
// The camera survives a theme switch: switching remounts the map, and the new
// map opens where the old one was.
let savedCamera: { center: [number, number]; zoom: number; bearing: number; pitch: number } | null = null;

// --- Layer lens: colour per infrastructure kind (the `kind` key from /api/sites) ---
// Categorical — slots chosen for semantic fit (water reads blue, mine earth).
const KIND_COLORS: Record<string, string> = {
  data_centre: C_TEAL,
  mine: C_UMBER,
  refinery: C_ROSE,
  energy: C_OLIVE,
  water: C_PERI,
  policy: C_PURPLE,
  geopolitical: C_GREEN,
  other: C_NEUTRAL,
};
const KIND_LABELS: Record<string, string> = {
  data_centre: 'Data centre',
  mine: 'Mine',
  refinery: 'Refinery / processing',
  energy: 'Energy / grid',
  water: 'Water',
  policy: 'Policy',
  geopolitical: 'Geopolitical',
  other: 'Other',
};
const KIND_ORDER = ['data_centre', 'mine', 'refinery', 'energy', 'water', 'policy', 'geopolitical', 'other'];

// --- Ownership lens: colour per sovereignty key (the `sovereignty` key from /api/sites) ---
// Categorical.
const SOV_COLORS: Record<string, string> = {
  australian: C_GREEN,
  foreign: C_ROSE,
  jv: C_OLIVE,
  government: C_PERI,
  defence: C_PURPLE,
  other: C_NEUTRAL,
};
const SOV_LABELS: Record<string, string> = {
  australian: 'Australian-owned',
  foreign: 'Foreign-owned',
  jv: 'Joint venture',
  government: 'Government-owned',
  defence: 'AUKUS / defence',
  other: 'Other / policy',
};
const SOV_ORDER = ['australian', 'foreign', 'jv', 'government', 'defence', 'other'];

// --- Country lens: colour per owner-country key (the `ownershipCountryKey` from /api/sites) ---
// The ultimate-owner country: where the capital behind the site actually sits.
// Categorical.
const COUNTRY_COLORS: Record<string, string> = {
  au: C_GREEN,
  us: C_PERI,
  cn: C_ROSE,
  sg: C_TEAL,
  jp: C_PURPLE,
  ch: C_UMBER,
  other: C_NEUTRAL,
};
const COUNTRY_LABELS: Record<string, string> = {
  au: 'Australia',
  us: 'United States',
  cn: 'China',
  sg: 'Singapore',
  jp: 'Japan',
  ch: 'Switzerland',
  other: 'Other / unknown',
};
const COUNTRY_ORDER = ['au', 'us', 'cn', 'sg', 'jp', 'ch', 'other'];

// Flags for the lifecycle infographic — the ownership-transfer "flag flip".
const COUNTRY_FLAG: Record<string, string> = {
  au: '🇦🇺', us: '🇺🇸', cn: '🇨🇳', sg: '🇸🇬', jp: '🇯🇵', ch: '🇨🇭', other: '🌐',
};

// --- Capital lens: colour per owner-type key (the `ownerTypeKey` from /api/sites) ---
// The *structure* of the capital, not just its flag: who this kind of owner is.
// Categorical — exactly seven real buckets plus the no-data neutral, so this
// lens fits the slot set without folding anything into "Other".
const CAPITAL_COLORS: Record<string, string> = {
  hyperscaler: C_TEAL,
  infra_fund: C_UMBER,
  pension: C_PERI,
  swf: C_ROSE,
  listed: C_OLIVE,
  state: C_PURPLE,
  private: C_GREEN,
  other: C_NEUTRAL,
};
const CAPITAL_LABELS: Record<string, string> = {
  hyperscaler: 'Hyperscaler',
  infra_fund: 'Private equity / infra fund',
  pension: 'Pension / super',
  swf: 'Sovereign wealth fund',
  listed: 'Listed / REIT',
  state: 'State-owned',
  private: 'Private / founder',
  other: 'Other / unknown',
};
const CAPITAL_ORDER = ['hyperscaler', 'infra_fund', 'pension', 'swf', 'listed', 'state', 'private', 'other'];

// --- Water-risk lens: colour per water-risk key (the `waterRiskKey` from /api/sites) ---
// STATUS, not a neutral ramp. Water stress is severity, and severity has a
// learned vocabulary: red means in trouble. A single-hue blue ramp was
// internally consistent and said nothing — a bright blue "high" reads as more
// water, not as a problem. Red is available precisely because the contested
// overlay no longer uses it (status rings are neutral now), so the alarm
// meaning is free again.
//
// Only 8 of 91 sites read `high`, which is the sparse-alarm shape red is good
// at. Bright blue is the ideal state — closed-loop, drawing nothing potable.
// Steps are the documented status scale (critical / warning) plus that blue;
// they sit outside the categorical lightness band on purpose, so a status
// colour can never be mistaken for a lens category.
// Validated all-pairs on this surface: CVD ΔE 24.4, normal-vision ΔE 28.4.
const WATER_COLORS: Record<string, string> = {
  high: '#d03b3b',
  medium: '#fab219',
  low: '#4db8ff',
  na: C_NEUTRAL,
  other: C_NEUTRAL,
};
const WATER_LABELS: Record<string, string> = {
  high: 'High — potable stressed',
  medium: 'Medium — some pressure',
  // "Claimed" is load-bearing. 23 of 94 data centres carry this value, and only
  // 4 have any volume figure behind it; 20 are flagged in their own notes as
  // operator, vendor or marketing claims. High, by contrast, comes mostly from
  // exhibited EIS figures. Rendering both as plain findings would make the
  // evidence asymmetric in the direction that understates water risk.
  low: 'Low — closed-loop (claimed)',
  // 42 of the 44 sites carrying this value are data centres, which always draw
  // water — so this is "we haven't looked yet", not "doesn't apply". Labelling
  // it "Not applicable" overstated the coverage: it read as an assessed
  // negative when it is an absence of assessment.
  na: 'Not yet assessed',
  other: 'Unknown',
};
const WATER_ORDER = ['high', 'medium', 'low', 'na'];

// --- Energy lens: colour per energy source (the `energyKey` from /api/sites) ---
// As material as water for a data centre — power draw, grid strain, emissions.
// DIVERGING — renewable and fossil are opposite poles, not two points on one
// ramp, so they get different hues: yellow for renewable, burnt orange-brown for
// coal/gas, with grid-mixed as the dim middle. A single-hue ramp made this lens
// too subtle, and on a near-black field it would have forced one pole to recede.
// Both poles stay bright so either is easy to pick out; the middle is what
// recedes. `nuclear` is a category rather than a point on the scale, so it sits
// off-scale on a categorical slot; `unknown` is neutral.
const ENERGY_COLORS: Record<string, string> = {
  renewable_onsite: '#e5cc1c',
  renewable_contracted: '#b08e00',
  grid_mixed: '#6a5339',
  grid_fossil: '#ce6234',
  // The far end of the fossil pole: generation built for the site.
  gas_dedicated: '#e03a2a',
  nuclear: C_PURPLE,
  unknown: C_NEUTRAL,
};
const ENERGY_LABELS: Record<string, string> = {
  renewable_onsite: 'Renewable — on-site',
  renewable_contracted: 'Renewable — contracted',
  grid_mixed: 'Grid — mixed',
  grid_fossil: 'Grid — coal/gas heavy',
  gas_dedicated: 'Gas — dedicated or on-site',
  nuclear: 'Nuclear (proposed)',
  unknown: 'Unknown',
};
const ENERGY_ORDER = ['renewable_onsite', 'renewable_contracted', 'grid_mixed', 'grid_fossil', 'gas_dedicated', 'nuclear', 'unknown'];

// --- Register lens: colour per sovereignty register (the `register` key from /api/sites) ---
// Green = capability owned/built here, red = rented to offshore tenants. The thesis in colour.
// NOT CURRENTLY SHOWN. The Type lens is hidden: `operational` has no sites,
// `financial` has two, and `rented` — the one category carrying signal — is not
// coded consistently against the tenant field, so the lens taught readers more
// about the gaps than about the argument. The evidenced version of that claim is
// now the Named hyperscaler overlay. Kept here, with the Notion field untouched,
// so the lens can come back when coverage justifies it.
//
// DIVERGING — green = capability owned and built here, rose = capacity rented to
// offshore tenants. The thesis in colour, with both poles bright because both
// matter: productive is the argument's positive claim, not a low rung on a
// scale, so it must not recede. `financial` and `operational` are the middle
// ground, each leaning toward its own pole. Poles separate at ΔE 31.2 and every
// step clears 4:1 on the field.
const REGISTER_COLORS: Record<string, string> = {
  productive: '#4ac06c',
  operational: '#11957c',
  financial: '#ac5859',
  rented: '#ec6480',
  none: C_NEUTRAL,
};
const REGISTER_LABELS: Record<string, string> = {
  productive: 'Australian-owned',
  operational: 'Publicly run',
  financial: 'Part-owned by Australian public money (≥30%)',
  rented: 'Leased to overseas tech companies',
  none: 'Not coded',
};
const REGISTER_ORDER = ['productive', 'operational', 'financial', 'rented', 'none'];

// --- Pipeline stage: where a site sits in its build lifecycle (`status`) ---
// A FILTER, not a lens. Stage is orthogonal to every lens — you want to ask
// "which foreign-owned sites are under construction", which means stage narrows
// the set while the active lens still does the colouring. As a lens it would
// have competed for the one channel the lenses already use.
//
// The ramp below now only tints the filter chips, so the control reads in the
// same order as the pipeline: dim (earliest) to bright (operating).
// Keys mirror the tracker's own `status` wording; `unknown` is the 15 sites with
// no status recorded, held off the ramp in neutral so an absence never reads as
// an early stage.
const STAGE_COLORS: Record<string, string> = {
  Exploration: '#015e28',
  Feasibility: '#177739',
  'Application lodged': '#398e51',
  'Approved / permitted': '#55a769',
  'Under Construction': '#70c082',
  Producing: '#8bda9c',
  // Not proceeding: off the ramp, because the ramp runs toward operating and these
  // will not get there. One yellow for the whole not-proceeding group (Sarah's
  // choice, 12 Nov 2026): dark goldenrod, 6.0:1 on the dark field and 3.25:1 on
  // white, and at least ΔE 39 from every green on the ramp under deuteranopia
  // simulation. Shape carries it too: not-proceeding sites are a thin empty ring.
  Withdrawn: '#b8860b',
  Cancelled: '#b8860b',
  Refused: '#b8860b',
  'Approval revoked': '#b8860b',
  unknown: C_NEUTRAL,
};
const STAGE_LABELS: Record<string, string> = {
  Exploration: 'Exploration',
  Feasibility: 'Feasibility',
  'Application lodged': 'Application lodged',
  'Approved / permitted': 'Approved / permitted',
  'Under Construction': 'Under construction',
  Producing: 'Operating',
  Withdrawn: 'Withdrawn',
  Cancelled: 'Cancelled',
  Refused: 'Refused',
  'Approval revoked': 'Approval revoked',
  unknown: 'Stage not recorded',
};
// The headline cut: what is operating versus what is still in the planning and
// build pipeline. Named after what `status` literally records — "here" and
// "coming" read as before/after the AI boom, which the data does not support
// (only 3 of the 38 operating sites carry any date at all). Both lists derive
// from the same field the Stage filter uses, so the coarse and fine controls
// stay in step rather than being two sources of truth.
const HERE_STAGES = ['Producing'];
const COMING_STAGES = [
  'Under Construction', 'Approved / permitted', 'Application lodged',
  'Feasibility', 'Exploration',
];
// Projects that are not proceeding: they ended before they were built. Recorded as what happened, by
// whom: the developer withdrew an application, the developer dropped the
// project before any application was decided or withdrawn (Cancelled), the
// consent authority refused, or a granted
// approval was revoked. Why it ended (community opposition, policy change,
// finance) is not a status: opposition is read from Community Concern, so
// "not proceeding while contested" is the Not proceeding filter with the Contested overlay
// on, and the map never asserts a cause the record cannot show. These replace
// the old convention of clearing the status and marking the title [withdrawn],
// which drew a withdrawn site as "Stage not recorded".
const NOT_PROCEEDING_STAGES = ['Withdrawn', 'Cancelled', 'Refused', 'Approval revoked'];

const STAGE_ORDER = [
  'Exploration', 'Feasibility', 'Application lodged',
  'Approved / permitted', 'Under Construction', 'Producing',
  'Withdrawn', 'Cancelled', 'Refused', 'Approval revoked', 'unknown',
];

// --- Sovereign/super exposure lens: how much of a site is funded by Australian
// sovereign-wealth / super-fund capital (the `superExposureKey` from /api/sites).
// The activist question: is your retirement invested in the site you're fighting?
// Coloured by the *channel* through which Australian super/sovereign money
// touches the site — more telling than a single %, since exposure comes three ways.
// ORDINAL — one hue (teal), stepped by directness of exposure. Brightest is the
// most direct link (a >30% stake); `none` stays near-surface so the sites your
// super does touch are what the eye lands on.
const SUPER_COLORS: Record<string, string> = {
  operator: '#56d4d4',
  land: '#169696',
  via_manager: '#055959',
  none: '#3a3f3c',
};
const SUPER_LABELS: Record<string, string> = {
  operator: 'Direct stake (>30%)',
  land: 'Land owner',
  via_manager: 'Funded via third party',
  none: 'No known link',
};
const SUPER_ORDER = ['operator', 'land', 'via_manager', 'none'];

// Build a flattened ['key', '#colour', ..., fallback] list for a Mapbox `match`.
function matchList(colors: Record<string, string>, order: string[]): string[] {
  const out: string[] = [];
  for (const k of order) out.push(k, colors[k]);
  // Fallback for any value not in `order`. The register lens uses 'none' as its
  // catch-all rather than 'other', so fall through both to a hard default —
  // Mapbox rejects an `undefined` here ("'undefined' value invalid. Use null instead").
  out.push(colors.other ?? colors.none ?? C_NEUTRAL);
  return out;
}

// --- "Currently disclosed" lenses (water and energy) ---
// The water and energy lenses colour each data centre by what its planning
// record states, not by our rating of its risk. The rating mixed record
// figures, our inference and operator claims in one scale, and folded "the
// record says nothing" into the same grey as "nobody has looked". Leading with
// disclosure makes the absence visible, which is what the tracker measures.
// The risk rating and energy source stay in the popup as context.
//
// Status scale: blue = figure on the record (the good state), amber = not
// stated while still in assessment, red = approved or built with no figure on
// the record ("approved prior to disclosure"). Purple sits off-scale for a
// company or press figure that never entered the record. Grey = not checked.
// Validated 13 Dec 2026 (dataviz validate_palette.js, all pairs, dark #0a0c0b
// and light #ffffff): CVD worst ΔE 8.1 (purple↔deep blue, protan), normal-
// vision worst 15.9. Lightness-band and chroma-floor checks fail by design:
// this is a status scale, grey is meant to read neutral, and amber/blue sit
// bright like the water ramp. On the light map the bright blue and amber are
// under 3:1 against white; the dark edge on solid dots carries them.
const DISC_COLORS: Record<string, string> = {
  figure: '#4db8ff',
  // Part of the picture: a deeper, more saturated blue than a full figure, so
  // it reads as "something on the record, but not the number that matters".
  // (#2a6f99 was tried first and failed the normal-vision floor against grey.)
  partial: '#3b5fc0',
  claim: C_PURPLE,
  unstated: '#fab219',
  approved_unstated: '#d03b3b',
  unchecked: C_NEUTRAL,
  // Not a data centre: drawn faint, left out of the legend and the counts.
  na: 'rgba(127,138,124,0.3)',
  other: 'rgba(127,138,124,0.3)',
};
const DISC_LABELS_WATER: Record<string, string> = {
  figure: 'Water volume in planning record',
  partial: 'Cooling method or ratio only',
  claim: 'Company or press figure only',
  unstated: 'Not stated (in assessment)',
  approved_unstated: 'Approved without a figure',
  unchecked: 'Not yet checked',
};
const DISC_LABELS_ENERGY: Record<string, string> = {
  figure: 'Energy use (GWh) in planning record',
  partial: 'Capacity only (MW / MVA)',
  claim: 'Company or press figure only',
  unstated: 'Not stated (in assessment)',
  approved_unstated: 'Approved without a figure',
  unchecked: 'Not yet checked',
};
const DISC_ORDER = ['figure', 'partial', 'claim', 'unstated', 'approved_unstated', 'unchecked'];

type Lens = 'kind' | 'sovereignty' | 'country' | 'capital' | 'water' | 'energy' | 'waterRisk' | 'energySource' | 'register' | 'super';

// Colour expressions, one per lens. Switched at runtime via setPaintProperty.
const COLOR_EXPR: Record<Lens, mapboxgl.ExpressionSpecification> = {
  kind: ['match', ['get', 'kind'], ...matchList(KIND_COLORS, KIND_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  sovereignty: ['match', ['get', 'sovereignty'], ...matchList(SOV_COLORS, SOV_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  country: ['match', ['get', 'ownershipCountryKey'], ...matchList(COUNTRY_COLORS, COUNTRY_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  capital: ['match', ['get', 'ownerTypeKey'], ...matchList(CAPITAL_COLORS, CAPITAL_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  water: ['match', ['get', 'waterDiscKey'], ...matchList(DISC_COLORS, DISC_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  energy: ['match', ['get', 'energyDiscKey'], ...matchList(DISC_COLORS, DISC_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  waterRisk: ['match', ['get', 'waterRiskKey'], ...matchList(WATER_COLORS, WATER_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  energySource: ['match', ['get', 'energyKey'], ...matchList(ENERGY_COLORS, ENERGY_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  register: ['match', ['get', 'register'], ...matchList(REGISTER_COLORS, REGISTER_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
  super: ['match', ['get', 'exposureChannelKey'], ...matchList(SUPER_COLORS, SUPER_ORDER)] as unknown as mapboxgl.ExpressionSpecification,
};

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

export default function Map({ theme = 'dark', onToggleTheme }: { theme?: Theme; onToggleTheme?: () => void } = {}) {
  const LIGHT = theme === 'light';
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  // Which lens is active, and a ref so the (once-registered) popup handler can read it.
  const [lens, setLens] = useState<Lens>('kind');
  const lensRef = useRef<Lens>(lens);
  // Keys actually present in the live data, per lens, to drive the legend.
  const [kinds, setKinds] = useState<string[]>([]);
  const [sovs, setSovs] = useState<string[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [capitals, setCapitals] = useState<string[]>([]);
  const [waters, setWaters] = useState<string[]>([]);
  const [energies, setEnergies] = useState<string[]>([]);
  const [waterRisks, setWaterRisks] = useState<string[]>([]);
  const [energySources, setEnergySources] = useState<string[]>([]);
  const [regs, setRegs] = useState<string[]>([]);
  const [supers, setSupers] = useState<string[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  // How much of the map is sized on a real number vs no disclosed capacity.
  const [capCount, setCapCount] = useState<{ known: number; total: number }>({ known: 0, total: 0 });
  // Sites per legend key, per lens, so each legend line says how much of the
  // map it covers. Without counts a reader cannot see that grey ("not yet
  // assessed") is most of the water and energy lenses.
  const [concernTally, setConcernTally] = useState({ waterConcern: 0, energyConcern: 0 });
  const [legendCounts, setLegendCounts] = useState<Partial<Record<Lens, Record<string, number>>>>({});
  // Stages currently included. Empty set means no filter (show everything),
  // which is also the initial state — the map should open unfiltered.
  const [stageFilter, setStageFilter] = useState<Set<string>>(new Set());
  // Collapsed by default: seven chips is a lot of column for a control that is
  // only reached for occasionally.
  const [stageOpen, setStageOpen] = useState(false);
  // Governance flags: analyst findings about how an approval was handled.
  // Selecting one or more filters the map to sites carrying any of them.
  const [flagFilter, setFlagFilter] = useState<Set<string>>(new Set());
  const [flagsOpen, setFlagsOpen] = useState(false);
  // Flags actually present in the live data, so the control never offers a
  // filter that would empty the map.
  const [flags, setFlags] = useState<string[]>([]);
  // One section open at a time; null means the rail is fully collapsed.
  const [openSection, setOpenSection] = useState<string | null>(null);
  // Phone only: the control stack collapses so the map is what you see first.
  // On desktop CSS keeps the stack visible regardless of this flag.
  const [chromeOpen, setChromeOpen] = useState(false);
  // Props for one rail row: open state plus whether the section currently holds
  // the active lens or a live toggle, so a collapsed rail still shows where the
  // map's state lives.
  const sectionProps = (id: string, active: boolean) => ({
    open: openSection === id,
    active,
    onToggle: () => setOpenSection((cur) => (cur === id ? null : id)),
  });
  // Highlight overlays: contested + state-fast-tracked sites (toggles).
  const [showContested, setShowContested] = useState(false);
  const [showFastTracked, setShowFastTracked] = useState(false);
  // Supply-chain mode: illustrative rare-earth flows to offshore separation.
  const [showSupplyChain, setShowSupplyChain] = useState(false);
  const [siteCount, setSiteCount] = useState<number | null>(null);
  // Timeline: a month-by-month slider. A site appears when it first entered
  // the public record (or, until that is filled, its earliest other date); it
  // turns solid at its approval date; the contested ring appears at its first
  // dated contest. Sites with no date stay visible in grey.
  const [timelineOn, setTimelineOn] = useState(false);
  // Story layer: personal stories from public submissions, placed by locality (never an address).
  const [storiesOn, setStoriesOn] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('stories') === '1');
  const storiesRef = useRef(storiesOn);
  const meMarker = useRef<mapboxgl.Marker | null>(null);
  // Near me: the loaded sites, a way to open a site's card from outside a map
  // click, and the nearest few to the reader (computed on the device).
  const sitesData = useRef<GeoJSON.Feature[]>([]);
  const showSiteRef = useRef<((f: GeoJSON.Feature) => void) | null>(null);
  const [nearby, setNearby] = useState<{ name: string; status: string; km: number; f: GeoJSON.Feature }[] | null>(null);
  const [tlMonths, setTlMonths] = useState<string[]>([]);
  const [tlIdx, setTlIdx] = useState(0);
  const [tlPlaying, setTlPlaying] = useState(false);
  const tlData = useRef<{ t0: number; tA: number; tC: number }[]>([]);
  const corePaint = useRef<Record<string, unknown>>({});
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  // Sites where a platform company is actually named as a tenant.
  const [showNamedPlatform, setShowNamedPlatform] = useState(false);
  // Which named view is active, mirrored into ?view= so it can be shared.
  const [view, setView] = useState<string>(DEFAULT_VIEW);
  // The Mapbox token may not be inlined at build time on this stack, so fetch it
  // at runtime from /api/config before initialising the map.
  const [tokenReady, setTokenReady] = useState<boolean>(!!mapboxgl.accessToken);

  useEffect(() => {
    if (mapboxgl.accessToken) { setTokenReady(true); return; }
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        const token = (c as { mapboxToken?: string } | null)?.mapboxToken;
        if (token) mapboxgl.accessToken = token;
      })
      .catch(() => {})
      .finally(() => setTokenReady(true));
  }, []);

  useEffect(() => {
    if (!tokenReady) return;
    if (map.current || !mapContainer.current) return;

    // Honour ?view= on first paint, so a shared link opens on its city rather
    // than flying there after the national view has already rendered.
    const initial = CITY_VIEWS[viewFromUrl()];

    const m = new mapboxgl.Map({
      container: mapContainer.current,
      style: LIGHT ? 'mapbox://styles/mapbox/light-v11' : 'mapbox://styles/mapbox/dark-v11',
      center: savedCamera?.center ?? initial.center,
      zoom: savedCamera?.zoom ?? initial.zoom,
      bearing: savedCamera?.bearing ?? 0,
      pitch: savedCamera?.pitch ?? 0,
    });
    // On a phone the national view at zoom 3.5 cuts off both coasts; fit the
    // continent between the title bar and the bottom sheet instead.
    if (!savedCamera && initial === CITY_VIEWS.au && isPhone()) fitAustralia(m, 0);
    m.on('moveend', () => {
      const c = m.getCenter();
      savedCamera = { center: [c.lng, c.lat], zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() };
    });

    // Zoom in/out and a compass. The map previously had no zoom affordance at
    // all — scroll/pinch only, which is undiscoverable on a shared link and
    // unusable when presenting from a trackpad.
    m.addControl(new mapboxgl.NavigationControl({ visualizePitch: false }), 'top-right');

    // Lift the basemap's geography without lifting its field. Roads, coastline
    // and place labels in dark-v11 are heavily muted, which reads as murky when
    // someone is trying to find their own suburb — but the near-black field is
    // load-bearing: every dot colour and both ordinal ramps were validated
    // against #0a0c0b, so brightening the background would invalidate them.
    // This lightens line and label layers only. BASEMAP_LIFT is the one dial:
    // 0 = untouched, 1 = white. Our own layers are skipped by id.
    const BASEMAP_LIFT = 0.34;
    const lighten = (hex: string, amount: number) => {
      const m2 = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
      if (!m2) return null;
      const n = parseInt(m2[1], 16);
      const mix = (c: number) => Math.round(c + (255 - c) * amount);
      return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255]
        .map((c) => mix(c).toString(16).padStart(2, '0'))
        .join('')}`;
    };
    const liftBasemap = () => {
      for (const layer of m.getStyle()?.layers ?? []) {
        if (layer.id.startsWith('sites-') || layer.id.startsWith('supply-')) continue;
        const props = layer.type === 'line' ? ['line-color']
          : layer.type === 'symbol' ? ['text-color']
          : [];
        // Mapbox types these per-layer-type; we are walking layers generically,
        // so the property name is only known at runtime.
        const getPaint = m.getPaintProperty.bind(m) as (id: string, name: string) => unknown;
        const setPaint = m.setPaintProperty.bind(m) as (id: string, name: string, value: unknown) => void;
        for (const prop of props) {
          try {
            const cur = getPaint(layer.id, prop);
            if (typeof cur !== 'string') continue;
            const next = lighten(cur, BASEMAP_LIFT);
            if (next) setPaint(layer.id, prop, next);
          } catch {
            // Layer does not carry this property — skip it rather than bail.
          }
        }
      }
    };

    m.on('load', async () => {
      // The lift exists for the dark basemap's muted labels; light-v11 needs none.
      if (!LIGHT) liftBasemap();
      // Pull the live GeoJSON from the Notion-backed API route.
      let data: GeoJSON.FeatureCollection = EMPTY;
      try {
        const res = await fetch('/api/sites');
        if (res.ok) data = await res.json();
      } catch {
        // Leave the map empty on failure rather than crashing.
      }
      setSiteCount((data.features ?? []).length);
      sitesData.current = (data.features ?? []).filter((f) => f.geometry?.type === 'Point');
      const stamp = (data as unknown as { updatedAt?: string }).updatedAt;
      if (stamp) setUpdatedAt(stamp.slice(0, 10));

      // Derive `namedPlatform`: does the tracker name an AI model or company as a
      // user of this site? The `tenants` field lists things like "OpenAI (GPT)"
      // and "Anthropic (Claude)" — who runs on the compute, not who leases floor
      // space, which is why "user" is the accurate word rather than "tenant".
      // "Multiple / colocation" and "Unknown" name nobody, and a government user
      // is not a hyperscaler, so neither counts. Derived here rather than read
      // from `register`, whose values do not track the tenant field consistently.
      for (const feat of data.features ?? []) {
        const raw = String((feat.properties as Record<string, unknown>)?.tenants ?? '');
        const named = raw
          .split(',')
          .map((t) => t.trim())
          .filter((t) => t && !/^(multiple\s*\/?\s*colocation|unknown|australian government)$/i.test(t));
        (feat.properties as Record<string, unknown>).namedPlatform = named.length > 0;

        // Stage key: the tracker's `status`, or an explicit `unknown` so sites
        // with no recorded stage are visible as an absence rather than silently
        // taking the match fallback.
        const st = String((feat.properties as Record<string, unknown>)?.status ?? '').trim();
        (feat.properties as Record<string, unknown>).stageKey = st in STAGE_COLORS ? st : 'unknown';

        // Timeline dates as UTC milliseconds, -1 when the record has none.
        const P = feat.properties as Record<string, unknown>;
        const ms = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) ? Date.parse(v.slice(0, 10) + 'T00:00:00Z') : -1);
        // The clock is when the site first entered the public record. Where that
        // is not yet filled, fall back to the earliest other date on the row.
        const dated = [ms(P.firstPublic), ms(P.announcementDate), ms(P.approvalDate), ms(P.firstContest)].filter((t) => t >= 0);
        P.t0 = ms(P.firstPublic) >= 0 ? ms(P.firstPublic) : dated.length ? Math.min(...dated) : -1;
        P.tA = ms(P.approvalDate);
        P.tC = ms(P.firstContest);
      }
      tlData.current = (data.features ?? []).map((f) => {
        const P = f.properties as Record<string, number>;
        return { t0: P.t0, tA: P.tA, tC: P.tC };
      });
      const firsts = tlData.current.map((d) => d.t0).filter((t) => t >= 0);
      if (firsts.length) {
        // The slider opens in January 2025, Sarah's chosen start for the AI
        // sovereignty build-out. Sites dated earlier are already on the map at
        // the first frame, so nothing is dropped.
        const start = new Date(Math.max(Date.UTC(2025, 0, 1), Math.min(...firsts)));
        const now = new Date();
        const months: string[] = [];
        let y = start.getUTCFullYear();
        let mo = 0;
        while (y < now.getUTCFullYear() || (y === now.getUTCFullYear() && mo <= now.getUTCMonth())) {
          months.push(`${y}-${String(mo + 1).padStart(2, '0')}`);
          mo += 1;
          if (mo === 12) { mo = 0; y += 1; }
        }
        setTlMonths(months);
        setTlIdx(months.length - 1);
      }

      // Drive each legend from the keys present in the data, in canonical order.
      const kindSet = new Set(data.features.map((f) => (f.properties?.kind as string) ?? 'other'));
      const sovSet = new Set(data.features.map((f) => (f.properties?.sovereignty as string) ?? 'other'));
      const countrySet = new Set(data.features.map((f) => (f.properties?.ownershipCountryKey as string) ?? 'other'));
      const capitalSet = new Set(data.features.map((f) => (f.properties?.ownerTypeKey as string) ?? 'other'));
      const waterSet = new Set(data.features.map((f) => (f.properties?.waterDiscKey as string) ?? 'na'));
      const energySet = new Set(data.features.map((f) => (f.properties?.energyDiscKey as string) ?? 'na'));
      const registerSet = new Set(data.features.map((f) => (f.properties?.register as string) ?? 'none'));
      const superSet = new Set(data.features.map((f) => (f.properties?.exposureChannelKey as string) ?? 'none'));
      const stageSet = new Set(data.features.map((f) => (f.properties?.stageKey as string) ?? 'unknown'));
      setKinds(KIND_ORDER.filter((k) => kindSet.has(k)));
      setSovs(SOV_ORDER.filter((k) => sovSet.has(k)));
      setCountries(COUNTRY_ORDER.filter((k) => countrySet.has(k)));
      setCapitals(CAPITAL_ORDER.filter((k) => capitalSet.has(k)));
      setWaters(DISC_ORDER.filter((k) => waterSet.has(k)));
      setEnergies(DISC_ORDER.filter((k) => energySet.has(k)));
      const waterRiskSet = new Set(data.features.map((f) => (f.properties?.waterRiskKey as string) ?? 'na'));
      const energySourceSet = new Set(data.features.map((f) => (f.properties?.energyKey as string) ?? 'unknown'));
      setWaterRisks(WATER_ORDER.filter((k) => waterRiskSet.has(k)));
      setEnergySources(ENERGY_ORDER.filter((k) => energySourceSet.has(k)));
      setRegs(REGISTER_ORDER.filter((k) => registerSet.has(k)));
      setSupers(SUPER_ORDER.filter((k) => superSet.has(k)));
      setStages(STAGE_ORDER.filter((k) => stageSet.has(k)));
      setCapCount({
        known: data.features.filter((f) => typeof f.properties?.capacity === 'number').length,
        total: data.features.length,
      });
      const tally = (prop: string, fallback: string) => {
        const c: Record<string, number> = {};
        for (const f of data.features) {
          const k = (f.properties?.[prop] as string) ?? fallback;
          c[k] = (c[k] ?? 0) + 1;
        }
        return c;
      };
      setConcernTally({
        waterConcern: data.features.filter((f) => f.properties?.waterConcern === true).length,
        energyConcern: data.features.filter((f) => f.properties?.energyConcern === true).length,
      });
      setLegendCounts({
        kind: tally('kind', 'other'),
        sovereignty: tally('sovereignty', 'other'),
        country: tally('ownershipCountryKey', 'other'),
        capital: tally('ownerTypeKey', 'other'),
        water: tally('waterDiscKey', 'na'),
        energy: tally('energyDiscKey', 'na'),
        waterRisk: tally('waterRiskKey', 'na'),
        energySource: tally('energyKey', 'unknown'),
        register: tally('register', 'none'),
        super: tally('exposureChannelKey', 'none'),
      });
      const flagSet = new Set<string>();
      for (const f of data.features) {
        for (const g of String(f.properties?.governanceFlags ?? '').split(',')) {
          const t = g.trim();
          if (t) flagSet.add(t);
        }
      }
      setFlags([...flagSet].sort());

      m.addSource('sites', { type: 'geojson', data });

      const color = COLOR_EXPR[lensRef.current];

      // Radius carries disclosed capacity (MW) — so it must not invent one.
      // Most tracked sites have no MW figure in any public record (that absence
      // is the disclosure finding), and the previous `coalesce(capacity, 30)`
      // drew every one of them at the size of a real 30MW site. Undisclosed now
      // gets its own fixed, deliberately small radius, and the scale runs on to
      // 1200MW so the gigawatt campuses stop clamping to the same dot as 400MW.
      //
      // The radii below are full (street-level) sizes. Fixed pixel radii meant
      // the national view drew Sydney's and Melbourne's clusters as one fused
      // blob — the density of the build-out hid the sites themselves. So every
      // layer scales with zoom: about a third at the national view, two-thirds
      // at the metro views, full size only at street level. All layers share
      // the factor, so ring order (core < contested < fast-tracked) holds.
      const capValue = ['coalesce', ['get', 'capacity'], -1] as unknown as mapboxgl.ExpressionSpecification;
      const capKnown = ['>', capValue, -1] as unknown as mapboxgl.ExpressionSpecification;
      const radius = (unknown: number, r30: number, r400: number, r1200: number) => {
        const base = [
          'case',
          capKnown,
          ['interpolate', ['linear'], capValue, 30, r30, 400, r400, 1200, r1200],
          unknown,
        ];
        return [
          'interpolate', ['linear'], ['zoom'],
          3, ['*', 0.35, base],
          6, ['*', 0.55, base],
          9, ['*', 0.65, base],
          11, ['*', 0.85, base],
          13, base,
        ] as unknown as mapboxgl.ExpressionSpecification;
      };

      // Sites not proceeding are a faint outline: empty middle, thin dim ring, no
      // pulse. Still on the map, so the record of what did not proceed stays
      // visible, but they no longer read as something coming.
      const isNotProceeding = ['in', ['get', 'stageKey'], ['literal', NOT_PROCEEDING_STAGES]];

      // Timeline only: sites with no date on the record stay on the map in grey,
      // so the slider never makes the build-out look smaller than it is.
      m.addLayer({
        id: 'sites-undated',
        type: 'circle',
        source: 'sites',
        filter: ['==', ['get', 't0'], -1] as unknown as mapboxgl.FilterSpecification,
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': radius(4, 6, 12, 16),
          'circle-color': LIGHT ? '#9aa39b' : '#5f6a64',
          'circle-opacity': 0.5,
        },
      });

      // Outer pulse ring
      m.addLayer({
        id: 'sites-pulse',
        type: 'circle',
        source: 'sites',
        paint: {
          'circle-radius': radius(9, 13, 30, 41),
          'circle-color': color,
          'circle-opacity': ['case', isNotProceeding, 0, 0.08] as unknown as mapboxgl.ExpressionSpecification,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': color,
          'circle-stroke-opacity': ['case', isNotProceeding, 0, 0.45] as unknown as mapboxgl.ExpressionSpecification,
        },
      });

      // Inner node. Operating sites are solid; sites still in the planning and
      // build pipeline are drawn hollow — a ring in the lens colour with an
      // almost-empty middle. That way both are on screen at once and the
      // difference is legible without spending the colour channel, which the
      // active lens already owns. Sites with no recorded stage sit between the
      // two, dimmed, so an absence never passes as either.
      const isOperating = ['==', ['get', 'stageKey'], 'Producing'];
      const isPipeline = ['in', ['get', 'stageKey'], ['literal', COMING_STAGES]];
      // Light view only: a faint dark ring under each hollow ring. Eight lens
      // colours (the pale greens, yellow, light blues) are under 3:1 on white;
      // solid dots get their edge from the core layer's stroke, and this gives
      // hollow rings the same.
      if (LIGHT) {
        m.addLayer({
          id: 'sites-edge',
          type: 'circle',
          source: 'sites',
          paint: {
            'circle-radius': radius(5, 8, 20, 27),
            'circle-opacity': 0,
            'circle-stroke-width': 3.5,
            'circle-stroke-color': '#2b312e',
            'circle-stroke-opacity': ['case', isPipeline, 0.5, isNotProceeding, 0.5, 0] as unknown as mapboxgl.ExpressionSpecification,
          },
        });
      }
      m.addLayer({
        id: 'sites-core',
        type: 'circle',
        source: 'sites',
        paint: {
          'circle-radius': radius(5, 8, 20, 27),
          'circle-color': color,
          'circle-opacity': ['case', isOperating, 0.9, isPipeline, 0.12, isNotProceeding, 0, 0.4] as unknown as mapboxgl.ExpressionSpecification,
          // A sharp edge reads as "outline"; the glow is what makes a dot look solid.
          'circle-blur': ['case', isPipeline, 0, isNotProceeding, 0, LIGHT ? 0 : 0.3] as unknown as mapboxgl.ExpressionSpecification,
          'circle-stroke-width': ['case', isPipeline, 2, isNotProceeding, 1.5, LIGHT ? 0.75 : 0] as unknown as mapboxgl.ExpressionSpecification,
          // Light view: solid dots get a thin dark edge; rings keep the lens colour.
          'circle-stroke-color': (LIGHT ? ['case', isPipeline, color, isNotProceeding, color, '#2b312e'] : color) as unknown as mapboxgl.ExpressionSpecification,
          'circle-stroke-opacity': ['case', isNotProceeding, 0.7, 0.95] as unknown as mapboxgl.ExpressionSpecification,
        },
      });

      // Highlight overlay: contested sites. Reserved status ink, never a lens
      // hue — this ring overlays whichever lens is active, so a hue here would
      // collide with the fills (it used to be the same red as several
      // categories). Distinguished from fast-tracked by radius and weight.
      m.addLayer({
        id: 'sites-contested',
        type: 'circle',
        source: 'sites',
        filter: ['==', ['get', 'contested'], true] as unknown as mapboxgl.FilterSpecification,
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': radius(8, 12, 28, 38),
          'circle-opacity': 0,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': STATUS_CONTESTED,
          'circle-stroke-opacity': 0.95,
        },
      });

      // Highlight overlay: state-fast-tracked sites. Also reserved status ink.
      // Drawn as a DOUBLE ring (two concentric circles) against contested's
      // single one: with both statuses neutral so neither collides with the lens
      // fills, ring *count* is what tells them apart — and the two overlays are
      // often on together, which is the point of the map. Both rings sit outside
      // contested's radius so a site carrying both reads as one bright inner
      // ring plus two softer outer ones.
      for (const [id, rU, r0, r1, r2] of [
        ['sites-fasttracked', 11, 15, 32, 43],
        ['sites-fasttracked-outer', 14, 19, 37, 49],
      ] as const) {
        m.addLayer({
          id,
          type: 'circle',
          source: 'sites',
          filter: ['==', ['get', 'fastTracked'], true] as unknown as mapboxgl.FilterSpecification,
          layout: { visibility: 'none' },
          paint: {
            'circle-radius': radius(rU, r0, r1, r2),
            'circle-opacity': 0,
            'circle-stroke-width': 1.5,
            'circle-stroke-color': LIGHT ? '#2b312e' : STATUS_INK_SOFT,
            'circle-stroke-opacity': 0.9,
          },
        });
      }

      // Highlight overlay: a platform company is actually named as a tenant.
      // Filtered on the derived `namedPlatform` flag rather than on `register`,
      // because the register value did not follow the tenant data consistently —
      // this marks only what the tracker can evidence.
      //
      // Drawn as a filled centre pip rather than another ring: contested and
      // fast-tracked already use one and two rings, and a third would be
      // unreadable. A pip is a different channel, so all three can be on at once.
      // Soft halo behind the pip — same hue, blurred — so the marked sites glow
      // slightly at metro zoom without claiming another geometry channel.
      m.addLayer({
        id: 'sites-named-platform-halo',
        type: 'circle',
        source: 'sites',
        filter: ['==', ['get', 'namedPlatform'], true] as unknown as mapboxgl.FilterSpecification,
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': radius(5, 7, 13, 17),
          'circle-color': OVERLAY_PIP,
          'circle-opacity': 0.3,
          'circle-blur': 1,
        },
      });
      m.addLayer({
        id: 'sites-named-platform',
        type: 'circle',
        source: 'sites',
        filter: ['==', ['get', 'namedPlatform'], true] as unknown as mapboxgl.FilterSpecification,
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': radius(2.5, 3, 6.5, 8.5),
          'circle-color': OVERLAY_PIP,
          'circle-opacity': 0.95,
          'circle-stroke-width': 1.75,
          'circle-stroke-color': LIGHT ? '#ffffff' : '#0a0c0b',
          'circle-stroke-opacity': 0.8,
        },
      });

      // --- Supply-chain mode (illustrative): where Australian AI compute's inputs sit ---
      // Australia mines the raw inputs and hosts the buildings, but the three things
      // that actually make compute — chips (Taiwan), servers/hardware (China), and
      // rare-earth separation & magnets (China) — are all offshore. Lines carry each
      // dependency out; domestic processors (green rings) are the "closing the loop".
      const OFFSHORE_NODES = [
        { dep: 'rare_earth', label: 'Rare-earth separation (China) — contested', lng: 108, lat: 34, color: C_ROSE },
        { dep: 'malaysia', label: 'Lynas separation (Malaysia · non-China)', lng: 103.3, lat: 3.8, color: C_OLIVE },
        { dep: 'chips', label: 'AI chips (Taiwan · TSMC)', lng: 121, lat: 23.8, color: C_TEAL },
        { dep: 'hardware', label: 'Servers & hardware (China)', lng: 114, lat: 22.5, color: C_UMBER },
      ];
      const nodeOf = (dep: string) => OFFSHORE_NODES.find((n) => n.dep === dep)!;
      // Rare-earth routing is per-mine, not a blanket "→ China". Lynas separates in
      // Malaysia (non-China); Browns Range is the contested China link (FIRB forced
      // the Chinese stake to divest); Arafura and others process onshore, so no
      // offshore line. Larvotto is antimony, not rare earths — excluded here.
      const reeRoute = (name: string): string | null => {
        if (name.includes('Browns Range')) return 'rare_earth';
        if (name.includes('Mt Weld')) return 'malaysia';
        return null;
      };
      const lineFeatures: GeoJSON.Feature[] = [];
      for (const f of data.features) {
        if (f.geometry?.type !== 'Point') continue;
        const from = (f.geometry as GeoJSON.Point).coordinates;
        const name = (f.properties?.name as string) ?? '';
        const link = (dep: string) => {
          const n = nodeOf(dep);
          lineFeatures.push({
            type: 'Feature', properties: { dep },
            geometry: { type: 'LineString', coordinates: [from, [n.lng, n.lat]] },
          });
        };
        if (f.properties?.kind === 'mine') { const r = reeRoute(name); if (r) link(r); }
        if (f.properties?.kind === 'data_centre') { link('chips'); link('hardware'); }
      }
      m.addSource('supply-lines', { type: 'geojson', data: { type: 'FeatureCollection', features: lineFeatures } });
      m.addSource('supply-offshore', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: OFFSHORE_NODES.map((n) => ({
            type: 'Feature' as const,
            properties: { label: n.label, color: n.color },
            geometry: { type: 'Point' as const, coordinates: [n.lng, n.lat] },
          })),
        },
      });
      const depColor = ['match', ['get', 'dep'], 'rare_earth', C_ROSE, 'malaysia', C_OLIVE, 'chips', C_TEAL, 'hardware', C_UMBER, C_ROSE] as unknown as mapboxgl.ExpressionSpecification;
      m.addLayer({
        id: 'supply-lines', type: 'line', source: 'supply-lines',
        layout: { visibility: 'none', 'line-cap': 'round' },
        paint: { 'line-color': depColor, 'line-width': 0.8, 'line-opacity': 0.35, 'line-dasharray': [2, 2] },
      });
      m.addLayer({
        id: 'supply-domestic', type: 'circle', source: 'sites',
        filter: ['==', ['get', 'kind'], 'refinery'] as unknown as mapboxgl.FilterSpecification,
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': 15, 'circle-color': C_GREEN, 'circle-opacity': 0,
          'circle-stroke-width': 2, 'circle-stroke-color': C_GREEN, 'circle-stroke-opacity': 0.9,
        },
      });
      m.addLayer({
        id: 'supply-offshore-core', type: 'circle', source: 'supply-offshore',
        layout: { visibility: 'none' },
        paint: { 'circle-radius': 10, 'circle-color': ['get', 'color'] as unknown as mapboxgl.ExpressionSpecification, 'circle-opacity': 0.85, 'circle-blur': 0.3 },
      });
      m.addLayer({
        id: 'supply-offshore-label', type: 'symbol', source: 'supply-offshore',
        layout: {
          visibility: 'none',
          'text-field': ['get', 'label'] as unknown as mapboxgl.ExpressionSpecification,
          'text-size': 10, 'text-offset': [0, 1.4], 'text-anchor': 'top',
          'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Regular'],
        },
        paint: { 'text-color': LIGHT ? '#0a0c0b' : '#e6ebe6', 'text-halo-color': LIGHT ? '#ffffff' : '#0a0c0b', 'text-halo-width': 1.2 },
      });

      // Story layer. Each dot is one person's account from a public submission,
      // placed at the town or district they describe, spread slightly so dots at
      // one locality do not overlap. Hidden until the Stories button is pressed.
      m.addSource('stories', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: storiesData.stories.map((st) => ({
            type: 'Feature' as const,
            geometry: { type: 'Point' as const, coordinates: [st.lng, st.lat] },
            properties: st,
          })),
        },
      });
      m.addLayer({
        id: 'stories-glow',
        type: 'circle',
        source: 'stories',
        layout: { visibility: storiesRef.current ? 'visible' : 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 7, 8, 12, 11, 16],
          'circle-color': LIGHT ? '#d4618f' : '#f28db2',
          'circle-opacity': LIGHT ? 0.28 : 0.35,
          'circle-blur': 1,
        },
      });
      m.addLayer({
        id: 'stories',
        type: 'circle',
        source: 'stories',
        layout: { visibility: storiesRef.current ? 'visible' : 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3, 6, 3.5, 8, 6, 11, 8],
          'circle-color': LIGHT ? '#b0436e' : '#f28db2',
          'circle-opacity': 0.95,
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 0.75, 8, 1.25],
          'circle-stroke-color': LIGHT ? '#ffffff' : '#0a0c0b',
        },
      });
      // A quotation mark on each story dot, so stories read as people's words
      // and cannot be mistaken for a site.
      m.addLayer({
        id: 'stories-mark',
        type: 'symbol',
        source: 'stories',
        minzoom: 6.5,
        layout: {
          visibility: storiesRef.current ? 'visible' : 'none',
          'text-field': '\u201C',
          'text-font': ['DIN Offc Pro Bold', 'Arial Unicode MS Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 6.5, 0, 7, 11, 11, 15],
          'text-offset': [0, 0.28],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': LIGHT ? '#ffffff' : '#0a0c0b' },
      });
      m.on('click', 'stories', (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = f.properties as Record<string, string>;
        const esc = (x: string) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
        const accent = LIGHT ? '#b0436e' : '#f28db2';
        new mapboxgl.Popup({ closeButton: false, className: 'sovereignty-popup', maxWidth: '280px' })
          .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
          .setHTML(
            '<div style="background:var(--ci-field);border:1px solid ' + accent + ';border-radius:12px;padding:10px 13px;font-family:var(--font-fira),system-ui,sans-serif;color:var(--ci-ink);">' +
            '<div style="font-size:9.5px;letter-spacing:0.14em;text-transform:uppercase;color:var(--ci-ink-dim);margin-bottom:5px;">Story · ' + esc(p.locality) + '</div>' +
            '<div style="font-size:12px;line-height:1.42;margin-bottom:7px;">\u201C' + esc(p.quote) + '\u201D</div>' +
            '<div style="font-size:11px;color:var(--ci-ink-strong);margin-bottom:3px;">' + esc(p.name) + '</div>' +
            '<div style="font-size:10px;line-height:1.35;color:var(--ci-ink-dim);">' + esc(p.siteShort) + ' · ' + esc(p.band) +
            ' · <a href="' + esc(p.link) + '" target="_blank" rel="noreferrer" style="color:' + (LIGHT ? 'var(--ci-link)' : accent) + ';text-decoration:none;">submission \u2197</a></div>' +
            '</div>',
          )
          .addTo(m);
      });
      m.on('mouseenter', 'stories', () => { m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', 'stories', () => { m.getCanvas().style.cursor = ''; });

      // Popup on click
      const showSite = (feature: GeoJSON.Feature) => {
        const p = feature.properties as Record<string, string>;
        // Accent the popup with the active lens colour.
        const lensNow = lensRef.current;
        const colorByLens: Record<Lens, string> = {
          kind: KIND_COLORS[p.kind] ?? KIND_COLORS.other,
          sovereignty: SOV_COLORS[p.sovereignty] ?? SOV_COLORS.other,
          country: COUNTRY_COLORS[p.ownershipCountryKey] ?? COUNTRY_COLORS.other,
          capital: CAPITAL_COLORS[p.ownerTypeKey] ?? CAPITAL_COLORS.other,
          water: DISC_COLORS[p.waterDiscKey] ?? DISC_COLORS.other,
          energy: DISC_COLORS[p.energyDiscKey] ?? DISC_COLORS.other,
          waterRisk: WATER_COLORS[p.waterRiskKey] ?? WATER_COLORS.other,
          energySource: ENERGY_COLORS[p.energyKey] ?? ENERGY_COLORS.unknown,
          register: REGISTER_COLORS[p.register] ?? REGISTER_COLORS.none,
          super: SUPER_COLORS[p.exposureChannelKey] ?? SUPER_COLORS.none,
        };
        const color = colorByLens[lensNow];
        const coords = (feature.geometry as GeoJSON.Point).coordinates as [number, number];

        const sovereignty = p.sovereigntyLabel || '';
        // Short by default: the facts most readers want, one line each.
        // Everything else sits behind a "More about this site" toggle, so
        // nothing is lost but the popup fits on a laptop screen.
        const isDC = p.kind === 'data_centre';
        // Drop bracketed qualifiers in the summary; the full text is in "More".
        const short = (v: string) => String(v).replace(/\s*\([^)]*\)/g, '').trim();
        const area = Number(p.siteArea) > 0
          ? Number(p.siteArea).toLocaleString('en-AU') + ' ha' +
            (p.areaSource && /company|news|press/i.test(p.areaSource) ? ' (company or press)' : '')
          : '';
        const owner = p.ultimateOwner || p.parent;
        const summary = [
          (p.status || p.capacity) &&
            row('Status', [p.status, p.capacity && p.capacity + ' MW'].filter(Boolean).join(' · ')),
          p.operator && row('Operator', short(p.operator)),
          owner && row('Owner', short(owner) + (p.ownershipCountry ? ' · ' + short(p.ownershipCountry) : '')),
          (p.pathway || p.publicNotice) &&
            row('Pathway', [p.pathway, p.publicNotice].filter(Boolean).join(' · ')),
          flagsHtml(p.governanceFlags),
          isDC && row('Water disclosed', DISC_LABELS_WATER[p.waterDiscKey] ?? 'Not yet checked'),
          isDC && row('Energy disclosed', DISC_LABELS_ENERGY[p.energyDiscKey] ?? 'Not yet checked'),
          p.concernGrounds &&
            row('Concerns raised', String(p.concernGrounds).split(', ').slice(0, 2).map((g) => g.replace(/\s*\(\d+\)$/, '')).join(', ')),
        ].filter(Boolean).join('');
        const more = [
          p.operator && p.operator !== short(p.operator) && row('Operator', p.operator),
          p.parent && row('Parent', p.parent),
          p.ultimateOwner && row('Ultimate owner', p.ultimateOwner),
          p.ownerType && row('Owner type', p.ownerType),
          p.ownershipCountry && p.ownershipCountry !== short(p.ownershipCountry) && row('Owner country', p.ownershipCountry),
          (p.exposureChannelKey && p.exposureChannelKey !== 'none')
            ? row('Super exposure', (SUPER_LABELS[p.exposureChannelKey] ?? '') +
                (Number(p.superExposure) > 0 ? ' · ' + Math.round(Number(p.superExposure) * 100) + '%' : ''))
            : '',
          p.registers && row('Register', p.registers),
          p.tenants && row('Serves', p.tenants),
          area && row('Site area', area),
          p.waterRisk && row('Water stress', p.waterRisk),
          p.energySource && row('Energy source', p.energySource),
          p.concernGrounds && row('All concerns', String(p.concernGrounds).split(', ').join('<br>')),
          p.state && row('Region', p.state),
        ].filter(Boolean).join('') + lifecycleHtml(p);
        const rows = summary + (more
          ? '<details style="margin-top:6px;"><summary style="cursor:pointer;font-size:10px;color:var(--ci-ink-dim);list-style:none;">More about this site ▸</summary>' +
            '<div style="margin-top:4px;">' + more + '</div></details>'
          : '');

        // Link to the full Notion entry (its Source field carries the report link),
        // rather than jumping straight to a raw external URL.
        const link = p.notionPublicUrl
          ? '<a href="' + p.notionPublicUrl + '" target="_blank" rel="noreferrer" style="color:' + (LIGHT ? 'var(--ci-link)' : color) + ';font-size:10px;text-decoration:none;">details ↗</a>'
          : '';

        // Corrections go to the public "Suggest a location or issue" form (no
        // login needed). Notion forms cannot be pre-filled from a URL, so the
        // reader names the site themselves.
        const report =
          '<a href="' + CONTACT_URL + '" target="_blank" rel="noreferrer" style="color:' + (LIGHT ? 'var(--ci-link)' : color) + ';font-size:10px;text-decoration:none;">Report an error in this record ↗</a>';

        new mapboxgl.Popup({ closeButton: false, className: 'sovereignty-popup' })
          .setLngLat(coords)
          .setHTML(
            '<div style="background:var(--ci-field);border:1px solid ' + color + ';border-radius:12px;padding:10px 14px;font-family:var(--font-fira),system-ui,sans-serif;font-size:11px;color:var(--ci-ink);min-width:200px;">' +
            '<div style="color:' + (LIGHT ? 'var(--ci-ink-strong)' : color) + ';font-size:10px;letter-spacing:0.15em;margin-bottom:6px;text-transform:uppercase;">' + (p.infraType || '') + '</div>' +
            '<div style="font-size:13px;margin-bottom:4px;">' + (p.name || '') + '</div>' +
            (sovereignty ? '<div style="color:var(--ci-ink-dim);font-size:10px;margin-bottom:6px;">' + sovereignty + '</div>' : '') +
            rows +
            provenanceHtml(p) +
            '<div style="margin-top:6px;display:flex;justify-content:space-between;gap:12px;">' + link + report + '</div>' +
            '</div>',
          )
          .addTo(m);
      };
      showSiteRef.current = showSite;
      m.on('click', 'sites-core', (e) => {
        const feature = e.features?.[0];
        if (feature) showSite(feature);
      });

      m.on('mouseenter', 'sites-core', () => { m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', 'sites-core', () => { m.getCanvas().style.cursor = ''; });
    });

    map.current = m;
  }, [tokenReady]);

  // Show or hide the story layer.
  useEffect(() => {
    const m = map.current;
    storiesRef.current = storiesOn;
    if (!m || !m.getLayer('stories')) return;
    m.setLayoutProperty('stories', 'visibility', storiesOn ? 'visible' : 'none');
    m.setLayoutProperty('stories-glow', 'visibility', storiesOn ? 'visible' : 'none');
    m.setLayoutProperty('stories-mark', 'visibility', storiesOn ? 'visible' : 'none');
  }, [storiesOn]);

  // Recolour the nodes when the lens changes (layers exist only after load).
  useEffect(() => {
    lensRef.current = lens;
    const m = map.current;
    if (!m || !m.getLayer('sites-core')) return;
    const color = COLOR_EXPR[lens];
    m.setPaintProperty('sites-core', 'circle-color', color);
    m.setPaintProperty('sites-pulse', 'circle-color', color);
    m.setPaintProperty('sites-pulse', 'circle-stroke-color', color);
  }, [lens]);

  // Toggle the highlight overlays when their buttons change.
  useEffect(() => {
    const m = map.current;
    if (!m || !m.getLayer('sites-contested')) return;
    m.setLayoutProperty('sites-contested', 'visibility', showContested ? 'visible' : 'none');
  }, [showContested]);
  useEffect(() => {
    const m = map.current;
    if (!m || !m.getLayer('sites-fasttracked')) return;
    // Both rings of the double-ring overlay toggle together.
    for (const id of ['sites-fasttracked', 'sites-fasttracked-outer']) {
      if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', showFastTracked ? 'visible' : 'none');
    }
  }, [showFastTracked]);

  useEffect(() => {
    const m = map.current;
    if (!m || !m.getLayer('sites-named-platform')) return;
    m.setLayoutProperty('sites-named-platform', 'visibility', showNamedPlatform ? 'visible' : 'none');
    m.setLayoutProperty('sites-named-platform-halo', 'visibility', showNamedPlatform ? 'visible' : 'none');
  }, [showNamedPlatform]);

  // Re-apply the stage and governance-flag filters to every site layer whenever
  // either selection changes. The two compose: stage AND (any selected flag).
  useEffect(() => {
    const m = map.current;
    if (!m || !m.getLayer('sites-core')) return;
    const keys = [...stageFilter];
    const chosen = [...flagFilter];
    for (const [id, base] of Object.entries(SITE_LAYER_FILTERS)) {
      if (!m.getLayer(id)) continue;
      const stageExpr = keys.length
        ? ['in', ['get', 'stageKey'], ['literal', keys]]
        : null;
      // `governanceFlags` is a comma-joined string, so match on substring —
      // ['in', needle, haystack] is a substring test when the haystack is text.
      const flagExpr = chosen.length
        ? ['any', ...chosen.map((f) => ['in', f, ['coalesce', ['get', 'governanceFlags'], '']])]
        : null;
      // Timeline: only sites whose first date has passed. The contested ring
      // follows the site's first dated contest rather than its current concern.
      const T = timelineOn && tlMonths.length ? monthEnd(tlMonths[tlIdx] ?? tlMonths[tlMonths.length - 1]) : null;
      const timeExpr = T === null ? null : ['all', ['>=', ['get', 't0'], 0], ['<=', ['get', 't0'], T]];
      const contestExpr = T !== null && id === 'sites-contested'
        ? ['all', ['>=', ['get', 'tC'], 0], ['<=', ['get', 'tC'], T]]
        : null;
      const parts = [contestExpr ? null : base, stageExpr, flagExpr, timeExpr, contestExpr].filter(Boolean);
      const combined = parts.length > 1 ? ['all', ...parts] : (parts[0] ?? null);
      m.setFilter(id, (combined ?? null) as unknown as mapboxgl.FilterSpecification);
    }
  }, [stageFilter, flagFilter, timelineOn, tlIdx, tlMonths]);

  // Timeline drawing: solid once approved by the slider's date, hollow before.
  // The normal map's stage-based styling is saved on first use and restored
  // when the timeline closes.
  useEffect(() => {
    const m = map.current;
    if (!m || !m.getLayer('sites-core') || !m.getLayer('sites-undated')) return;
    const keys = ['circle-opacity', 'circle-stroke-width', 'circle-blur', 'circle-stroke-color'];
    const get = m.getPaintProperty.bind(m) as (id: string, k: string) => unknown;
    const set = m.setPaintProperty.bind(m) as (id: string, k: string, v: unknown) => void;
    if (!Object.keys(corePaint.current).length) for (const k of keys) corePaint.current[k] = get('sites-core', k);
    m.setLayoutProperty('sites-undated', 'visibility', timelineOn ? 'visible' : 'none');
    m.setLayoutProperty('sites-contested', 'visibility', timelineOn || showContested ? 'visible' : 'none');
    const hasEdge = !!m.getLayer('sites-edge');
    if (hasEdge && corePaint.current.edge === undefined) corePaint.current.edge = get('sites-edge', 'circle-stroke-opacity');
    if (!timelineOn || !tlMonths.length) {
      for (const k of keys) set('sites-core', k, corePaint.current[k]);
      if (hasEdge) set('sites-edge', 'circle-stroke-opacity', corePaint.current.edge);
      return;
    }
    const T = monthEnd(tlMonths[tlIdx] ?? tlMonths[tlMonths.length - 1]);
    const approved = ['all', ['>=', ['get', 'tA'], 0], ['<=', ['get', 'tA'], T]];
    const color = COLOR_EXPR[lens];
    set('sites-core', 'circle-opacity', ['case', approved, 0.9, 0.12]);
    set('sites-core', 'circle-stroke-width', ['case', approved, LIGHT ? 0.75 : 0, 2]);
    set('sites-core', 'circle-blur', ['case', approved, LIGHT ? 0 : 0.3, 0]);
    set('sites-core', 'circle-stroke-color', LIGHT ? ['case', approved, '#2b312e', color] : color);
    if (hasEdge) set('sites-edge', 'circle-stroke-opacity', ['case', approved, 0, 0.5]);
  }, [timelineOn, tlIdx, tlMonths, showContested, lens, LIGHT]);

  // Play: advance one month at a time and stop at the present.
  useEffect(() => {
    if (!tlPlaying) return;
    const id = window.setInterval(() => {
      setTlIdx((i) => {
        if (i >= tlMonths.length - 1) {
          setTlPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 220);
    return () => window.clearInterval(id);
  }, [tlPlaying, tlMonths.length]);

  const tlMonth = tlMonths[tlIdx] ?? tlMonths[tlMonths.length - 1];
  const tlLabel = tlMonth
    ? new Date(tlMonth + '-01T00:00:00Z').toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : '';
  const tlCounts = (() => {
    if (!timelineOn || !tlMonth) return null;
    const T = monthEnd(tlMonth);
    const d = tlData.current;
    return {
      shown: d.filter((x) => x.t0 >= 0 && x.t0 <= T).length,
      approved: d.filter((x) => x.tA >= 0 && x.tA <= T).length,
      contested: d.filter((x) => x.tC >= 0 && x.tC <= T).length,
      undated: d.filter((x) => x.t0 < 0).length,
    };
  })();

  // Adopt the view named in the URL on mount, and keep the two in step when the
  // reader uses the browser's back/forward buttons.
  useEffect(() => {
    setView(viewFromUrl());
    const onPop = () => {
      const key = viewFromUrl();
      setView(key);
      if (key === 'au' && isPhone() && map.current) fitAustralia(map.current, 900);
      else map.current?.flyTo({ ...CITY_VIEWS[key], duration: 900 });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Fly to a named view and write it into the URL, so the address bar is always
  // a shareable link to whatever is on screen. pushState (not replaceState) so
  // Back returns to the previous view — useful when presenting.
  function goToView(key: string) {
    const v = CITY_VIEWS[key];
    if (!v) return;
    setView(key);
    map.current?.flyTo({ center: v.center, zoom: v.zoom, duration: 900 });
    const url = new URL(window.location.href);
    if (key === DEFAULT_VIEW) url.searchParams.delete('view');
    else url.searchParams.set('view', key);
    window.history.pushState({ view: key }, '', url);
  }

  // Supply-chain mode: show/hide the offshore-dependency layers and zoom out to
  // frame Australia + the offshore node together.
  useEffect(() => {
    const m = map.current;
    if (!m || !m.getLayer('supply-lines')) return;
    const vis = showSupplyChain ? 'visible' : 'none';
    ['supply-lines', 'supply-domestic', 'supply-offshore-core', 'supply-offshore-label'].forEach(
      (id) => m.getLayer(id) && m.setLayoutProperty(id, 'visibility', vis),
    );
    if (showSupplyChain) {
      m.fitBounds([[100, -44], [155, 40]], { padding: 60, duration: 900 });
    } else {
      if (isPhone()) fitAustralia(m, 900);
      else m.flyTo({ center: [134.0, -25.0], zoom: 3.5, duration: 900 });
    }
  }, [showSupplyChain]);

  // Legend config per lens — add a new lens here and it flows to legend + popups.
  const legend = {
    kind: { items: kinds, colors: KIND_COLORS, labels: KIND_LABELS, title: 'Infrastructure' },
    sovereignty: { items: sovs, colors: SOV_COLORS, labels: SOV_LABELS, title: 'Ownership' },
    country: { items: countries, colors: COUNTRY_COLORS, labels: COUNTRY_LABELS, title: 'Owner country' },
    capital: { items: capitals, colors: CAPITAL_COLORS, labels: CAPITAL_LABELS, title: 'Capital type' },
    water: { items: waters, colors: DISC_COLORS, labels: DISC_LABELS_WATER, title: "Water: what's disclosed" },
    energy: { items: energies, colors: DISC_COLORS, labels: DISC_LABELS_ENERGY, title: "Energy: what's disclosed" },
    waterRisk: { items: waterRisks, colors: WATER_COLORS, labels: WATER_LABELS, title: 'Water stress' },
    energySource: { items: energySources, colors: ENERGY_COLORS, labels: ENERGY_LABELS, title: 'Energy source' },
    register: { items: regs, colors: REGISTER_COLORS, labels: REGISTER_LABELS, title: 'Sovereignty model' },
    super: { items: supers, colors: SUPER_COLORS, labels: SUPER_LABELS, title: 'Super / sovereign link' },
  }[lens];
  const { items, colors, labels, title: legendTitle } = legend;
  const counts = legendCounts[lens] ?? {};
  const isDisclosureLens = lens === 'water' || lens === 'energy';
  // Total over the legend's own lines, so "not a data centre" (drawn faint on
  // the disclosure lenses) is left out of the denominator.
  const countTotal = items.reduce((a, k) => a + (counts[k] ?? 0), 0);
  // The disclosure lenses say what each line means and where the rating went.
  const concernSites = (flag: 'waterConcern' | 'energyConcern') => concernTally[flag];
  const legendCaption =
    lens === 'water'
      ? 'Does the planning record state how much water the site will use? Red: approved or built with no figure on the record. Water stress is under Resource risks.'
      : lens === 'energy'
        ? 'Does the planning record state how much electricity the site will use a year? Capacity (MW) is the size of the connection, not use. Red: approved or built with no figure on the record.'
        : lens === 'waterRisk'
          ? `This is an assessment of catchment stress and cooling type, not necessarily as reported. "Low (claimed)" is mostly operator claims. Water use has been raised as a concern at ${concernSites('waterConcern')} sites in the objections and news we have logged (see popups).`
          : lens === 'energySource'
            ? `Primarily inferred from the state grid or company statements, not from planning documents. Energy load has been raised as a concern at ${concernSites('energyConcern')} sites in the objections and news we have logged (see popups).`
            : null;

  // Which rail section set the lens that is currently colouring the map.
  const LENS_SECTION: Record<string, string> = {
    kind: 'infra',
    sovereignty: 'invest', country: 'invest', capital: 'invest', super: 'invest',
    water: 'resource', energy: 'resource',
    waterRisk: 'risk', energySource: 'risk',
  };
  const legendOwner = LENS_SECTION[lens];
  // Overlay definitions. These live in their section's pop-out, not the rail —
  // a definition floating under a collapsed section reads as loose commentary,
  // and it was rendering whenever the toggle was on regardless of the section.
  const defBlock = (children: React.ReactNode) => (
    <div style={{ width: '100%', borderTop: '1px solid var(--ci-line)', marginTop: 4, paddingTop: 6,
                  padding: '7px 6px 3px', fontSize: 11, lineHeight: 1.65, color: INK_MUTED }}>
      {children}
    </div>
  );
  const contestedDef = showContested ? defBlock(
    <>
      <RingGlyph rings={1} color={STATUS_CONTESTED} />
      <span style={{ color: STATUS_CONTESTED }}>Contested</span> — active or emerging community opposition,
      tracked through the planning pathways: public-exhibition submissions and objections, council
      minutes and motions, merit appeals, parliamentary petitions, and media or FOI.
    </>,
  ) : null;
  const fastTrackedDef = showFastTracked ? defBlock(
    <>
      <RingGlyph rings={2} color="var(--ci-status-ink)" />
      <span style={{ color: 'var(--ci-status-ink)' }}>State assessed</span> — the State, not the local council,
      is the consent authority: the planning pathway is State assessed, including ministerial fast-track or call-in.
      It does not mean the application skipped public exhibition — whether it was exhibited is tracked
      separately, under Public notice.
    </>,
  ) : null;
  const namedDef = showNamedPlatform ? defBlock(
    <>
      <span
        aria-hidden
        style={{
          display: 'inline-block', width: 6, height: 6, marginRight: 5, borderRadius: '50%',
          background: OVERLAY_PIP, border: '1px solid rgba(10,12,11,0.55)',
          verticalAlign: 'middle', transform: 'translateY(-1px)',
        }}
      />
      <span style={{ color: OVERLAY_PIP }}>Named hyperscaler</span> — AI model or company is named as a user.
    </>,
  ) : null;

  const statusDef = defBlock(
    <>
      <span
        aria-hidden
        style={{
          display: 'inline-block', width: 8, height: 8, marginRight: 5, borderRadius: '50%',
          background: 'var(--ci-ink)', verticalAlign: 'middle', transform: 'translateY(-1px)',
        }}
      />
      <span style={{ color: 'var(--ci-ink)' }}>Solid</span> — operating.{' '}
      <span
        aria-hidden
        style={{
          display: 'inline-block', width: 8, height: 8, marginLeft: 4, marginRight: 5,
          borderRadius: '50%', border: '2px solid var(--ci-ink)', verticalAlign: 'middle',
          transform: 'translateY(-1px)',
        }}
      />
      <span style={{ color: 'var(--ci-ink)' }}>Hollow</span> — in the planning or build pipeline.{' '}
      <span
        aria-hidden
        style={{
          display: 'inline-block', width: 8, height: 8, marginLeft: 4, marginRight: 5,
          borderRadius: '50%', border: '1.5px solid rgba(200,207,196,0.7)', verticalAlign: 'middle',
          transform: 'translateY(-1px)',
        }}
      />
      <span style={{ color: 'var(--ci-ink)' }}>Faint</span> — not proceeding: withdrawn, refused, or approval revoked.
      All are drawn at once; the buttons above narrow to one.
    </>,
  );

  const legendNode = items.length ? (
    <div style={{ width: '100%', borderTop: '1px solid var(--ci-line)', marginTop: 4, paddingTop: 6 }}>
      <div
        style={{
          fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase',
          color: LABEL, fontWeight: 600, marginBottom: 6, padding: '0 6px',
        }}
      >
        {legendTitle}
      </div>
      {items.map((k) => (
        <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, lineHeight: 1.9, padding: '0 6px' }}>
          <span
            style={{
              width: 9, height: 9, borderRadius: '50%', flexShrink: 0,
              background: colors[k], boxShadow: `0 0 6px ${colors[k]}`,
            }}
          />
          <span style={{ fontSize: 11.5, flex: 1 }}>{labels[k]}</span>
          {countTotal > 0 && (
            <span style={{ fontSize: 10.5, color: INK_MUTED, fontVariantNumeric: 'tabular-nums' }}>
              {counts[k] ?? 0}
            </span>
          )}
        </div>
      ))}
      {countTotal > 0 && (
        <div style={{ fontSize: 10.5, color: INK_MUTED, padding: '2px 6px 0', textAlign: 'right' }}>
          of {countTotal} {isDisclosureLens ? 'data centres' : 'sites'}
        </div>
      )}
      {legendCaption && (
        <div style={{ fontSize: 10.5, lineHeight: 1.55, color: INK_MUTED, padding: '6px 6px 2px' }}>
          {legendCaption}
        </div>
      )}
      {(isDisclosureLens || lens === 'waterRisk' || lens === 'energySource') && (
        <div style={{ fontSize: 10.5, padding: '4px 6px 2px', display: 'flex', gap: 14 }}>
          <a href="/glossary#water-energy" style={{ color: 'var(--ci-link)', textDecoration: 'none' }}>
            Learn more
          </a>
          {isDisclosureLens && (
            <a href={CONTACT_URL} target="_blank" rel="noreferrer" style={{ color: 'var(--ci-link)', textDecoration: 'none' }}>
              Needs updating? ↗
            </a>
          )}
        </div>
      )}
    </div>
  ) : null;

  return (
    <div
      className="ci-root"
      data-theme={theme}
      style={{ position: 'relative', width: '100vw', height: '100vh', background: 'var(--ci-field)', ...(THEME_VARS[theme] as React.CSSProperties) }}
    >
      <style>{'.sovereignty-popup .mapboxgl-popup-content{background:transparent;box-shadow:none;padding:0}.sovereignty-popup .mapboxgl-popup-tip{display:none}'}</style>
      <div ref={mapContainer} style={{ width: '100%', height: '100%' }} />

      {onToggleTheme && (
        <button
          type="button"
          onClick={onToggleTheme}
          className="ci-theme-btn"
          aria-label={LIGHT ? 'Switch to dark view' : 'Switch to light view'}
          title={LIGHT ? 'Switch to dark view' : 'Switch to light view'}
          style={{
            ...panel,
            position: 'absolute',
            top: 10,
            right: 52,
            zIndex: 2,
            padding: '6px 11px',
            cursor: 'pointer',
            fontSize: 10.5,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--ci-ink-strong)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span aria-hidden style={{ fontSize: 12, lineHeight: 1 }}>{LIGHT ? '\u263E' : '\u2600'}</span>
          {LIGHT ? 'Dark' : 'Light'}
        </button>
      )}


      {tlMonths.length > 0 && (
        <div
          role="group"
          aria-label="Timeline"
          className="ci-timeline"
          style={{
            ...panel,
            position: 'absolute',
            left: '50%',
            bottom: 30,
            transform: 'translateX(-50%)',
            zIndex: 2,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            width: timelineOn ? 'min(600px, calc(100vw - 32px))' : 'auto',
            padding: timelineOn ? '10px 14px' : '6px 12px',
          }}
        >
          {!timelineOn ? (
            <button
              type="button"
              onClick={() => { setTimelineOn(true); setTlIdx(0); setTlPlaying(true); }}
              style={{ all: 'unset', cursor: 'pointer', fontSize: 10.5, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ci-ink-strong)' }}
            >
              {'\u25B6'} Timeline
            </button>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  aria-label={tlPlaying ? 'Pause' : 'Play'}
                  onClick={() => {
                    if (!tlPlaying && tlIdx >= tlMonths.length - 1) setTlIdx(0);
                    setTlPlaying((v) => !v);
                  }}
                  style={{ all: 'unset', cursor: 'pointer', width: 18, textAlign: 'center', fontSize: 13, color: 'var(--ci-ink-strong)' }}
                >
                  {tlPlaying ? '\u275A\u275A' : '\u25B6'}
                </button>
                <input
                  type="range"
                  min={0}
                  max={tlMonths.length - 1}
                  value={tlIdx}
                  aria-label="Month"
                  aria-valuetext={tlLabel}
                  onChange={(e) => { setTlPlaying(false); setTlIdx(Number(e.target.value)); }}
                  style={{ flex: 1, accentColor: CI_PURPLE, cursor: 'pointer' }}
                />
                <span style={{ minWidth: 72, textAlign: 'right', fontSize: 12.5, color: 'var(--ci-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>
                  {tlLabel}
                </span>
                <button
                  type="button"
                  aria-label="Close timeline"
                  onClick={() => { setTlPlaying(false); setTimelineOn(false); }}
                  style={{ all: 'unset', cursor: 'pointer', fontSize: 12, color: INK_MUTED, padding: '0 2px' }}
                >
                  {'\u2715'}
                </button>
              </div>
              {tlCounts && (
                <div style={{ fontSize: 11.5, color: 'var(--ci-ink)' }}>
                  By the end of {tlLabel}: {tlCounts.shown} sites on the public record · {tlCounts.approved} approved · {tlCounts.contested} publicly contested
                </div>
              )}
              <div style={{ fontSize: 10.5, color: INK_MUTED, lineHeight: 1.5 }}>
                A site appears when it first entered the public record: a planning lodgement, a government list, a company announcement or a press report. Sites on the record before 2025 are on the map from the start. Solid: approved by this date. Hollow: announced or lodged. Red ring: first public contest on record.
                {tlCounts ? ` Grey: No date captured in the map (${tlCounts.undated}).` : ''}
              </div>
            </>
          )}
        </div>
      )}

      <div
        className="ci-column"
        style={{
          position: 'absolute',
          top: 16,
          left: 16,
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          alignItems: 'flex-start',
          // The column grew past the viewport once it carried a masthead, city
          // jumps, eight lenses, three overlays and a legend — so it scrolls
          // within the screen rather than running off the bottom. Wheel events
          // over the column never reach the map canvas, so this does not fight
          // scroll-zoom.
          maxHeight: 'calc(100vh - 32px)',
          overflowY: 'auto',
          overflowX: 'hidden',
          paddingRight: 6,
          scrollbarWidth: 'thin',
          scrollbarColor: 'var(--ci-border) transparent',
        }}
      >
        {/* Masthead. Names what the map covers and links out to the source data. */}
        <div style={panel} className="ci-masthead">
          <div className="ci-mast-title" style={{ fontSize: 15.5, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'var(--ci-ink-strong)' }}>
            Australian Data Centres
          </div>
          <div className="ci-mast-desc" style={{ fontSize: 11.5, color: INK_MUTED, marginTop: 5, maxWidth: 210, lineHeight: 1.55 }}>
            Monitoring data centre investments as a super cycle urban transition.
          </div>
          <div className="ci-mast-meta" style={{ fontSize: 10, color: INK_MUTED, marginTop: 6, maxWidth: 210, lineHeight: 1.5 }}>
            {siteCount !== null ? siteCount + ' sites' : 'Loading'}
            {updatedAt ? ' · updated ' + updatedAt : ''}
          </div>
          <a
            className="ci-mast-link"
            href={NOTION_DATA_URL}
            target="_blank"
            rel="noreferrer"
            style={{
              display: 'inline-block',
              marginTop: 8,
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--ci-link)',
              textDecoration: 'none',
            }}
          >
            Source data ↗
          </a>
          <a
            className="ci-mast-link"
            href="https://github.com/civic-interplay/ai-sovereignties"
            target="_blank"
            rel="noreferrer"
            style={{
              display: 'inline-block',
              marginTop: 8,
              marginLeft: 14,
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--ci-link)',
              textDecoration: 'none',
            }}
          >
            Code ↗
          </a>
          <a
            className="ci-mast-link"
            href="/glossary"
            style={{
              display: 'inline-block',
              marginTop: 8,
              marginLeft: 14,
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--ci-link)',
              textDecoration: 'none',
            }}
          >
            Glossary
          </a>
          <a
            className="ci-mast-link"
            href="/sheets"
            style={{
              display: 'inline-block',
              marginTop: 8,
              marginLeft: 14,
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--ci-link)',
              textDecoration: 'none',
            }}
          >
            Data sheets
          </a>
          <a
            className="ci-mast-link"
            href="https://civicinterplay.io/sovereignties/"
            target="_top"
            rel="noreferrer"
            style={{
              display: 'inline-block',
              marginTop: 8,
              marginLeft: 14,
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--ci-link)',
              textDecoration: 'none',
            }}
          >
            About ↗
          </a>
        </div>

        {nearby && (
          <div className="ci-nearby" role="region" aria-label="Nearest data centres" style={{ fontFamily: CI_FONT }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ flex: 1, fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: LABEL, fontWeight: 600 }}>
                Nearest data centres
              </span>
              <button type="button" aria-label="Close nearest list" onClick={() => setNearby(null)}
                style={{ all: 'unset', cursor: 'pointer', padding: '4px 6px', fontSize: 13, color: INK_MUTED }}>{'\u2715'}</button>
            </div>
            {nearby.length === 0 && <div style={{ fontSize: 12.5, color: INK_MUTED }}>No sites loaded yet.</div>}
            {nearby.map((n) => (
              <button
                key={n.name + n.km}
                type="button"
                onClick={() => {
                  const m = map.current;
                  if (!m) return;
                  const c = (n.f.geometry as GeoJSON.Point).coordinates as [number, number];
                  // Use the map's own copy of the feature so the card reads its
                  // properties exactly as a tap on the dot would.
                  const live = m.querySourceFeatures('sites', { filter: ['==', ['get', 'name'], n.name] })[0];
                  m.flyTo({ center: c, zoom: Math.max(m.getZoom(), 10), duration: 900 });
                  // Close the list so the card is not hidden behind it; Near me
                  // brings the list back.
                  setNearby(null);
                  m.once('moveend', () => showSiteRef.current?.(live ?? n.f));
                }}
                style={{ all: 'unset', boxSizing: 'border-box', width: '100%', cursor: 'pointer', display: 'flex', alignItems: 'baseline', gap: 10, padding: '9px 0', borderTop: '1px solid var(--ci-line)', minHeight: 44 }}
              >
                <span style={{ flex: 1, fontSize: 13.5, color: 'var(--ci-ink-strong)', lineHeight: 1.35 }}>
                  {n.name}
                  {n.status && <span style={{ display: 'block', fontSize: 11.5, color: INK_MUTED }}>{n.status}</span>}
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--ci-ink)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {n.km < 10 ? n.km.toFixed(1) : Math.round(n.km).toLocaleString('en-AU')} km
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Phone only, sheet closed: everything that is switched on, in short
            wrapping lines: the colour lens with its key, then each filter and
            overlay with the mark it wears on the map. The full legend is in the
            open sheet. */}
        {(() => {
          const chip = (key: string, mark: React.ReactNode, text: string) => (
            <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--ci-ink)', whiteSpace: 'nowrap' }}>
              {mark}
              {text}
            </span>
          );
          const dot = (bg: string, extra: React.CSSProperties = {}) => (
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: bg, flex: '0 0 auto', ...extra }} />
          );
          const glyph = (g: string, color = INK_MUTED) => <span aria-hidden style={{ fontSize: 10, color, width: 9, textAlign: 'center' }}>{g}</span>;
          const stageText = () => {
            const sel = [...stageFilter];
            const same = (set: readonly string[]) => sel.length === set.length && set.every((k) => stageFilter.has(k));
            if (same(HERE_STAGES)) return 'Operating';
            if (same(COMING_STAGES)) return 'In pipeline';
            if (same(NOT_PROCEEDING_STAGES)) return 'Not proceeding';
            return sel.map((k) => STAGE_LABELS[k] ?? k).join(', ');
          };
          const on = [
            view !== DEFAULT_VIEW && chip('view', glyph('◎'), CITY_VIEWS[view].label),
            stageFilter.size > 0 && chip('stage', glyph('▣'), stageText()),
            flagFilter.size > 0 && chip('flags', dot('var(--ci-flag)'), 'Flagged: ' + [...flagFilter].join(', ')),
            showContested && chip('contested', <RingGlyph rings={1} color={STATUS_CONTESTED} />, 'Contested'),
            showFastTracked && chip('fast', <RingGlyph rings={2} color="var(--ci-status-ink)" />, 'State assessed'),
            showNamedPlatform && chip('named', dot(OVERLAY_PIP, { border: '1px solid rgba(10,12,11,0.55)' }), 'Named hyperscaler'),
            showSupplyChain && chip('supply', glyph('↗'), 'Supply chain'),
            storiesOn && chip('stories', dot(LIGHT ? '#b0436e' : '#f28db2'), 'Submission stories'),
          ].filter(Boolean);
          if (!items.length && !on.length) return null;
          return (
            <div className="ci-active-summary" style={{ fontFamily: CI_FONT }}>
              {items.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>
                  <span style={{ fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: LABEL, fontWeight: 700 }}>{legendTitle}</span>
                  {items.map((k) => chip(k, dot(colors[k]), labels[k]))}
                </div>
              )}
              {on.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>
                  <span style={{ fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: LABEL, fontWeight: 700 }}>Also on</span>
                  {on}
                </div>
              )}
            </div>
          );
        })()}

        <button
          type="button"
          className="ci-menu-btn"
          aria-expanded={chromeOpen}
          onClick={() => setChromeOpen((v) => !v)}
          style={{
            ...panel,
            padding: '10px 12px',
            width: '100%',
            cursor: 'pointer',
            alignItems: 'center',
            gap: 8,
            fontSize: 12,
            fontWeight: 600,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--ci-ink-strong)',
            borderColor: chromeOpen ? CI_PURPLE : 'var(--ci-border)',
          }}
        >
          <span aria-hidden style={{ fontSize: 13, lineHeight: 1 }}>{chromeOpen ? '\u2715' : '\u2261'}</span>
          <span style={{ flex: 1, textAlign: 'left' }}>{chromeOpen ? 'Close' : 'Lenses & filters'}</span>
        </button>

        <div
          className="ci-controls"
          data-open={chromeOpen ? 'true' : 'false'}
        >
        <Section title="Jump to city" {...sectionProps('city', view !== DEFAULT_VIEW)}>
          {Object.entries(CITY_VIEWS).map(([key, v]) => (
            <button
              key={key}
              type="button"
              style={tab(view === key)}
              onClick={() => goToView(key)}
              aria-pressed={view === key}
            >
              {v.label}
            </button>
          ))}
        </Section>

        {/* Lenses recolour the map (one at a time); the overlay toggles sit on
            top of whichever lens is active. Both live here because they answer
            the same question — who owns and funds this. */}
        <Section title="Investment model" {...sectionProps('invest', ['sovereignty', 'country', 'capital', 'super'].includes(lens) || showNamedPlatform)} footer={<>{legendOwner === 'invest' ? legendNode : null}{namedDef}</>}>
          <button type="button" style={tab(lens === 'sovereignty')} onClick={() => setLens('sovereignty')}>
            Ownership
          </button>
          <button type="button" style={tab(lens === 'country')} onClick={() => setLens('country')}>
            Country
          </button>
          <button type="button" style={tab(lens === 'capital')} onClick={() => setLens('capital')}>
            Capital
          </button>
          <button type="button" style={tab(lens === 'super')} onClick={() => setLens('super')}>
            Super $
          </button>
          <button
            type="button"
            style={tab(showNamedPlatform)}
            aria-pressed={showNamedPlatform}
            onClick={() => setShowNamedPlatform((v) => !v)}
          >
            Named hyperscaler
          </button>
        </Section>

        <Section title="Resource disclosures" {...sectionProps('resource', ['water', 'energy'].includes(lens))} footer={legendOwner === 'resource' ? legendNode : null}>
          <button type="button" style={tab(lens === 'water')} onClick={() => setLens('water')}>
            Water
          </button>
          <button type="button" style={tab(lens === 'energy')} onClick={() => setLens('energy')}>
            Energy
          </button>
        </Section>

        <Section title="Resource risks" {...sectionProps('risk', ['waterRisk', 'energySource'].includes(lens))} footer={legendOwner === 'risk' ? legendNode : null}>
          <button type="button" style={tab(lens === 'waterRisk')} onClick={() => setLens('waterRisk')}>
            Water stress
          </button>
          <button type="button" style={tab(lens === 'energySource')} onClick={() => setLens('energySource')}>
            Energy source
          </button>
        </Section>

        <Section title="Planning pathway" {...sectionProps('planning', showContested || showFastTracked)} footer={<>{contestedDef}{fastTrackedDef}</>}>
          <button
            type="button"
            style={tab(showContested)}
            aria-pressed={showContested}
            onClick={() => setShowContested((v) => !v)}
          >
            Contested
          </button>
          <button
            type="button"
            style={tab(showFastTracked)}
            aria-pressed={showFastTracked}
            onClick={() => setShowFastTracked((v) => !v)}
          >
            State assessed
          </button>
          {/* Governance flags filter. Contested and fast-tracked above are
              overlays (they mark sites without hiding any); this one filters,
              because the question it answers is "which sites carry this
              finding" rather than "where are they in the whole set". */}
          {flags.length > 0 && (
            <button
              type="button"
              aria-expanded={flagsOpen}
              onClick={() => setFlagsOpen((v) => !v)}
              style={{ ...tab(flagFilter.size > 0), color: flagFilter.size > 0 ? undefined : 'var(--ci-link)', letterSpacing: '0.06em' }}
            >
              Governance flags{flagFilter.size > 0 ? ` (${flagFilter.size})` : ''} {flagsOpen ? '▴' : '▾'}
            </button>
          )}
          {flagsOpen && flags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, width: '100%', paddingTop: 2 }}>
              {flags.map((f) => {
                const on = flagFilter.has(f);
                return (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setFlagFilter((prev) => {
                        const next = new Set(prev);
                        if (next.has(f)) next.delete(f);
                        else next.add(f);
                        return next;
                      })
                    }
                    style={{ ...tab(on), fontSize: 10, letterSpacing: '0.04em' }}
                  >
                    <span
                      aria-hidden
                      style={{
                        display: 'inline-block', width: 5, height: 5, borderRadius: '50%',
                        background: 'var(--ci-flag)', marginRight: 5, verticalAlign: 'middle',
                        opacity: on ? 1 : 0.5,
                      }}
                    />
                    {f}
                  </button>
                );
              })}
              {flagFilter.size > 0 && (
                <button
                  type="button"
                  onClick={() => setFlagFilter(new Set())}
                  style={{ ...tab(false), fontSize: 10, color: 'var(--ci-link)', letterSpacing: '0.04em' }}
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </Section>

        {/* The coarse cut. Mutually exclusive by construction: selecting one
            replaces the filter, so "Not recorded" can never be held alongside
            Operating or In pipeline. */}
        <Section title="Development status" {...sectionProps('status', stageFilter.size > 0)} footer={statusDef}>
          {([
            ['Operating', HERE_STAGES],
            ['In pipeline', COMING_STAGES],
            ['Not proceeding', NOT_PROCEEDING_STAGES],
            ['Not recorded', ['unknown']],
          ] as const).map(([label, keys]) => {
            const present = keys.filter((k) => stages.includes(k));
            if (!present.length) return null;
            const on = present.length === stageFilter.size
              && present.every((k) => stageFilter.has(k));
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => setStageFilter(on ? new Set() : new Set(present))}
                style={{ ...tab(on), letterSpacing: '0.06em' }}
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            aria-expanded={stageOpen}
            onClick={() => setStageOpen((v) => !v)}
            style={{ ...tab(false), color: 'var(--ci-link)', letterSpacing: '0.06em' }}
          >
            {stageOpen ? 'Less' : 'By stage'}
          </button>
          {stageOpen && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, width: '100%', paddingTop: 2 }}>
              {stages.map((k) => {
                const on = stageFilter.has(k);
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setStageFilter((prev) => {
                        const next = new Set(prev);
                        if (next.has(k)) next.delete(k);
                        else next.add(k);
                        return next;
                      })
                    }
                    style={{ ...tab(on), display: 'flex', alignItems: 'center', gap: 5, letterSpacing: '0.06em' }}
                  >
                    <span
                      aria-hidden
                      style={{ width: 6, height: 6, borderRadius: '50%', background: STAGE_COLORS[k], flex: '0 0 auto' }}
                    />
                    {STAGE_LABELS[k]}
                  </button>
                );
              })}
            </div>
          )}
        </Section>

        {/* Layer asks "what kind of thing is this" — sited next to the supply
            chain, where the mines and refineries it distinguishes are the ones
            that matter. */}
        <Section title="Infrastructure type" {...sectionProps('infra', lens === 'kind')} footer={legendOwner === 'infra' ? legendNode : null}>
          <button type="button" style={tab(lens === 'kind')} onClick={() => setLens('kind')}>
            Layer
          </button>
        </Section>

        <Section title="Global supply chain" {...sectionProps('supply', showSupplyChain)}>
          <button
            type="button"
            style={tab(showSupplyChain)}
            aria-pressed={showSupplyChain}
            onClick={() => setShowSupplyChain((v) => !v)}
          >
            Supply chain
          </button>
          {showSupplyChain && (
            <div style={{ fontSize: 11, color: INK_MUTED, lineHeight: 1.6, padding: '5px 6px 3px', width: '100%' }}>
              Illustrative flows from each site to where its inputs are made or processed. Green rings mark
              onshore processing.
            </div>
          )}
        </Section>

        {/* Phone only: the masthead shrinks to a title bar, so its links live
            at the foot of the open sheet. */}
        <nav className="ci-sheet-links" aria-label="About the tracker" style={{ fontFamily: CI_FONT }}>
          <div style={{ fontSize: 11.5, color: INK_MUTED, lineHeight: 1.5, marginBottom: 6 }}>
            Monitoring data centre investments as a super cycle urban transition.
          </div>
          {([
            [NOTION_DATA_URL, 'Source data ↗'],
            ['https://github.com/civic-interplay/ai-sovereignties', 'Code ↗'],
            ['/glossary', 'Glossary'],
            ['/sheets', 'Data sheets'],
            ['https://civicinterplay.io/sovereignties/', 'About ↗'],
          ] as const).map(([href, text]) => (
            <a key={href} href={href} {...(href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
              style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ci-link)', textDecoration: 'none', padding: '6px 0' }}>
              {text}
            </a>
          ))}
        </nav>

        </div>

        {/* Personal stories sit under the index items, styled as one of them.
            Outside the collapsible controls so phones see it without opening
            the menu. Turning it on flies to the stories: at national zoom they
            sit under the Brisbane cluster. */}
        <button
          type="button"
          className="ci-rail-btn ci-stories-btn"
          aria-pressed={storiesOn}
          title="Stories from public submissions, placed by town or district"
          onClick={() => {
            if (!storiesOn && storiesData.stories.length) {
              const st = storiesData.stories;
              const lng = st.reduce((a, x) => a + x.lng, 0) / st.length;
              const lat = st.reduce((a, x) => a + x.lat, 0) / st.length;
              map.current?.flyTo({ center: [lng, lat], zoom: 8.6, duration: 1200 });
            }
            setStoriesOn((v) => !v);
          }}
          style={{
            ...panel,
            padding: '8px 10px',
            textAlign: 'left',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            fontSize: 12,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            fontWeight: 600,
            color: 'var(--ci-ink-strong)',
            borderColor: storiesOn ? (LIGHT ? '#b0436e' : '#f28db2') : 'var(--ci-border)',
          }}
        >
          <span aria-hidden style={{ width: 14, height: 14, borderRadius: 7, flex: '0 0 auto', background: LIGHT ? '#b0436e' : '#f28db2', color: LIGHT ? '#fff' : '#0a0c0b', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, lineHeight: 1, paddingTop: 3 }}>{'\u201C'}</span>
          <span style={{ flex: 1 }}>Submission stories ({storiesData.stories.length})</span>
        </button>

        {/* Phone only: fly to the reader's own location. Read once in the
            browser, never sent anywhere. */}
        <button
          type="button"
          className="ci-rail-btn ci-nearme-btn"
          onClick={() => {
            if (!navigator.geolocation) return;
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                const ll: [number, number] = [pos.coords.longitude, pos.coords.latitude];
                const m = map.current;
                if (!m) return;
                if (!meMarker.current) {
                  const el = document.createElement('div');
                  el.style.cssText = 'width:12px;height:12px;border-radius:50%;background:#3f4aa8;border:2px solid #fff;box-shadow:0 0 0 1px #3f4aa8';
                  el.setAttribute('aria-label', 'Your location');
                  meMarker.current = new mapboxgl.Marker({ element: el });
                }
                meMarker.current.setLngLat(ll).addTo(m);
                setChromeOpen(false);
                // Nearest three sites by great-circle distance, worked out here
                // on the device from the list the map already loaded.
                const R = 6371, rad = Math.PI / 180;
                const dist = (a: number[], b: number[]) => {
                  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
                  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
                  return 2 * R * Math.asin(Math.sqrt(h));
                };
                const near = sitesData.current
                  .map((f) => {
                    const c = (f.geometry as GeoJSON.Point).coordinates;
                    const pr = (f.properties ?? {}) as Record<string, unknown>;
                    return { name: String(pr.name ?? ''), status: String(pr.status ?? ''), km: dist(ll, c), f };
                  })
                  .sort((a, b) => a.km - b.km)
                  .slice(0, 3);
                setNearby(near);
                if (!near.length) { m.flyTo({ center: ll, zoom: 9.5, duration: 1200 }); return; }
                const b = new mapboxgl.LngLatBounds(ll, ll);
                near.forEach((n) => b.extend((n.f.geometry as GeoJSON.Point).coordinates as [number, number]));
                m.fitBounds(b, { padding: { top: 90, bottom: 300, left: 40, right: 40 }, maxZoom: 11, duration: 1200 });
              },
              () => undefined,
              { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
            );
          }}
          style={{
            ...panel,
            padding: '8px 10px',
            cursor: 'pointer',
            alignItems: 'center',
            gap: 7,
            fontSize: 12,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            fontWeight: 600,
            color: 'var(--ci-ink-strong)',
          }}
        >
          <span aria-hidden style={{ width: 9, height: 9, borderRadius: '50%', background: '#3f4aa8', boxShadow: '0 0 0 2px var(--ci-panel), 0 0 0 3px #3f4aa8', flex: '0 0 auto' }} />
          <span style={{ flex: 1 }}>Near me</span>
        </button>

        {/* What is currently on. The rail collapses to stay short, which means
              the controls no longer show their own state — so this says it
              instead, with the same mark each thing wears on the map. It sits at
              the foot of the column rather than pinned bottom-left, where Mapbox's
              own logo and compass sat on top of it and a tall list ran off screen. */}
        <div
          className="ci-legend"
          style={{
            ...panel,
            padding: '8px 12px',
            maxWidth: 232,
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
          }}
        >
          <div
            style={{
              fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase',
              color: LABEL, fontWeight: 600, marginBottom: 1,
            }}
          >
            Selected
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
            <span
              aria-hidden
              style={{
                width: 9, height: 9, borderRadius: '50%', flex: '0 0 auto',
                background: items.length ? colors[items[0]] : C_NEUTRAL,
              }}
            />
            <span>Colour: {legendTitle}</span>
          </div>

          {/* Size key. Radius carries disclosed capacity, and most sites have no
              disclosed capacity at all — so the key has to name the absence,
              not just the scale, or a reader reads "small" for "unrecorded". */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
            <span aria-hidden style={{ display: 'flex', alignItems: 'center', gap: 3, width: 9, flex: '0 0 auto' }}>
              <span style={{ width: 4, height: 4, borderRadius: '50%', background: C_NEUTRAL, flex: '0 0 auto' }} />
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: C_NEUTRAL, flex: '0 0 auto' }} />
            </span>
            <span style={{ marginLeft: 6 }}>Size: capacity (MW)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: INK_MUTED }}>
            <span
              aria-hidden
              style={{
                width: 9, height: 9, borderRadius: '50%', flex: '0 0 auto',
                border: `1px dashed ${INK_MUTED}`,
              }}
            />
            <span>
              Smallest dot: no capacity disclosed
              {capCount.total > 0 && ` (${capCount.total - capCount.known} of ${capCount.total})`}
            </span>
          </div>

          {view !== DEFAULT_VIEW && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: INK_MUTED }}>
              <span aria-hidden style={{ width: 9, textAlign: 'center', flex: '0 0 auto' }}>◎</span>
              <span>{CITY_VIEWS[view].label}</span>
            </div>
          )}

          {stageFilter.size > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: INK_MUTED }}>
              <span aria-hidden style={{ width: 9, textAlign: 'center', flex: '0 0 auto' }}>▣</span>
              <span>
                {(() => {
                  // Name the coarse selection rather than spelling out its five
                  // stages, which wrapped to three lines on a phone.
                  const sel = [...stageFilter];
                  const same = (set: readonly string[]) =>
                    sel.length === set.length && set.every((k) => stageFilter.has(k));
                  if (same(HERE_STAGES)) return 'Operating';
                  if (same(COMING_STAGES)) return 'In pipeline';
                  if (same(NOT_PROCEEDING_STAGES)) return 'Not proceeding';
                  return sel.map((k) => STAGE_LABELS[k] ?? k).join(', ');
                })()}
              </span>
            </div>
          )}

          {flagFilter.size > 0 && (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 11.5 }}>
              <span
                aria-hidden
                style={{
                  width: 9, textAlign: 'center', flex: '0 0 auto',
                  color: 'var(--ci-flag)', fontSize: 9,
                }}
              >
                ●
              </span>
              <span>Flagged: {[...flagFilter].join(', ')}</span>
            </div>
          )}

          {showContested && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
              <RingGlyph rings={1} color={STATUS_CONTESTED} />
              <span>Contested</span>
            </div>
          )}
          {showFastTracked && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
              <RingGlyph rings={2} color="var(--ci-status-ink)" />
              <span>State assessed</span>
            </div>
          )}
          {showNamedPlatform && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
              <span
                aria-hidden
                style={{
                  width: 9, height: 9, borderRadius: '50%', flex: '0 0 auto',
                  background: OVERLAY_PIP, border: '1px solid rgba(10,12,11,0.55)',
                }}
              />
              <span>Named hyperscaler</span>
            </div>
          )}
          {showSupplyChain && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: INK_MUTED }}>
              <span aria-hidden style={{ width: 9, textAlign: 'center', flex: '0 0 auto' }}>↗</span>
              <span>Supply chain</span>
            </div>
          )}
        </div>

        {/* legend now lives inside the owning section's pop-out (see legendNode) */}
        {false && (
          <div style={{ ...panel, minWidth: 140 }}>
            <div
              style={{
                fontSize: 10,
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
                color: LABEL,
                fontWeight: 600,
                marginBottom: 8,
              }}
            >
              {legendTitle}
            </div>
            {items.map((k) => (
              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, lineHeight: 1.9 }}>
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    flexShrink: 0,
                    background: colors[k],
                    boxShadow: `0 0 6px ${colors[k]}`,
                  }}
                />
                <span>{labels[k]}</span>
              </div>
            ))}
          </div>
        )}

      </div>

    </div>
  );
}

// Shared panel chrome for the overlay blocks.
// Muted ink for secondary copy inside the chrome. Lifted with the panel so it
// keeps roughly the same relationship to the background.
const INK_MUTED = 'var(--ci-ink-muted)';
// Section labels in the chrome (legend title, Selected, panel headings).
const LABEL = 'var(--ci-label)';

const panel: React.CSSProperties = {
  // A step lighter than the map field so the column reads as chrome sitting
  // over the map rather than a hole cut in it. Held at #121618: the next step
  // up drops the dimmest ordinal swatch (renewable on-site) below the 2:1
  // floor it needs against its own background.
  background: 'var(--ci-panel)',
  border: '1px solid var(--ci-border)',
  borderRadius: 12,
  padding: '10px 14px',
  fontFamily: CI_FONT,
  fontSize: 11,
  color: 'var(--ci-ink)',
};

// A single segmented-control button, highlighted in CI purple when active.
// Legend glyph mirroring how a status reads on the map: contested is one ring,
// fast-tracked is two. Both statuses are neutral ink so they never impersonate a
// lens colour, which makes ring count the thing that distinguishes them — so the
// legend has to show the count, not just name the status.
function RingGlyph({ rings, color }: { rings: 1 | 2; color: string }) {
  const size = rings === 2 ? 13 : 9;
  return (
    <span
      aria-hidden
      style={{
        display: 'inline-block', width: size, height: size, marginRight: 5,
        borderRadius: '50%', border: `1.5px solid ${color}`,
        boxShadow: rings === 2 ? `inset 0 0 0 1.5px transparent, 0 0 0 0 ${color}` : undefined,
        outline: rings === 2 ? `1.5px solid ${color}` : undefined,
        outlineOffset: rings === 2 ? 1.5 : undefined,
        verticalAlign: 'middle', transform: 'translateY(-1px)',
      }}
    />
  );
}

// A row in the control column: the section name on the rail, and — when open —
// its controls popped out to the right, anchored to that row. Collapsed by
// default so the column stays short; the rail carries an active dot so you can
// see which section holds the current lens or a live toggle without opening it.
function Section({
  title, open, active, onToggle, children, footer,
}: {
  title: string;
  open: boolean;
  active: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  // The legend for whichever lens this section owns. It belongs beside the
  // control that set it — stranded at the bottom of the column the eye skips it.
  footer?: React.ReactNode;
}) {
  return (
    <div className="ci-section-row">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="ci-rail-btn"
        style={{
          ...panel,
          padding: '8px 10px',
          textAlign: 'left',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--ci-ink-strong)',
          borderColor: open ? CI_PURPLE : 'var(--ci-border)',
        }}
      >
        <span
          aria-hidden
          style={{
            width: 5, height: 5, borderRadius: '50%', flex: '0 0 auto',
            background: active ? CI_PURPLE : 'transparent',
            border: active ? 'none' : '1px solid var(--ci-border)',
          }}
        />
        <span style={{ flex: 1 }}>{title}</span>
        <span aria-hidden style={{ fontSize: 8, opacity: 0.7 }}>{open ? '\u2039' : '\u203a'}</span>
      </button>
      {open && (
        <div
          className="ci-popout"
          style={{ ...panel, padding: 4, display: 'flex', flexWrap: 'wrap', gap: 5 }}
        >
          {children}
          {footer}
        </div>
      )}
    </div>
  );
}

function tab(active: boolean): React.CSSProperties {
  return {
    background: active ? CI_PURPLE : 'transparent',
    border: 'none',
    borderRadius: 8,
    // #7f8a7c measured 3.79:1 on the panel — below the 4.5:1 AA floor for normal
    // text, and it was the most common text in the chrome. #9aa39b is 7.01:1 and
    // still reads as unselected next to the white-on-purple active state.
    color: active ? '#fff' : 'var(--ci-ink-soft)',
    fontFamily: CI_FONT,
    fontSize: 12,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    padding: '8px 12px',
    cursor: 'pointer',
  };
}

// Governance flags, rendered under the Pathway row as a yellow dot per flag.
// Right-aligned to sit under the pathway value, and in the same status yellow
// the sheets use, so a flag reads as a caveat on the approval above it.
function flagsHtml(flags: string | undefined): string {
  const list = (flags ?? '').split(',').map((f) => f.trim()).filter(Boolean);
  if (!list.length) return '';
  return (
    '<div title="Governance flags — findings about how this approval was handled. See the glossary."' +
    ' style="display:flex;flex-wrap:wrap;gap:4px 10px;justify-content:flex-end;margin:1px 0 2px;cursor:help;">' +
    list
      .map(
        (f) =>
          '<span style="display:inline-flex;align-items:center;gap:4px;font-size:9.5px;font-weight:600;color:var(--ci-flag);">' +
          '<span style="width:5px;height:5px;border-radius:50%;background:var(--ci-flag);display:inline-block;"></span>' +
          f +
          '</span>',
      )
      .join('') +
    '</div>'
  );
}

function row(key: string, value: string): string {
  return (
    '<div style="display:flex;justify-content:space-between;gap:12px;font-size:10px;line-height:1.6;">' +
    '<span style="color:var(--ci-ink-dim);">' + key + '</span>' +
    '<span style="color:var(--ci-ink);text-align:right;">' + value + '</span>' +
    '</div>'
  );
}

// How far this row has been walked, shown on every popup.
//
// The tracker's own standard (FACT-CHECKING-GUIDE) is that nothing is quotable
// until a person has reached a primary record, an official register or a named
// official. Most rows have not been, and a popup that lists Status, Operator and
// Capacity with no provenance implies an authority the record does not carry.
// So the footer states the sourcing plainly. A project that asks planning systems
// to disclose has to disclose the limits of its own evidence, and saying so is
// the argument rather than a weakness.
//
// It also flags approximate coordinates: many positions are street- or
// locality-level geocodes, and a pin that looks surveyed invites a reader to
// check it against an address and find it off by a suburb.
function provenanceHtml(p: Record<string, string>): string {
  const verified = p.classifiedBy === 'Human-verified';
  const conf = Number(p.confidence);
  const bits: string[] = [];

  if (verified) {
    bits.push('verified against ' + (p.evidenceRung ? p.evidenceRung.toLowerCase() : 'a primary source'));
  } else if (p.classifiedBy) {
    bits.push(p.classifiedBy === 'Agent' ? 'compiled by agent, not yet human-verified' : 'compiled by hand, not yet verified to a primary source');
  } else {
    bits.push('sourcing not yet assessed');
  }
  if (Number.isFinite(conf) && conf > 0) bits.push('confidence ' + conf.toFixed(2));
  if (p.approxLocation === 'true' || p.approxLocation === true as unknown as string) bits.push('location approximate');

  const tint = verified ? 'var(--ci-verified)' : 'var(--ci-ink-dim)';
  return (
    '<div title="How far this claim has been walked. See the glossary." ' +
    'style="margin-top:8px;padding-top:6px;border-top:1px solid #1e231d;color:' + tint +
    ';font-size:9px;line-height:1.5;letter-spacing:0.04em;">' +
    bits.join(' · ') +
    '</div>'
  );
}

// Ownership-transfer lifecycle infographic (AirTrunk prototype). Shown only for
// sites where the land→owner journey is mapped (a Landowner is set), so it reads
// as the *transfer* story — Australian land, offshore owner — not clutter. The
// point is the flag flip between the Land stage (🇦🇺) and the Owner stage.
function lifecycleHtml(p: Record<string, string>): string {
  if (!p.landowner) return '';
  const ownerKey = p.ownershipCountryKey || 'other';
  const ownerFlag = COUNTRY_FLAG[ownerKey] ?? '🌐';
  const offshore = ownerKey !== 'au' && ownerKey !== 'other';
  const owner = p.ultimateOwner || p.ownershipCountry || '—';

  type Stage = { flag: string; label: string; val: string; hot?: boolean };
  const stages: Stage[] = [{ flag: '🇦🇺', label: 'Land', val: p.landowner }];
  if (p.operator) stages.push({ flag: '🏢', label: 'Operator', val: p.operator });
  stages.push({ flag: ownerFlag, label: offshore ? 'Owner — offshore' : 'Owner', val: owner, hot: offshore });

  const steps = stages
    .map((s, i) =>
      '<div style="display:flex;align-items:flex-start;gap:7px;">' +
      '<span style="font-size:12px;line-height:1.25;">' + s.flag + '</span>' +
      '<div style="flex:1;min-width:0;">' +
      '<span style="font-size:8px;letter-spacing:0.1em;text-transform:uppercase;color:var(--ci-ink-dim);">' + s.label + '</span>' +
      '<div style="font-size:10px;color:' + (s.hot ? 'var(--ci-hot)' : 'var(--ci-ink)') + ';line-height:1.3;">' + s.val + '</div>' +
      '</div></div>' +
      (i < stages.length - 1 ? '<div style="height:9px;border-left:1px solid #333;margin-left:6px;"></div>' : ''),
    )
    .join('');

  const dates = [
    p.announcementDate && 'announced ' + p.announcementDate,
    p.approvalDate && 'approved ' + p.approvalDate,
  ].filter(Boolean).join('  ·  ');
  const dateLine = dates
    ? '<div style="font-size:9px;color:var(--ci-ink-dim);margin-top:6px;">' + dates + '</div>'
    : '';

  return (
    '<div style="margin-top:8px;padding-top:8px;border-top:1px solid #333;">' +
    '<div style="font-size:8px;letter-spacing:0.15em;text-transform:uppercase;color:var(--ci-ink-dim);margin-bottom:6px;">Ownership lifecycle</div>' +
    steps + dateLine +
    '</div>'
  );
}

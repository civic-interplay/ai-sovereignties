// Does every site on the live map have street detail in the saved background?
//
//     node scripts/basemap/check-detail.mjs            checks the live site list
//     node scripts/basemap/check-detail.mjs file.json  checks a saved copy of it
//
// Ends with 0 if all is well, 1 if any site needs a refresh, 2 if the check
// itself could not run. Changes nothing.
import { appendFileSync, readFileSync } from 'node:fs';

const SITES = 'https://datacentres.civicinterplay.io/api/sites';
const AROUND = 0.02; // degrees, about 2 km: the least detail a site should have around it

async function liveSites() {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(SITES, {
        headers: { 'User-Agent': 'civic-interplay-map-check' },
        signal: AbortSignal.timeout(30_000),
      });
      if (!r.ok) throw new Error(`the site list answered ${r.status}`);
      return await r.json();
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((done) => setTimeout(done, 5_000));
    }
  }
}

async function main() {
  const file = process.argv[2];
  const { build, maxzoom, tiles } = JSON.parse(readFileSync(new URL('../../public/basemap/index.json', import.meta.url), 'utf8'));
  const { features } = file ? JSON.parse(readFileSync(file, 'utf8')) : await liveSites();
  const points = (features ?? []).filter((f) => f.geometry?.type === 'Point');
  // An empty list means something is wrong, not that everything is covered.
  if (!points.length) throw new Error('the site list has no sites in it');

  const n = 2 ** maxzoom;
  const column = (lon) => Math.floor(((lon + 180) / 360) * n);
  const row = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
  const saved = (x, y) => tiles[maxzoom]?.[x]?.includes(y) ?? false;

  const missing = [];
  for (const { geometry, properties } of points) {
    const [lon, lat] = geometry.coordinates;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) throw new Error(`unreadable location for ${properties?.name}`);
    let edge = false;
    for (let x = column(lon - AROUND); x <= column(lon + AROUND); x++) {
      for (let y = row(lat + AROUND); y <= row(lat - AROUND); y++) edge ||= !saved(x, y);
    }
    const none = !saved(column(lon), row(lat));
    if (none || edge) {
      const name = String(properties?.name ?? 'Unnamed site').replace(/\s+/g, ' ');
      missing.push(`- ${name} (${lat.toFixed(3)}, ${lon.toFixed(3)}): ${none ? 'no street detail' : 'street detail stops within about 2 km'}`);
    }
  }

  const date = String(build).replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3');
  const report = missing.length
    ? [`## ${missing.length} of ${points.length} sites need street detail`, '', ...missing, '',
        `The background copy is dated ${date}. To refresh it, see docs/OPEN-MAP.md.`]
    : ['## Every site has street detail', '', `${points.length} sites checked against the background copy dated ${date}.`];
  return { text: report.join('\n'), code: missing.length ? 1 : 0 };
}

const { text, code } = await main().catch((e) => ({
  text: `## The check could not run\n\nThis says nothing about the map either way. Reason: ${e.message}`,
  code: 2,
}));
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
process.exitCode = code;

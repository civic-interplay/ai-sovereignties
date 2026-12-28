// The open background map: OpenStreetMap data, saved as small tiles in
// public/basemap/ by scripts/basemap/build-tiles.py and drawn by MapLibre.
// Nothing here needs an account, a key or another company's server.
import { addProtocol, setWorkerUrl, type LayerSpecification, type StyleSpecification } from 'maplibre-gl';

export const MAP_FONT = ['Noto Sans Medium'];
export const NO_CLOSER_TILE = 'No closer tile saved here';

type Index = { maxzoom: number; tiles: Record<string, Record<string, number[]>> };
let index: Promise<Index> | null = null;
let ready = false;

/** Tell MapLibre where its worker is, and how to read the saved tiles. */
export function setUpBasemap() {
  if (ready) return;
  ready = true;
  setWorkerUrl(new URL('/maplibre/maplibre-gl-worker.mjs', window.location.origin).href);
  addProtocol('saved', async ({ url }, abort) => {
    index ??= fetch('/basemap/index.json').then((r) => {
      if (!r.ok) throw new Error(`Background map list: ${r.status}`);
      return r.json() as Promise<Index>;
    });
    index.catch(() => { index = null; });
    const [z, x, y] = url.replace('saved://', '').split('/');
    // Full detail is only saved near sites. An error here makes MapLibre keep
    // drawing the wider tile above, which is what we want everywhere else.
    if (!(await index).tiles[z]?.[x]?.includes(Number(y))) throw new Error(NO_CLOSER_TILE);
    const r = await fetch(`/basemap/tiles/${z}/${x}/${y}.mvt`, { signal: abort.signal });
    if (!r.ok) throw new Error(`Background tile: ${r.status}`);
    return { data: await r.arrayBuffer() };
  });
}

const INK = {
  light: {
    sea: '#d3dade', land: '#f4f4f2', minor: '#ffffff', major: '#ffffff', casing: '#c4c6c1',
    rail: '#cfcfca', border: '#a9aca8', place: '#4d534f', small: '#6b716d', water: '#64757e', halo: '#ffffff',
  },
  // The dot colours were checked against #0a0c0b, so the land keeps that value.
  dark: {
    sea: '#1a1f21', land: '#0a0c0b', minor: '#232826', major: '#353b38', casing: '#0a0c0b',
    rail: '#2b302e', border: '#5a625d', place: '#b9c0bb', small: '#8f9792', water: '#7d8a90', halo: '#0a0c0b',
  },
};

export function basemapStyle(light: boolean): StyleSpecification {
  const c = light ? INK.light : INK.dark;
  const src = { source: 'saved' } as const;
  const label = ['coalesce', ['get', 'name:en'], ['get', 'name']];
  const name = ['match', label, 'East Timor', 'Timor-Leste', label] as unknown as string;
  const width = (...stops: number[]) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as number;
  const kind = (...k: string[]) => ['in', ['get', 'kind'], ['literal', k]];
  const layers = [
    { id: 'bg-sea', type: 'background', paint: { 'background-color': c.sea } },
    { id: 'bg-land', type: 'fill', ...src, 'source-layer': 'earth', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': c.land } },
    { id: 'bg-water', type: 'fill', ...src, 'source-layer': 'water', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': c.sea } },
    { id: 'bg-river', type: 'line', ...src, 'source-layer': 'water', minzoom: 8, filter: ['all', ['==', ['geometry-type'], 'LineString'], kind('river', 'stream', 'canal')], paint: { 'line-color': c.sea, 'line-width': width(8, 0.6, 14, 2.5) } },
    { id: 'bg-rail', type: 'line', ...src, 'source-layer': 'roads', minzoom: 9, filter: kind('rail'), paint: { 'line-color': c.rail, 'line-width': width(9, 0.5, 14, 1.6) } },
    { id: 'bg-road-minor', type: 'line', ...src, 'source-layer': 'roads', minzoom: 11, filter: kind('minor_road', 'medium_road', 'other'), layout: { 'line-cap': 'round' }, paint: { 'line-color': light ? c.casing : c.minor, 'line-width': width(11, 0.4, 14, 2, 17, 8) } },
    { id: 'bg-road-major-edge', type: 'line', ...src, 'source-layer': 'roads', minzoom: 6, filter: kind('major_road', 'highway'), layout: { 'line-cap': 'round' }, paint: { 'line-color': c.casing, 'line-width': width(6, 1, 10, 2.6, 14, 6, 17, 18) } },
    { id: 'bg-road-major', type: 'line', ...src, 'source-layer': 'roads', minzoom: 6, filter: kind('major_road', 'highway'), layout: { 'line-cap': 'round' }, paint: { 'line-color': c.major, 'line-width': width(6, 0.5, 10, 1.4, 14, 4, 17, 15) } },
    { id: 'bg-country', type: 'line', ...src, 'source-layer': 'boundaries', filter: kind('country'), paint: { 'line-color': c.border, 'line-width': 0.9 } },
    { id: 'bg-state', type: 'line', ...src, 'source-layer': 'boundaries', minzoom: 3, filter: kind('region'), paint: { 'line-color': c.border, 'line-width': 0.8, 'line-dasharray': [3, 2] } },
    { id: 'bg-road-name', type: 'symbol', ...src, 'source-layer': 'roads', minzoom: 12.5, filter: kind('major_road', 'highway', 'medium_road'), layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 10.5 }, paint: { 'text-color': c.small, 'text-halo-color': c.halo, 'text-halo-width': 1.3 } },
    { id: 'bg-sea-name', type: 'symbol', ...src, 'source-layer': 'water', filter: ['all', ['==', ['geometry-type'], 'Point'], kind('ocean', 'sea', 'bay')], layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-letter-spacing': 0.08, 'text-max-width': 7 }, paint: { 'text-color': c.water, 'text-halo-color': c.sea, 'text-halo-width': 1 } },
    { id: 'bg-suburb', type: 'symbol', ...src, 'source-layer': 'places', minzoom: 10, filter: kind('neighbourhood', 'macrohood'), layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-max-width': 7 }, paint: { 'text-color': c.small, 'text-halo-color': c.halo, 'text-halo-width': 1.3 } },
    { id: 'bg-town', type: 'symbol', ...src, 'source-layer': 'places', minzoom: 3, filter: ['all', kind('locality'), ['<=', ['coalesce', ['get', 'min_zoom'], 0], ['+', ['zoom'], 1]]], layout: { 'text-field': name, 'text-font': ['Noto Sans Medium'], 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10.5, 9, 13, 13, 15], 'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'population_rank'], 0]], 'text-max-width': 8 }, paint: { 'text-color': c.place, 'text-halo-color': c.halo, 'text-halo-width': 1.4 } },
    { id: 'bg-state-name', type: 'symbol', ...src, 'source-layer': 'places', minzoom: 3, maxzoom: 7, filter: kind('region'), layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-transform': 'uppercase', 'text-letter-spacing': 0.1, 'text-max-width': 7 }, paint: { 'text-color': c.small, 'text-halo-color': c.halo, 'text-halo-width': 1.3 } },
    { id: 'bg-country-name', type: 'symbol', ...src, 'source-layer': 'places', maxzoom: 5, filter: kind('country'), layout: { 'text-field': name, 'text-font': ['Noto Sans Medium'], 'text-size': 12.5, 'text-max-width': 7 }, paint: { 'text-color': c.place, 'text-halo-color': c.halo, 'text-halo-width': 1.4 } },
  ];
  return {
    version: 8,
    projection: { type: 'globe' },
    glyphs: `${window.location.origin}/basemap/fonts/{fontstack}/{range}.pbf`,
    sources: {
      saved: {
        type: 'vector', tiles: ['saved://{z}/{x}/{y}'], minzoom: 0, maxzoom: 13,
        attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · <a href="https://protomaps.com" target="_blank" rel="noreferrer">Protomaps</a>',
      },
    },
    layers: layers as unknown as LayerSpecification[],
  };
}

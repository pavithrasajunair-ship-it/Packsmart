import type { WardrobeCategory, WardrobeItem, WeatherReport } from '../types';

/**
 * Rule-based outfit ideas from the user's own closet. This is not AI: it ranks
 * pieces by their warmth and occasion tags, then assembles complete looks.
 */

export type Climate = 'Warm' | 'Mild' | 'Cold';

export const OCCASIONS: Array<{ label: string; tags: string[] }> = [
  { label: 'Sightseeing', tags: ['sightseeing', 'city', 'casual', 'driving'] },
  { label: 'Dinner', tags: ['dining', 'dinner', 'event', 'evening'] },
  { label: 'Travel day', tags: ['travel', 'flight', 'casual'] },
  { label: 'Work', tags: ['business', 'work', 'office', 'meeting'] },
  { label: 'Beach', tags: ['beach', 'resort', 'swim'] },
  { label: 'Outdoors', tags: ['adventure', 'hiking', 'outdoor', 'rain'] },
];

export function climateFromWeather(weather: WeatherReport | null | undefined): Climate | null {
  if (!weather) return null;
  const high = weather.summary.avgHigh;
  if (high >= 25) return 'Warm';
  if (high >= 15) return 'Mild';
  return 'Cold';
}

function score(item: WardrobeItem, climate: Climate, tags: string[]): number {
  let s = 0;
  if (item.warmth === 'All-Season') s += 2;
  if (item.warmth === 'Warm Weather') s += climate === 'Warm' ? 3 : climate === 'Mild' ? 0 : -5;
  if (item.warmth === 'Cool & Cold') s += climate === 'Cold' ? 3 : climate === 'Mild' ? 1 : -5;
  const own = item.activities.map((a) => a.toLowerCase());
  if (own.some((a) => tags.some((t) => a.includes(t)))) s += 4;
  return s;
}

export interface ClosetLook {
  key: string;
  items: WardrobeItem[];
}

export function suggestLooks(
  wardrobe: WardrobeItem[],
  occasion: string,
  climate: Climate,
  rainy: boolean,
  count = 3
): ClosetLook[] {
  const tags = OCCASIONS.find((o) => o.label === occasion)?.tags ?? [];
  const ranked = (category: WardrobeCategory) =>
    wardrobe
      .filter((w) => w.category === category)
      .map((w) => ({ w, s: score(w, climate, tags) }))
      .filter((x) => x.s > -3)
      .sort((a, b) => b.s - a.s);

  const tops = ranked('Tops');
  const bottoms = ranked('Bottoms');
  const dresses = ranked('Dresses');
  const shoes = ranked('Footwear');
  const layers = ranked('Outerwear');
  const extras = ranked('Accessories');

  // A base is either a dress or a top with a bottom, best combined score first.
  const bases: Array<{ items: WardrobeItem[]; s: number }> = [];
  dresses.slice(0, 4).forEach((d) => bases.push({ items: [d.w], s: d.s }));
  tops.slice(0, 5).forEach((t, i) =>
    bottoms.slice(0, 5).forEach((b, j) => {
      bases.push({ items: [t.w, b.w], s: (t.s + b.s) / 2 - (i + j) * 0.01 });
    })
  );
  bases.sort((a, b) => b.s - a.s);

  const used = new Set<string>();
  const looks: ClosetLook[] = [];
  for (const base of bases) {
    if (looks.length >= count) break;
    if (base.items.some((i) => used.has(i.id))) continue;
    base.items.forEach((i) => used.add(i.id));
    const n = looks.length;
    const items = [...base.items];
    if (shoes.length) items.push(shoes[n % Math.min(2, shoes.length)].w);
    const wantsLayer = climate === 'Cold' || rainy || (climate === 'Mild' && (occasion === 'Work' || occasion === 'Dinner'));
    if (wantsLayer && layers.length) {
      const rainShell = rainy ? layers.find((l) => /rain|shell|waterproof/i.test(l.w.name)) : undefined;
      items.push((rainShell ?? layers[n % Math.min(2, layers.length)]).w);
    }
    if (extras.length) items.push(extras[n % extras.length].w);
    looks.push({ key: items.map((i) => i.id).join('|'), items });
  }
  return looks;
}

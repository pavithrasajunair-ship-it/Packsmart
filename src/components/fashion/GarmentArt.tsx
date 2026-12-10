import React, { useId } from 'react';
import type { WardrobeCategory, WardrobeItem } from '../../types';

export type GarmentShape =
  | 'tee' | 'shirt' | 'knit' | 'polo'
  | 'trousers' | 'shorts' | 'skirt'
  | 'sundress' | 'wrapdress'
  | 'sneaker' | 'sandal' | 'boot'
  | 'blazer' | 'jacket' | 'shell'
  | 'sunglasses' | 'scarf' | 'hat' | 'bag';

/** Pick a silhouette from the words in a garment's name, falling back to its category. */
export function shapeFor(name: string, category: WardrobeCategory | string): GarmentShape {
  const n = name.toLowerCase();
  const has = (...words: string[]) => words.some((w) => n.includes(w));
  switch (category) {
    case 'Tops':
      if (has('polo')) return 'polo';
      if (has('knit', 'sweater', 'merino', 'hoodie', 'pullover', 'fleece', 'cardigan')) return 'knit';
      if (has('tee', 't-shirt', 'tank')) return 'tee';
      return has('shirt', 'blouse') ? 'shirt' : 'tee';
    case 'Bottoms':
      if (has('short')) return 'shorts';
      if (has('skirt')) return 'skirt';
      return 'trousers';
    case 'Dresses':
      return has('wrap', 'evening', 'gown') ? 'wrapdress' : 'sundress';
    case 'Footwear':
      if (has('sandal', 'slide', 'flip', 'slip-on')) return 'sandal';
      if (has('boot')) return 'boot';
      return 'sneaker';
    case 'Outerwear':
      if (has('blazer', 'suit', 'coat')) return 'blazer';
      if (has('rain', 'shell', 'wind', 'parka')) return 'shell';
      return 'jacket';
    default:
      if (has('glass', 'shades')) return 'sunglasses';
      if (has('scarf', 'stole', 'shawl')) return 'scarf';
      if (has('hat', 'cap', 'beanie')) return 'hat';
      return 'bag';
  }
}

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

interface Parts {
  body: string[];
  seams?: string[];
  dots?: Array<[number, number, number]>;
}

const SHAPES: Record<GarmentShape, Parts> = {
  tee: {
    body: ['M42 20 L22 28 L10 48 L25 57 L33 46 L32 100 Q60 105 88 100 L87 46 L95 57 L110 48 L98 28 L78 20 Q60 34 42 20 Z'],
    seams: ['M45 22 Q60 38 75 22', 'M33 94 Q60 99 87 94'],
  },
  shirt: {
    body: ['M43 17 L24 25 L13 80 L25 83 L34 45 L31 103 Q60 109 89 103 L86 45 L95 83 L107 80 L96 25 L77 17 L60 24 Z'],
    seams: ['M43 17 L52 34 L60 24 L68 34 L77 17', 'M60 24 L60 105', 'M69 48 h13 v12 h-13 Z', 'M15 74 l11 3', 'M105 74 l-11 3'],
    dots: [[64, 40, 1.5], [64, 54, 1.5], [64, 68, 1.5], [64, 82, 1.5], [64, 96, 1.5]],
  },
  knit: {
    body: ['M43 19 L26 25 L12 88 L26 92 L35 50 L34 101 L86 101 L85 50 L94 92 L108 88 L94 25 L77 19 Q60 30 43 19 Z'],
    seams: ['M44 20 Q60 36 76 20', 'M34 92 H86', 'M42 92 v9', 'M51 92 v9', 'M60 92 v9', 'M69 92 v9', 'M78 92 v9', 'M14 80 l13 4', 'M106 80 l-13 4', 'M35 50 L32 30', 'M85 50 L88 30'],
  },
  polo: {
    body: ['M43 19 L23 27 L12 52 L27 59 L34 47 L33 101 Q60 105 87 101 L86 47 L93 59 L108 52 L97 27 L77 19 L60 25 Z'],
    seams: ['M43 19 L50 33 L60 25 L70 33 L77 19', 'M56 28 v26 h8 v-26', 'M15 46 l14 7', 'M105 46 l-14 7'],
    dots: [[60, 36, 1.4], [60, 46, 1.4]],
  },
  trousers: {
    body: ['M37 12 H83 L92 108 H68 L60 46 L52 108 H28 Z'],
    seams: ['M37 21 H83', 'M60 21 V46', 'M44 21 Q43 34 33 37', 'M76 21 Q77 34 87 37', 'M46 40 L40 104', 'M74 40 L80 104'],
    dots: [[60, 16.5, 1.8]],
  },
  shorts: {
    body: ['M34 30 H86 L96 82 L69 86 L60 62 L51 86 L24 82 Z'],
    seams: ['M34 40 H86', 'M60 40 V62', 'M44 40 Q43 52 31 54', 'M76 40 Q77 52 89 54', 'M54 36 q6 10 -2 16', 'M66 36 q-6 10 2 16'],
  },
  skirt: {
    body: ['M42 22 H78 L98 98 Q60 108 22 98 Z'],
    seams: ['M42 30 H78', 'M52 30 L42 101', 'M60 30 V103', 'M68 30 L78 101'],
  },
  sundress: {
    body: ['M45 10 L49 10 L52 28 Q60 36 68 28 L71 10 L75 10 L77 42 L72 52 L95 107 Q60 116 25 107 L48 52 L43 42 Z'],
    seams: ['M48 52 Q60 56 72 52', 'M55 56 L45 108', 'M65 56 L75 108', 'M60 57 V111'],
  },
  wrapdress: {
    body: ['M44 13 L28 20 L22 50 L33 54 L40 38 L45 58 L30 108 Q60 114 90 108 L75 58 L80 38 L87 54 L98 50 L92 20 L76 13 L60 30 Z'],
    seams: ['M44 13 L68 56', 'M76 13 L56 46', 'M45 58 Q60 63 75 58', 'M68 58 Q74 76 66 92', 'M68 58 L40 108'],
  },
  sneaker: {
    body: ['M12 62 Q14 46 30 46 L48 56 Q58 44 64 46 L78 62 Q92 68 104 72 Q112 76 110 86 H14 Q10 76 12 62 Z'],
    seams: ['M11 78 H110', 'M48 56 L58 66', 'M55 52 L67 63', 'M62 48 L74 61', 'M16 56 Q26 62 24 78', 'M88 68 Q84 74 86 78'],
  },
  sandal: {
    body: ['M10 78 Q14 70 34 72 L92 72 Q112 72 110 82 Q108 90 90 88 L24 88 Q10 88 10 78 Z', 'M44 73 Q52 46 72 48 Q84 52 86 73 L74 73 Q70 60 64 60 Q58 61 55 73 Z', 'M18 73 Q20 50 30 52 L36 73 L29 73 L27 62 L25 73 Z'],
    seams: ['M13 83 H107'],
  },
  boot: {
    body: ['M36 22 H66 L68 62 Q76 70 96 74 Q106 78 104 90 H34 Q30 60 36 22 Z'],
    seams: ['M33 82 H105', 'M37 30 H66', 'M58 42 L68 46', 'M58 52 L69 56'],
  },
  blazer: {
    body: ['M44 15 L25 23 L12 90 L26 94 L35 50 L31 105 H89 L85 50 L94 94 L108 90 L95 23 L76 15 L60 22 Z'],
    seams: ['M44 15 L48 40 L56 38 L60 66', 'M76 15 L72 40 L64 38 L60 66', 'M60 66 V105', 'M37 80 H50', 'M70 80 H83', 'M71 52 h10'],
    dots: [[56, 72, 2], [56, 86, 2]],
  },
  jacket: {
    body: ['M43 17 L25 25 L12 86 L27 90 L35 48 L34 100 H86 L85 48 L93 90 L108 86 L95 25 L77 17 L60 24 Z'],
    seams: ['M43 17 L52 30 L60 24 L68 30 L77 17', 'M60 24 V100', 'M34 90 H86', 'M42 66 l8 12', 'M78 66 l-8 12'],
  },
  shell: {
    body: ['M45 28 Q38 6 60 6 Q82 6 75 28 L95 34 L109 90 L94 94 L85 56 L87 105 H33 L35 56 L26 94 L11 90 L25 34 Z'],
    seams: ['M48 28 Q60 40 72 28 Q70 14 60 14 Q50 14 48 28', 'M60 34 V105', 'M40 78 l10 -8', 'M80 78 l-10 -8', 'M33 97 H87'],
  },
  sunglasses: {
    body: ['M14 50 Q32 42 52 50 Q54 76 34 78 Q14 76 14 50 Z', 'M68 50 Q88 42 106 50 Q106 76 86 78 Q66 76 68 50 Z', 'M50 52 Q60 44 70 52 L69 57 Q60 50 51 57 Z', 'M14 50 L6 44 L8 40 L18 47 Z', 'M106 50 L114 44 L112 40 L102 47 Z'],
    seams: ['M22 54 Q28 50 36 51', 'M76 54 Q82 50 90 51'],
  },
  scarf: {
    body: ['M40 14 Q60 4 80 14 Q92 24 76 38 L90 100 L68 106 L60 52 L50 106 L28 100 L44 38 Q28 24 40 14 Z M48 18 Q60 30 72 18 Q60 12 48 18 Z'],
    seams: ['M33 92 L52 96', 'M87 92 L69 96', 'M46 38 Q60 46 74 38', 'M31 101 l-1 7', 'M39 103 l-1 7', 'M47 105 l-1 7', 'M71 105 l1 7', 'M79 103 l1 7', 'M87 101 l1 7'],
  },
  hat: {
    body: ['M36 70 Q34 30 60 30 Q86 30 84 70 Z', 'M12 76 Q60 60 108 76 Q104 90 60 90 Q16 90 12 76 Z'],
    seams: ['M36 66 Q60 74 84 66'],
  },
  bag: {
    body: ['M24 46 H96 L102 102 Q60 108 18 102 Z', 'M42 46 Q42 20 60 20 Q78 20 78 46 L71 46 Q71 28 60 28 Q49 28 49 46 Z'],
    seams: ['M23 58 H97', 'M54 58 v10 h12 v-10'],
  },
};

/** Soft drape lines, placed per silhouette family so cloth looks gathered rather than flat. */
function foldsFor(shape: GarmentShape): string[] {
  switch (shape) {
    case 'tee': case 'shirt': case 'knit': case 'polo': case 'blazer': case 'jacket': case 'shell':
      return ['M38 52 Q44 72 36 98', 'M82 52 Q76 72 84 98', 'M52 58 Q56 78 50 100', 'M70 60 Q66 80 72 100', 'M26 40 Q32 46 30 54', 'M94 40 Q88 46 90 54'];
    case 'trousers': case 'shorts':
      return ['M44 36 Q46 70 42 108', 'M76 36 Q74 70 78 108', 'M56 44 Q58 70 54 100', 'M64 44 Q62 70 66 100', 'M36 40 Q42 44 40 52'];
    case 'sundress': case 'wrapdress': case 'skirt':
      return ['M48 50 Q40 80 30 108', 'M60 52 Q60 84 58 110', 'M72 50 Q80 80 90 108', 'M54 56 Q50 84 44 108', 'M66 56 Q70 84 76 108'];
    case 'scarf':
      return ['M44 40 Q50 70 44 100', 'M76 40 Q70 70 76 100'];
    default:
      return [];
  }
}

/** A drawn garment tinted with the piece's real colour, shaded like cloth: weave, folds, edge shadow and stitching. */
export const GarmentShapeArt: React.FC<{
  shape: GarmentShape;
  color: string;
  className?: string;
  title?: string;
}> = ({ shape, color, className = '', title }) => {
  const id = useId().replace(/:/g, '');
  const parts = SHAPES[shape];
  const light = luminance(color) > 0.55;
  const hard = shape === 'sneaker' || shape === 'sandal' || shape === 'boot' || shape === 'sunglasses' || shape === 'bag' || shape === 'hat';
  const stitch = light ? 'rgba(40,34,30,0.5)' : 'rgba(255,255,255,0.5)';
  const folds = foldsFor(shape);
  // Weave speckle is dark on pale cloth and pale on dark cloth, so the texture always reads.
  const weave = light ? '0 0 0' : '1 1 1';
  const [wr, wg, wb] = weave.split(' ');
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ filter: 'drop-shadow(0 14px 10px rgba(0,10,50,0.34))', overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={`g${id}`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={light ? 0.5 : 0.3} />
          <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#020a30" stopOpacity={light ? 0.34 : 0.5} />
        </linearGradient>
        <radialGradient id={`r${id}`} cx="0.3" cy="0.22" r="0.75">
          <stop offset="0" stopColor="#fff" stopOpacity={hard ? 0.6 : 0.28} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <filter id={`w${id}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency={hard ? '0.5 0.9' : '1.6 1.0'} numOctaves="2" seed="7" result="n" />
          <feColorMatrix in="n" type="matrix" values={`0 0 0 0 ${wr}  0 0 0 0 ${wg}  0 0 0 0 ${wb}  0 0 0 ${hard ? 0.5 : 1.15} ${hard ? -0.2 : -0.42}`} />
        </filter>
        <filter id={`i${id}`} x="-10%" y="-10%" width="120%" height="120%">
          <feComponentTransfer in="SourceAlpha" result="inv"><feFuncA type="table" tableValues="1 0" /></feComponentTransfer>
          <feGaussianBlur in="inv" stdDeviation="3.4" result="b" />
          <feOffset in="b" dx="1" dy="2.4" result="o" />
          <feComposite in="o" in2="SourceAlpha" operator="in" result="s" />
          <feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0.02  0 0 0 0 0.12  0 0 0 0.62 0" />
        </filter>
        <filter id={`f${id}`}><feGaussianBlur stdDeviation="1.5" /></filter>
        <clipPath id={`c${id}`}>
          {parts.body.map((d) => <path key={d} d={d} clipRule="evenodd" />)}
        </clipPath>
      </defs>
      {parts.body.map((d) => <path key={d} d={d} fill={color} fillRule="evenodd" />)}
      <g clipPath={`url(#c${id})`}>
        <rect x="-10" y="-10" width="140" height="140" filter={`url(#w${id})`} opacity={light ? 0.2 : 0.14} />
        <rect x="-10" y="-10" width="140" height="140" fill={`url(#g${id})`} />
        <rect x="-10" y="-10" width="140" height="140" fill={`url(#r${id})`} />
        <g filter={`url(#f${id})`} fill="none" strokeLinecap="round">
          {folds.map((d) => <path key={`d${d}`} d={d} stroke="#020a30" strokeOpacity={light ? 0.2 : 0.4} strokeWidth="3.2" />)}
          {folds.map((d, i) => <path key={`l${d}`} d={d} transform={`translate(${i % 2 ? -2.6 : 2.6} 0)`} stroke="#fff" strokeOpacity={light ? 0.5 : 0.2} strokeWidth="1.8" />)}
        </g>
        {parts.body.map((d) => <path key={`s${d}`} d={d} fill="#000" fillRule="evenodd" filter={`url(#i${id})`} />)}
      </g>
      {parts.body.map((d) => <path key={`o${d}`} d={d} fill="none" fillRule="evenodd" stroke="rgba(0,6,40,0.34)" strokeWidth="0.8" strokeLinejoin="round" />)}
      <g fill="none" stroke={stitch} strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1.6 2.2">
        {parts.seams?.map((d) => <path key={d} d={d} />)}
      </g>
      {parts.dots?.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={stitch} />)}
    </svg>
  );
};

/** A wardrobe piece: the user's own photo when there is one, otherwise a drawing of it. */
export const GarmentThumb: React.FC<{
  item: WardrobeItem;
  photos?: Record<string, string>;
  className?: string;
  padding?: string;
}> = ({ item, photos, className = '', padding = '10%' }) => {
  const photo = item.photoId ? photos?.[item.photoId] : undefined;
  return (
    <span className={`flex items-center justify-center overflow-hidden ${className}`}>
      {photo ? (
        <img src={photo} alt={item.name} loading="lazy" decoding="async" draggable={false} className="w-full h-full object-cover" />
      ) : (
        <span className="block w-full h-full" style={{ padding }}>
          <GarmentShapeArt shape={shapeFor(item.name, item.category)} color={item.colorHex} className="w-full h-full" title={item.name} />
        </span>
      )}
    </span>
  );
};

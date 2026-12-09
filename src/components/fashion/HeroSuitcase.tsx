import React, { useEffect, useMemo, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from 'motion/react';
import type { WardrobeItem } from '../../types';
import { GarmentShapeArt, shapeFor, type GarmentShape } from './GarmentArt';

interface Piece {
  id: string;
  label: string;
  node: React.ReactNode;
  /** Resting place around the case, in % of the stage. */
  x: number;
  y: number;
  w: number;
  rotate: number;
  depth: number;
}

/** Spots around the open case, and where each piece lands inside it. */
const SPOTS = [
  { x: 0, y: 5, w: 26, rotate: -14, depth: 30 },
  { x: 73, y: 2, w: 25, rotate: 12, depth: 22 },
  { x: -1, y: 44, w: 21, rotate: 9, depth: 44 },
  { x: 79, y: 38, w: 22, rotate: -10, depth: 36 },
  { x: 33, y: -1, w: 21, rotate: 5, depth: 14 },
  { x: 77, y: 71, w: 22, rotate: 14, depth: 52 },
  { x: 1, y: 74, w: 20, rotate: -8, depth: 48 },
];
const LANDING = [
  { x: 22, y: 62 }, { x: 40, y: 60 }, { x: 58, y: 62 }, { x: 30, y: 68 },
  { x: 50, y: 69 }, { x: 62, y: 70 }, { x: 18, y: 70 },
];

const DEMO: Array<{ shape: GarmentShape; color: string; label: string }> = [
  { shape: 'shirt', color: '#C5BCFF', label: 'Linen shirt' },
  { shape: 'sundress', color: '#FFB797', label: 'Sundress' },
  { shape: 'sneaker', color: '#F4F1EC', label: 'Sneakers' },
  { shape: 'trousers', color: '#D8CDB8', label: 'Trousers' },
  { shape: 'sunglasses', color: '#7A5438', label: 'Sunglasses' },
];

const Passport = () => (
  <svg viewBox="0 0 80 104" className="w-full" aria-hidden="true" style={{ filter: 'drop-shadow(0 12px 10px rgba(45,32,92,0.25))' }}>
    <rect x="6" y="4" width="68" height="96" rx="8" fill="#2A2640" />
    <circle cx="40" cy="44" r="18" fill="none" stroke="#FFCDB5" strokeWidth="2" />
    <path d="M22 44h36M40 26c-11 11-11 25 0 36M40 26c11 11 11 25 0 36" fill="none" stroke="#FFCDB5" strokeWidth="1.6" />
    <rect x="22" y="76" width="36" height="4" rx="2" fill="#FFCDB5" />
  </svg>
);

const Camera = () => (
  <svg viewBox="0 0 110 84" className="w-full" aria-hidden="true" style={{ filter: 'drop-shadow(0 12px 10px rgba(45,32,92,0.25))' }}>
    <rect x="30" y="6" width="34" height="18" rx="5" fill="#BDD8F4" />
    <rect x="6" y="18" width="98" height="60" rx="12" fill="#FCFAFD" />
    <rect x="6" y="34" width="98" height="28" fill="#2A2640" />
    <circle cx="55" cy="48" r="24" fill="#D9D0F7" />
    <circle cx="55" cy="48" r="16" fill="#1B1926" />
    <circle cx="49" cy="42" r="5" fill="#BDD8F4" opacity="0.8" />
    <circle cx="90" cy="27" r="4" fill="#FF9F7A" />
  </svg>
);

const FloatingPiece: React.FC<{
  piece: Piece;
  index: number;
  packed: boolean;
  mx: MotionValue<number>;
  my: MotionValue<number>;
  onToggle: () => void;
}> = ({ piece, index, packed, mx, my, onToggle }) => {
  const px = useTransform(mx, (v) => (packed ? 0 : v * piece.depth));
  const py = useTransform(my, (v) => (packed ? 0 : v * piece.depth));
  const land = LANDING[index % LANDING.length];
  return (
    <motion.div
      className="absolute"
      style={{ zIndex: packed ? 20 + index : 30 }}
      initial={false}
      animate={{
        left: `${packed ? land.x : piece.x}%`,
        top: `${packed ? land.y : piece.y}%`,
        width: `${packed ? 19 : piece.w}%`,
        rotate: packed ? (index % 2 ? 7 : -7) : piece.rotate,
      }}
      transition={{ type: 'spring', stiffness: 120, damping: 17 }}
    >
      <motion.div style={{ x: px, y: py }}>
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={packed}
          aria-label={packed ? `Take ${piece.label} out of the case` : `Toss ${piece.label} into the case`}
          className={`block w-full rounded-2xl cursor-pointer transition-transform hover:scale-110 active:scale-95 ${packed ? '' : 'ps-float'}`}
          style={{ animationDelay: `${index * -0.9}s` }}
        >
          {piece.node}
        </button>
      </motion.div>
    </motion.div>
  );
};

/**
 * An open suitcase under a dusk sky, with pieces from the user's own closet
 * drifting around it. They follow the pointer, and a tap tosses one in.
 */
export const HeroSuitcase: React.FC<{ wardrobe: WardrobeItem[] }> = ({ wardrobe }) => {
  const reduced = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const mx = useSpring(rawX, { stiffness: 60, damping: 18 });
  const my = useSpring(rawY, { stiffness: 60, damping: 18 });
  const tiltY = useTransform(mx, (v) => v * 9);
  const tiltX = useTransform(my, (v) => v * -7);
  const [packed, setPacked] = useState<string[]>([]);

  useEffect(() => {
    if (reduced) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      rawX.set(e.clientX / window.innerWidth - 0.5);
      rawY.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [rawX, rawY, reduced]);

  const pieces = useMemo<Piece[]>(() => {
    const picks: WardrobeItem[] = [];
    (['Tops', 'Dresses', 'Footwear', 'Bottoms', 'Accessories'] as const).forEach((c) => {
      const found = wardrobe.find((w) => w.category === c);
      if (found) picks.push(found);
    });
    const garments =
      picks.length >= 3
        ? picks.map((w) => ({ id: w.id, label: w.name, shape: shapeFor(w.name, w.category), color: w.colorHex }))
        : DEMO.map((d) => ({ id: d.shape, ...d }));
    const all: Array<{ id: string; label: string; node: React.ReactNode }> = [
      ...garments.map((g) => ({
        id: g.id,
        label: g.label,
        node: <GarmentShapeArt shape={g.shape} color={g.color} className="w-full" />,
      })),
      { id: 'passport', label: 'Passport', node: <Passport /> },
      { id: 'camera', label: 'Camera', node: <Camera /> },
    ];
    return all.slice(0, SPOTS.length).map((p, i) => ({ ...p, ...SPOTS[i] }));
  }, [wardrobe]);

  const toggle = (id: string) =>
    setPacked((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  return (
    <div className="relative w-full max-w-[620px] mx-auto">
      <div className="relative aspect-square" style={{ perspective: 1200 }}>
        <motion.div className="absolute inset-0" style={{ rotateX: tiltX, rotateY: tiltY }}>
          <svg viewBox="0 0 600 600" className="w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="hs-shell" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#4A4270" />
                <stop offset="1" stopColor="#1B1926" />
              </linearGradient>
              <linearGradient id="hs-lining" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FFE3D5" />
                <stop offset="1" stopColor="#FFC2A4" />
              </linearGradient>
              <radialGradient id="hs-shadow">
                <stop offset="0" stopColor="#3A2A70" stopOpacity="0.4" />
                <stop offset="1" stopColor="#3A2A70" stopOpacity="0" />
              </radialGradient>
            </defs>
            <ellipse cx="300" cy="530" rx="260" ry="42" fill="url(#hs-shadow)" />
            {/* handle */}
            <path d="M255 128V104q0-18 18-18h54q18 0 18 18v24" fill="none" stroke="#2A2640" strokeWidth="14" strokeLinecap="round" />
            {/* lid */}
            <path d="M152 124h296q24 0 26 24l16 204H110l16-204q2-24 26-24Z" fill="url(#hs-shell)" />
            <path d="M162 146h276q13 0 14 13l13 174H135l13-174q1-13 14-13Z" fill="url(#hs-lining)" />
            <path d="M150 236h300M146 288h308" stroke="#E89A78" strokeWidth="2" strokeDasharray="5 7" fill="none" />
            <path d="M205 146l190 187M395 146L205 333" stroke="#FCFAFD" strokeWidth="10" opacity="0.65" />
            <rect x="282" y="222" width="36" height="36" rx="9" fill="#1B1926" />
            {/* base */}
            <path d="M110 352h380l58 118q8 18-14 18H66q-22 0-14-18Z" fill="url(#hs-shell)" />
            <path d="M126 364h348l46 100H80Z" fill="url(#hs-lining)" />
            <path d="M52 478h496v18q0 20-24 20H76q-24 0-24-20Z" fill="#14121D" />
            <rect x="262" y="486" width="76" height="14" rx="7" fill="#D9D0F7" />
            <circle cx="100" cy="522" r="12" fill="#14121D" />
            <circle cx="500" cy="522" r="12" fill="#14121D" />
          </svg>
        </motion.div>
        {pieces.map((piece, i) => (
          <FloatingPiece
            key={piece.id}
            piece={piece}
            index={i}
            packed={packed.includes(piece.id)}
            mx={mx}
            my={my}
            onToggle={() => toggle(piece.id)}
          />
        ))}
      </div>
      <div className="flex items-center justify-center gap-3 min-h-9 text-sm font-medium text-[#1B1926]">
        <p aria-live="polite">
          {packed.length === 0
            ? 'Tap a piece to toss it in.'
            : packed.length === pieces.length
            ? 'All in, and the lid still closes.'
            : `${packed.length} of ${pieces.length} in the case.`}
        </p>
        {packed.length > 0 && (
          <button type="button" onClick={() => setPacked([])} className="underline underline-offset-4">
            Unpack
          </button>
        )}
      </div>
    </div>
  );
};

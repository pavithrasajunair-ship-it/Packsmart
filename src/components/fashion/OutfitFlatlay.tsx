import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { WardrobeItem } from '../../types';
import { GarmentThumb } from './GarmentArt';

/** Where each kind of piece lies on the table, as percentages of the board. */
type Slot = { left: number; top: number; width: number; rotate: number; z: number };

const LAYOUT: Record<string, Slot> = {
  Outerwear: { left: 0, top: 2, width: 50, rotate: -5, z: 1 },
  Tops: { left: 30, top: 3, width: 47, rotate: 2, z: 2 },
  Dresses: { left: 28, top: 7, width: 55, rotate: 1, z: 2 },
  Bottoms: { left: 31, top: 44, width: 47, rotate: -2, z: 1 },
  Footwear: { left: 3, top: 66, width: 34, rotate: -9, z: 3 },
  Accessories: { left: 68, top: 40, width: 31, rotate: 8, z: 4 },
};

/** Pieces of an outfit arranged like an editorial flat lay. */
export const OutfitFlatlay: React.FC<{
  items: WardrobeItem[];
  photos?: Record<string, string>;
  className?: string;
  onPick?: (item: WardrobeItem) => void;
  pickLabel?: (item: WardrobeItem) => string;
}> = ({ items, photos, className = '', onPick, pickLabel }) => {
  const seen: Record<string, number> = {};
  return (
    <div className={`relative w-full aspect-square ${className}`}>
      <AnimatePresence>
        {items.map((item) => {
          const n = seen[item.category] ?? 0;
          seen[item.category] = n + 1;
          const base = LAYOUT[item.category] ?? LAYOUT.Accessories;
          // A second piece of the same kind is offset so both stay visible.
          const left = Math.min(70, base.left + n * 14);
          const top = Math.min(68, base.top + n * 12);
          const photo = Boolean(item.photoId && photos?.[item.photoId]);
          const art = (
            <GarmentThumb
              item={item}
              photos={photos}
              padding="0"
              className={`w-full aspect-square ${photo ? 'rounded-2xl border-4 border-white shadow-lg' : '!overflow-visible'}`}
            />
          );
          return (
            <motion.div
              key={item.id}
              className="absolute"
              style={{ left: `${left}%`, top: `${top}%`, width: `${base.width}%`, zIndex: base.z + n }}
              initial={{ opacity: 0, scale: 0.6, y: -30, rotate: base.rotate - 12 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: base.rotate }}
              exit={{ opacity: 0, scale: 0.5, y: 24 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            >
              {onPick ? (
                <button
                  type="button"
                  onClick={() => onPick(item)}
                  aria-label={pickLabel ? pickLabel(item) : item.name}
                  className="block w-full rounded-2xl transition-transform hover:scale-105"
                >
                  {art}
                </button>
              ) : (
                art
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

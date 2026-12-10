import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';

const COLOURS = ['#8FA8FF', '#2F55F0', '#E2BC6B', '#FFFFFF', '#B9C8FF'];

/** Confetti and a luggage stamp, shown once when the last item goes in. */
export const PackCelebration: React.FC<{ title: string; onDone: () => void }> = ({ title, onDone }) => {
  useEffect(() => {
    const t = window.setTimeout(onDone, 4200);
    return () => window.clearTimeout(t);
  }, [onDone]);

  const bits = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        angle: (i / 70) * Math.PI * 2,
        distance: 160 + ((i * 53) % 260),
        size: 7 + ((i * 7) % 9),
        spin: ((i * 97) % 720) - 360,
        colour: COLOURS[i % COLOURS.length],
      })),
    []
  );

  return createPortal(
    <div
      role="status"
      onClick={onDone}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#E6ECFB]/45 backdrop-blur-sm overflow-hidden cursor-pointer"
    >
      {bits.map((b, i) => (
        <motion.span
          key={i}
          aria-hidden="true"
          className="absolute rounded-sm motion-reduce:hidden"
          style={{ width: b.size, height: b.size * 1.6, backgroundColor: b.colour }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: Math.cos(b.angle) * b.distance,
            y: [0, Math.sin(b.angle) * b.distance - 80, Math.sin(b.angle) * b.distance + 260],
            opacity: [1, 1, 0],
            rotate: b.spin,
          }}
          transition={{ duration: 2.6, ease: 'easeOut', delay: (i % 7) * 0.02 }}
        />
      ))}
      <motion.div
        initial={{ scale: 2.4, rotate: -24, opacity: 0 }}
        animate={{ scale: 1, rotate: -6, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.15 }}
        className="ps-dusk relative w-72 h-72 rounded-full text-[#E6ECFB] flex flex-col items-center justify-center text-center p-8 border-4 border-double border-[#E6ECFB] shadow-2xl"
      >
        <Check className="w-10 h-10" strokeWidth={3} />
        <p className="font-serif text-4xl leading-none mt-2">All packed</p>
        <p className="text-sm font-semibold mt-3">{title}</p>
      </motion.div>
    </div>,
    document.body
  );
};

/** A round checkbox whose tick draws itself. */
export const TickBox: React.FC<{ checked: boolean }> = ({ checked }) => (
  <motion.span
    aria-hidden="true"
    animate={{ scale: checked ? [1, 1.3, 1] : 1 }}
    transition={{ duration: 0.35 }}
    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
      checked ? 'bg-[#2547E0] border-[#5E7CF0]' : 'bg-[#0B1536] border-[#E6ECFB]/25'
    }`}
  >
    <svg viewBox="0 0 24 24" className="w-4 h-4">
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
        transition={{ duration: 0.3 }}
      />
    </svg>
  </motion.span>
);

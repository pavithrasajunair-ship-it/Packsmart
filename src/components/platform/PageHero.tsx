import React, { Suspense, useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { Counter } from './HomeExtras';

// The 3D library is only downloaded when a page actually shows the case.
const PackingCanvas = React.lazy(() => import('./PackingCanvas').then((m) => ({ default: m.PackingCanvas })));

export interface HeroStat {
  label: string;
  value: number;
  decimals?: number;
  suffix?: string;
}

export type HeroTone = 'peach' | 'powder' | 'lavender' | 'night';

const TONES: Record<HeroTone, string> = {
  peach:
    'radial-gradient(55% 90% at 90% 100%, rgba(226,188,107,0.32), transparent 70%), radial-gradient(60% 80% at 70% 0%, rgba(47,85,240,0.55), transparent 70%), linear-gradient(120deg, #0E2394 0%, #0A1650 58%, #070E2E 100%)',
  powder:
    'radial-gradient(55% 80% at 90% 0%, rgba(127,156,255,0.55), transparent 70%), linear-gradient(120deg, #1534B8 0%, #0B1B6E 55%, #070E2E 100%)',
  lavender:
    'radial-gradient(60% 90% at 90% 100%, rgba(143,168,255,0.38), transparent 70%), linear-gradient(120deg, #1B2FA6 0%, #0C1757 60%, #060C26 100%)',
  night:
    'radial-gradient(55% 85% at 85% 100%, rgba(226,188,107,0.22), transparent 70%), radial-gradient(60% 80% at 60% 0%, rgba(47,85,240,0.5), transparent 70%), linear-gradient(120deg, #070E26, #0B1B6E)',
};

/**
 * The masthead of a workspace page: title, controls, a few live numbers and a
 * visual that tilts toward the pointer. Each page picks its own light.
 */
export const PageHero: React.FC<{
  tone: HeroTone;
  title: string;
  tagline: string;
  stats?: HeroStat[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ tone, title, tagline, stats = [], actions, children }) => {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotY = useSpring(useTransform(mx, [-0.5, 0.5], [-8, 8]), { stiffness: 90, damping: 16 });
  const rotX = useSpring(useTransform(my, [-0.5, 0.5], [6, -6]), { stiffness: 90, damping: 16 });
  const dark = tone === 'night';

  return (
    <div
      className={`relative rounded-[2rem] sm:rounded-[2.75rem] overflow-hidden p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center ${
        'text-[#FFFFFF]'
      }`}
      style={{ background: TONES[tone] }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      <div className="lg:col-span-7 space-y-6 relative z-10 min-w-0">
        <div className="space-y-3">
          <h1 className="text-[2.6rem] sm:text-6xl lg:text-7xl leading-[0.98] break-words">{title}</h1>
          <p className="text-base sm:text-lg leading-relaxed max-w-md opacity-80">{tagline}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
        {stats.length > 0 && (
          <dl className={`flex flex-wrap gap-x-8 gap-y-3 pt-5 border-t ${dark ? 'border-white/20' : 'border-[#9DB2FF]/15'}`}>
            {stats.map((st) => (
              <div key={st.label}>
                <dd className="font-serif text-3xl sm:text-4xl tabular-nums">
                  <Counter value={st.value} decimals={st.decimals} />
                  {st.suffix && <span className="text-xl">{st.suffix}</span>}
                </dd>
                <dt className="text-sm font-medium opacity-75">{st.label}</dt>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="lg:col-span-5 relative min-w-0" style={{ perspective: 1000 }}>
        <motion.div
          style={{ rotateX: rotX, rotateY: rotY, transformStyle: 'preserve-3d' }}
          className="relative h-[230px] sm:h-[320px]"
        >
          {children}
        </motion.div>
      </div>
    </div>
  );
};

/** The 3D suitcase, opening as the page scrolls. */
export const PackingVisual: React.FC = () => {
  const progress = useRef(0);
  useEffect(() => {
    const onScroll = () => {
      progress.current = (window.scrollY / Math.max(1, window.innerHeight)) % 1;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <Suspense fallback={null}>
      <PackingCanvas scrollProgressRef={progress} />
    </Suspense>
  );
};

/** A suitcase that fills from the bottom as items are packed. */
export const FillCaseVisual: React.FC<{ pct: number }> = ({ pct }) => (
  <div className="absolute inset-0 flex items-center justify-center">
    <div className="relative h-full aspect-[3/4]">
      <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 top-0 w-[38%] h-[16%] rounded-t-2xl border-[8px] border-b-0 border-[#9DB2FF]" />
      <div
        role="img"
        aria-label={`${pct} percent packed`}
        className="ps-glass absolute inset-x-0 top-[13%] bottom-[5%] rounded-[2.25rem] overflow-hidden !border-[6px] !border-[#9DB2FF]"
      >
        <motion.div
          className="absolute inset-x-0 bottom-0"
          style={{ background: 'linear-gradient(180deg, #2F55F0, #14298F 70%, #0A1450)' }}
          initial={{ height: '0%' }}
          animate={{ height: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 55, damping: 14 }}
        />
        <span aria-hidden="true" className="absolute inset-y-0 left-[22%] w-2 bg-[#E6ECFB]/10" />
        <span aria-hidden="true" className="absolute inset-y-0 right-[22%] w-2 bg-[#E6ECFB]/10" />
        <div className="absolute inset-0 flex flex-col items-center justify-center text-[#E6ECFB]">
          <span className="font-serif text-6xl sm:text-7xl tabular-nums">
            <Counter value={pct} />
            <span className="text-3xl">%</span>
          </span>
          <span className="text-sm font-semibold">{pct === 100 ? 'ready to zip' : 'packed'}</span>
        </div>
      </div>
      <span aria-hidden="true" className="absolute left-[14%] bottom-0 w-5 h-5 rounded-full bg-[#2547E0]" />
      <span aria-hidden="true" className="absolute right-[14%] bottom-0 w-5 h-5 rounded-full bg-[#2547E0]" />
    </div>
  </div>
);

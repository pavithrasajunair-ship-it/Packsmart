import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion, useScroll, useSpring } from 'motion/react';
import { Home, Luggage, Menu, Plane, ShieldCheck, Shirt, Sparkles, WifiOff, X } from 'lucide-react';
import type {
  AIMissingPieceSuggestion,
  DayOutfitPlan,
  DocumentRecord,
  OutfitCombination,
  PackingItem,
  PackingList,
  PersonalEssential,
  TabId,
  UserAccount,
  WardrobeItem,
  WeatherReport,
} from '../../types';
import type { MemoryLearningInsights } from '../../utils/packingEngine';
import { BrandLogo } from '../ui/BrandLogo';
import { HomePage, PlatformRoute } from './HomePage';
import { DashboardView } from './DashboardView';
import { TripPlannerView } from './TripPlannerView';
import { SmartPackingView } from './SmartPackingView';
import { AIOutfitStudioPlatform } from './AIOutfitStudioPlatform';
import { DigitalWardrobeView } from './DigitalWardrobeView';
import { prefersReducedMotion } from '../editorial/MotionPrimitives';

gsap.registerPlugin(ScrollTrigger);

/** Each workspace page has its own pastel ground; the shell fades between them. */
const ROUTE_BG: Record<string, string> = {
  home: 'rgba(4,8,23,0.78)',
  dashboard: 'rgba(5,11,31,0.78)',
  'trip-planner': 'rgba(5,14,42,0.78)',
  'smart-packing': 'rgba(6,12,38,0.78)',
  'ai-outfit-studio': 'rgba(7,14,46,0.78)',
  'digital-wardrobe': 'rgba(5,10,30,0.78)',
};

interface PlatformShellProps {
  user: UserAccount;
  lists: PackingList[];
  wardrobe: WardrobeItem[];
  wardrobePhotos: Record<string, string>;
  savedOutfits: OutfitCombination[];
  documents: DocumentRecord[];
  personalEssentials: PersonalEssential[];
  memoryInsights: MemoryLearningInsights;
  defaultAllowanceKg: number;
  isOnline: boolean;
  aiConfigured: boolean;
  onEnterClassicWorkspace: (tab?: TabId) => void;
  onOpenClassicTrip: (
    tripId: string,
    subTab?: 'checklist' | 'suitcase' | 'before_leave' | 'group'
  ) => void;
  onCreateList: (created: PackingList) => void;
  onUpdateList: (updated: PackingList) => void;
  onAddWardrobeItem: (item: WardrobeItem) => void;
  onSaveWardrobePhoto: (photoId: string, dataUrl: string) => Promise<void>;
  onDeleteWardrobeItem: (itemId: string) => void;
  onSaveOutfit: (outfit: OutfitCombination) => void;
  onToggleFavoriteOutfit: (outfitId: string) => void;
  onDeleteOutfit: (outfitId: string) => void;
  onUpdateTripDayOutfits: (tripId: string, dayOutfits: DayOutfitPlan[]) => void;
  onSyncWardrobeToTrip: (tripId: string, items: PackingItem[]) => number;
  onAddMissingPieceToShopping: (
    tripId: string,
    suggestion: AIMissingPieceSuggestion
  ) => boolean;
  onSaveWeather: (listId: string, weather: WeatherReport) => void;
}

const TABS: Array<{ route: PlatformRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: 'home', label: 'Home', icon: Home },
  { route: 'trip-planner', label: 'Trips', icon: Plane },
  { route: 'smart-packing', label: 'Pack', icon: Luggage },
  { route: 'ai-outfit-studio', label: 'Style', icon: Sparkles },
  { route: 'digital-wardrobe', label: 'Closet', icon: Shirt },
];

const NAV_ITEMS: Array<{ route: PlatformRoute; label: string }> = [
  { route: 'home', label: 'Home' },
  { route: 'dashboard', label: 'Dashboard' },
  { route: 'trip-planner', label: 'Trip Planner' },
  { route: 'smart-packing', label: 'Smart Packing' },
  { route: 'ai-outfit-studio', label: 'AI Outfit Studio' },
  { route: 'digital-wardrobe', label: 'Wardrobe' },
];

export const PlatformShell: React.FC<PlatformShellProps> = ({
  user,
  lists,
  wardrobe,
  wardrobePhotos,
  savedOutfits,
  documents,
  personalEssentials,
  memoryInsights,
  defaultAllowanceKg,
  isOnline,
  aiConfigured,
  onEnterClassicWorkspace,
  onOpenClassicTrip,
  onCreateList,
  onUpdateList,
  onAddWardrobeItem,
  onSaveWardrobePhoto,
  onDeleteWardrobeItem,
  onSaveOutfit,
  onToggleFavoriteOutfit,
  onDeleteOutfit,
  onUpdateTripDayOutfits,
  onSyncWardrobeToTrip,
  onAddMissingPieceToShopping,
  onSaveWeather,
}) => {
  const [route, setRoute] = useState<PlatformRoute>('home');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(
    lists.find((l) => !l.completed)?.id || lists[0]?.id || null
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  /** Pieces picked in the closet, waiting to land on the styling table. */
  const [styleDraft, setStyleDraft] = useState<string[]>([]);
  const mainRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll();
  const progressX = useSpring(scrollYProgress, { stiffness: 120, damping: 28, mass: 0.4 });

  const navigateTo = (next: PlatformRoute) => {
    setMobileMenuOpen(false);
    if (next === route) {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      return;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // Workspace views: their top-level blocks rise into place as they enter the viewport.
  useEffect(() => {
    const el = mainRef.current;
    if (!el || prefersReducedMotion()) return;
    if (route === 'home') return;
    const blocks = Array.from(el.querySelectorAll<HTMLElement>(':scope > div > div > div > *'));
    if (blocks.length === 0) return;
    const ctx = gsap.context(() => {
      gsap.set(blocks, { autoAlpha: 0, y: 36 });
      ScrollTrigger.batch(blocks, {
        start: 'top 92%',
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, {
            autoAlpha: 1,
            y: 0,
            duration: 0.85,
            ease: 'power3.out',
            stagger: 0.09,
            overwrite: true,
            clearProps: 'transform,opacity,visibility',
          }),
      });
    }, el);
    const refresh = window.setTimeout(() => ScrollTrigger.refresh(), 400);
    return () => {
      window.clearTimeout(refresh);
      ctx.revert();
    };
  }, [route]);

  // Rise-into-view for panels as they are scrolled to (skipped when the visitor prefers reduced motion).
  useEffect(() => {
    const root = mainRef.current;
    if (!root || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return;
    let batch = 0;
    let timer: number | undefined;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target as HTMLElement;
          el.style.setProperty('--rv-d', `${Math.min(batch++, 6) * 70}ms`);
          el.classList.add('ps-in');
          io.unobserve(el);
        });
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { batch = 0; }, 120);
      },
      { threshold: 0.06, rootMargin: '0px 0px -5% 0px' },
    );
    const scan = () => {
      root.querySelectorAll<HTMLElement>('[class*="rounded-3xl"]:not(.ps-rv)').forEach((el) => {
        el.classList.add('ps-rv');
        io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    return () => { mo.disconnect(); io.disconnect(); window.clearTimeout(timer); };
  }, [route]);

  return (
    <div className="min-h-screen text-[#E6ECFB] flex flex-col font-sans">
      <motion.div
        aria-hidden="true"
        style={{ scaleX: progressX, backgroundImage: 'linear-gradient(90deg, #2F55F0, #8FA8FF, #E2BC6B)' }}
        className="fixed top-0 left-0 right-0 h-[3px] origin-left z-[60]"
      />
      {/* ==================== NAVIGATION ==================== */}
      <header className="sticky top-0 z-40 h-16 bg-[#0B1536]/75 backdrop-blur-xl border-b border-[#8FA8FF]/20">
        <div className="max-w-[1320px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
          >
            <BrandLogo size={30} />
            <span className="font-serif text-2xl font-semibold">PackSmart</span>
          </button>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 rounded-full bg-[#2547E0]/[0.05] p-1">
            {NAV_ITEMS.map((item) => {
              const active = route === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => navigateTo(item.route)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-9 px-4 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                    active ? 'text-[#FFFFFF]' : 'text-[#E6ECFB]/70 hover:text-[#E6ECFB]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-pill"
                      className="absolute inset-0 rounded-full bg-[#2547E0]"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span className="relative">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isOnline && (
              <span className="h-8 px-2.5 rounded-full bg-[#243C9A] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Offline</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => onEnterClassicWorkspace('essentials')}
              className="hidden sm:inline-flex h-10 px-4 rounded-full border border-[#E6ECFB]/15 text-sm font-medium items-center gap-1.5 hover:border-[#E6ECFB] transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Vault &amp; Tools</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden w-10 h-10 rounded-full border border-[#E6ECFB]/15 flex items-center justify-center"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.22 }}
              className="lg:hidden absolute top-full inset-x-0 bg-[#0B1536] border-b border-[#E6ECFB]/10 px-4 sm:px-6 py-4 grid grid-cols-2 gap-2 shadow-xl"
            >
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => navigateTo(item.route)}
                  className={`text-left px-4 py-3 rounded-2xl text-sm font-semibold ${
                    route === item.route ? 'bg-[#2547E0] text-[#FFFFFF]' : 'bg-[#0E1A44]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEnterClassicWorkspace('essentials');
                }}
                className="col-span-2 px-4 py-3 rounded-2xl text-sm font-semibold bg-[#1A2C78] inline-flex items-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Document Vault &amp; Classic Tools</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* ==================== ACTIVE PLATFORM VIEW ==================== */}
      <motion.main
        ref={mainRef}
        className="flex-1 pb-24 lg:pb-0"
        initial={false}
        animate={{ backgroundColor: ROUTE_BG[route] || 'rgba(4,8,23,0.78)' }}
        transition={{ duration: 0.6, ease: 'easeInOut' }}
      >
       <motion.div key={route} initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
        {route === 'home' && (
          <HomePage
            lists={lists}
            wardrobe={wardrobe}
            savedOutfits={savedOutfits}
            onNavigate={navigateTo}
            onOpenVault={() => onEnterClassicWorkspace('essentials')}
          />
        )}

        {route === 'dashboard' && (
          <DashboardView
            user={user}
            lists={lists}
            selectedTripId={selectedTripId}
            wardrobe={wardrobe}
            wardrobePhotos={wardrobePhotos}
            savedOutfits={savedOutfits}
            documents={documents}
            isOnline={isOnline}
            onSelectTrip={setSelectedTripId}
            onUpdateList={onUpdateList}
            onSaveWeather={onSaveWeather}
            onNavigate={navigateTo}
            onOpenClassicTool={onEnterClassicWorkspace}
            onOpenClassicTripSubTab={onOpenClassicTrip}
          />
        )}

        {route === 'trip-planner' && (
          <TripPlannerView
            user={user}
            lists={lists}
            selectedTripId={selectedTripId}
            wardrobe={wardrobe}
            wardrobePhotos={wardrobePhotos}
            documents={documents}
            personalEssentials={personalEssentials}
            memoryInsights={memoryInsights}
            defaultAllowanceKg={defaultAllowanceKg}
            isOnline={isOnline}
            onSelectTrip={setSelectedTripId}
            onCreateList={onCreateList}
            onUpdateList={onUpdateList}
            onSaveWeather={onSaveWeather}
            onNavigate={navigateTo}
          />
        )}

        {route === 'smart-packing' && (
          <SmartPackingView
            lists={lists}
            selectedTripId={selectedTripId}
            memoryInsights={memoryInsights}
            isOnline={isOnline}
            aiConfigured={aiConfigured}
            onSelectTrip={setSelectedTripId}
            onUpdateList={onUpdateList}
            onOpenClassicTripSubTab={onOpenClassicTrip}
          />
        )}

        {route === 'ai-outfit-studio' && (
          <AIOutfitStudioPlatform
            lists={lists}
            selectedTripId={selectedTripId}
            wardrobe={wardrobe}
            wardrobePhotos={wardrobePhotos}
            savedOutfits={savedOutfits}
            isOnline={isOnline}
            aiConfigured={aiConfigured}
            onSelectTrip={setSelectedTripId}
            onAddWardrobeItem={onAddWardrobeItem}
            onSaveWardrobePhoto={onSaveWardrobePhoto}
            onSaveOutfit={onSaveOutfit}
            onToggleFavoriteOutfit={onToggleFavoriteOutfit}
            onDeleteOutfit={onDeleteOutfit}
            styleDraft={styleDraft}
            onDraftConsumed={() => setStyleDraft([])}
            onSaveWeather={onSaveWeather}
            onNavigate={navigateTo}
            onUpdateTripDayOutfits={onUpdateTripDayOutfits}
            onSyncWardrobeToTrip={onSyncWardrobeToTrip}
            onAddMissingPieceToShopping={onAddMissingPieceToShopping}
          />
        )}

        {route === 'digital-wardrobe' && (
          <DigitalWardrobeView
            wardrobe={wardrobe}
            wardrobePhotos={wardrobePhotos}
            isOnline={isOnline}
            onAddWardrobeItem={onAddWardrobeItem}
            onSaveWardrobePhoto={onSaveWardrobePhoto}
            onDeleteWardrobeItem={onDeleteWardrobeItem}
            onNavigate={navigateTo}
            onStylePieces={(ids) => {
              setStyleDraft(ids);
              navigateTo('ai-outfit-studio');
            }}
          />
        )}
       </motion.div>
      </motion.main>

      {/* Thumb-reach tab bar on phones and tablets */}
      <nav aria-label="Quick navigation" className="lg:hidden fixed inset-x-3 bottom-3 z-40 ps-glass rounded-[1.75rem] p-1.5 grid grid-cols-5 mb-[env(safe-area-inset-bottom)]">
        {TABS.map((tab) => {
          const active = route === tab.route;
          return (
            <button
              key={tab.route}
              type="button"
              onClick={() => navigateTo(tab.route)}
              aria-current={active ? 'page' : undefined}
              className={`relative h-13 rounded-3xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? 'text-[#FFFFFF]' : 'text-[#E6ECFB]/70'}`}
            >
              {active && (
                <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-3xl bg-[#2547E0]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
              )}
              <tab.icon className="relative w-5 h-5" />
              <span className="relative">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

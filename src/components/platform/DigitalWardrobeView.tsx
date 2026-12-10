import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, GripVertical, Loader2, Plus, Search, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { WardrobeCategory, WardrobeItem } from '../../types';
import { WARDROBE_CATEGORIES } from '../../types';
import { compressImageFileToJpegDataUrl, uid } from '../../utils/storage';
import type { PlatformRoute } from './HomePage';
import { PageHero } from './PageHero';
import { DragGhost, usePointerDrag } from './usePointerDrag';
import { GarmentShapeArt, GarmentThumb, type GarmentShape } from '../fashion/GarmentArt';

interface DigitalWardrobeViewProps {
  wardrobe: WardrobeItem[];
  wardrobePhotos: Record<string, string>;
  isOnline: boolean;
  onAddWardrobeItem: (item: WardrobeItem) => void;
  onSaveWardrobePhoto: (photoId: string, dataUrl: string) => Promise<void>;
  onDeleteWardrobeItem: (itemId: string) => void;
  onNavigate: (route: PlatformRoute) => void;
  onStylePieces: (ids: string[]) => void;
}

const CATEGORY_SHAPE: Record<WardrobeCategory, GarmentShape> = {
  Tops: 'tee',
  Bottoms: 'trousers',
  Dresses: 'sundress',
  Footwear: 'sneaker',
  Accessories: 'sunglasses',
  Outerwear: 'jacket',
};

/** The first few pieces of the closet, hanging on a rail. */
const ClothesRail: React.FC<{
  items: WardrobeItem[];
  photos: Record<string, string>;
  onOpen: (item: WardrobeItem) => void;
}> = ({ items, photos, onOpen }) => {
  const hanging = items.filter((i) => i.category !== 'Footwear' && i.category !== 'Accessories').slice(0, 5);
  return (
    <div className="absolute inset-0 flex flex-col justify-center">
      <div aria-hidden="true" className="h-2 rounded-full bg-[#2547E0] shadow-lg" />
      <div className="flex justify-center items-start h-[78%] -mt-1">
        {hanging.map((item, i) => (
          <motion.button
            key={item.id}
            type="button"
            onClick={() => onOpen(item)}
            aria-label={`Open ${item.name}`}
            className="ps-hanger relative flex-1 min-w-0 -mx-2 sm:-mx-3"
            initial={{ y: -24, opacity: 0, rotate: 8 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 130, damping: 9, delay: i * 0.08 }}
            style={{ zIndex: 10 - i }}
          >
            <svg viewBox="0 0 60 34" className="w-1/2 mx-auto" aria-hidden="true">
              <path d="M30 14v-4a5 5 0 1 0-5-5M30 14 4 30h52Z" fill="none" stroke="#8FA8FF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <GarmentThumb item={item} photos={photos} padding="0" className="w-full aspect-square -mt-3 !overflow-visible rounded-2xl" />
          </motion.button>
        ))}
      </div>
    </div>
  );
};

export const DigitalWardrobeView: React.FC<DigitalWardrobeViewProps> = ({
  wardrobe,
  wardrobePhotos,
  isOnline,
  onAddWardrobeItem,
  onSaveWardrobePhoto,
  onDeleteWardrobeItem,
  onNavigate,
  onStylePieces,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'All' | WardrobeCategory>('All');
  const [warmthFilter, setWarmthFilter] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<WardrobeItem | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);

  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState<WardrobeCategory>('Tops');
  const [manualColor, setManualColor] = useState('Warm Ivory');
  const [manualHex, setManualHex] = useState('#8FA8FF');
  const [manualWarmth, setManualWarmth] =
    useState<WardrobeItem['warmth']>('All-Season');

  const [uploadingCount, setUploadingCount] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [colorFilter, setColorFilter] = useState('All');
  const [occasionFilter, setOccasionFilter] = useState('All');
  const [picked, setPicked] = useState<string[]>([]);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const togglePick = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  const { drag, begin, wasDragged } = usePointerDrag((id, zone) => {
    if (zone === 'outfit-tray') setPicked((prev) => (prev.includes(id) ? prev : [...prev, id]));
  });
  const openItem = (item: WardrobeItem) => {
    if (wasDragged()) return;
    setConfirmRemove(false);
    setSelectedItem(item);
  };

  useEffect(() => {
    if (!selectedItem) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelectedItem(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedItem]);

  const colours = useMemo(() => {
    const map = new Map<string, string>();
    wardrobe.forEach((w) => !map.has(w.colorName) && map.set(w.colorName, w.colorHex));
    return Array.from(map);
  }, [wardrobe]);
  const occasions = useMemo(
    () => Array.from(new Set(wardrobe.flatMap((w) => w.activities))).sort(),
    [wardrobe]
  );
  const pickedItems = picked
    .map((id) => wardrobe.find((w) => w.id === id))
    .filter((w): w is WardrobeItem => Boolean(w));

  const clearFilters = () => {
    setCategoryFilter('All');
    setWarmthFilter('All');
    setColorFilter('All');
    setOccasionFilter('All');
    setQuery('');
  };
  const filtersActive =
    categoryFilter !== 'All' || warmthFilter !== 'All' || colorFilter !== 'All' || occasionFilter !== 'All' || query !== '';

  const filteredWardrobe = useMemo(() => {
    return wardrobe.filter((item) => {
      const catOk = categoryFilter === 'All' || item.category === categoryFilter;
      const warmthOk = warmthFilter === 'All' || item.warmth === warmthFilter;
      const q = query.trim().toLowerCase();
      const textOk =
        q === '' ||
        item.name.toLowerCase().includes(q) ||
        item.colorName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      const colorOk = colorFilter === 'All' || item.colorName === colorFilter;
      const occasionOk = occasionFilter === 'All' || item.activities.includes(occasionFilter);
      return catOk && warmthOk && textOk && colorOk && occasionOk;
    });
  }, [wardrobe, categoryFilter, warmthFilter, colorFilter, occasionFilter, query]);

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!isOnline) {
      setError('Connect to the internet for AI vision garment scanning.');
      return;
    }

    const batch = Array.from(files).slice(0, 8);
    setUploadingCount(batch.length);
    setError('');
    setNotice('');
    let count = 0;

    for (const file of batch) {
      try {
        const compressed = await compressImageFileToJpegDataUrl(file, 900);
        const res = await fetch('/api/ai/analyze-clothing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: compressed.base64,
            mimeType: compressed.mimeType,
            fileName: file.name,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || `Could not analyze ${file.name}.`);
          continue;
        }
        const det = data.detected;
        const photoId = uid('photo');
        await onSaveWardrobePhoto(photoId, compressed.dataUrl);
        onAddWardrobeItem({
          id: uid('ward'),
          name: det.name || 'Detected Garment',
          category: det.category as WardrobeCategory,
          colorName: det.colorName || 'Neutral',
          colorHex: det.colorHex || '#1B1926',
          secondaryColors: det.secondaryColors || [],
          pattern: det.pattern || 'Solid',
          style: det.style || 'Minimalist',
          fabric: det.fabric || 'Cotton Blend',
          warmth: det.warmth || 'All-Season',
          activities: Array.isArray(det.occasions) ? det.occasions : ['Everyday'],
          weightGrams: det.estimatedWeightGrams || 230,
          volumeLiters: det.estimatedVolumeLiters || 1.0,
          reusableDays: 2,
          notes: det.stylingNote || '',
          photoId,
          aiDetected: true,
        });
        count += 1;
      } catch {
        setError(`Could not upload ${file.name}.`);
      }
    }

    setUploadingCount(0);
    if (count > 0) {
      setNotice(`Added ${count} photo-scanned ${count === 1 ? 'item' : 'items'} to your wardrobe.`);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    onAddWardrobeItem({
      id: uid('ward'),
      name: manualName.trim(),
      category: manualCategory,
      colorName: manualColor.trim() || 'Neutral',
      colorHex: manualHex,
      pattern: 'Solid',
      style: 'Smart Casual',
      warmth: manualWarmth,
      activities: ['Everyday', 'Travel'],
      weightGrams: manualCategory === 'Footwear' ? 620 : manualCategory === 'Outerwear' ? 480 : 220,
      volumeLiters: manualCategory === 'Footwear' ? 3.8 : manualCategory === 'Outerwear' ? 2.2 : 1.0,
      reusableDays: 2,
    });
    setManualName('');
    setShowManualForm(false);
    setNotice('Added garment to your digital wardrobe.');
  };

  return (
    <div className="ps-work relative min-h-[calc(100vh-4rem)] py-6 sm:py-10">
      <div className="max-w-[1240px] mx-auto px-3 sm:px-6 lg:px-8 space-y-6 pb-32">
        <PageHero
          tone="peach"
          title="Your closet"
          tagline="Browse what you own, pull pieces together, and send them to the styling table."
          stats={[
            { label: 'pieces', value: wardrobe.length },
            { label: 'categories', value: new Set(wardrobe.map((w) => w.category)).size },
            { label: 'photo scans', value: wardrobe.filter((w) => w.photoId).length },
          ]}
          actions={
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => handleUploadPhotos(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingCount > 0}
                className="h-11 px-5 rounded-full bg-[#2547E0] text-[#FFFFFF] text-sm font-semibold inline-flex items-center gap-2 transition-transform hover:-translate-y-0.5 disabled:opacity-50"
              >
                {uploadingCount > 0 ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploadingCount > 0 ? `Scanning ${uploadingCount}...` : 'Scan Photos with AI'}
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm((v) => !v)}
                aria-expanded={showManualForm}
                className="ps-glass h-11 px-5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-transform hover:-translate-y-0.5"
              >
                <Plus className="w-4 h-4" />
                Add Manually
              </button>
            </>
          }
        >
          <ClothesRail items={wardrobe} photos={wardrobePhotos} onOpen={openItem} />
        </PageHero>

        {notice && (
          <div role="status" className="rounded-2xl bg-[#132466]/60 px-5 py-3 text-sm font-medium">{notice}</div>
        )}
        {error && (
          <div role="alert" className="rounded-2xl bg-[#243C9A]/70 px-5 py-3 text-sm font-medium">{error}</div>
        )}

        {/* ==================== MANUAL ENTRY FORM ==================== */}
        {showManualForm && (
          <form
            onSubmit={handleAddManual}
            className="rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/15 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <label className="space-y-1 text-xs font-medium text-[#E6ECFB]/75 lg:col-span-2">
              <span>Garment Name *</span>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="e.g., Ivory Linen Shirt"
                className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#E6ECFB]/75">
              <span>Category</span>
              <select
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value as WardrobeCategory)}
                className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
              >
                {WARDROBE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium text-[#E6ECFB]/75">
              <span>Warmth</span>
              <select
                value={manualWarmth}
                onChange={(e) => setManualWarmth(e.target.value as WardrobeItem['warmth'])}
                className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
              >
                <option value="Warm Weather">Warm Weather</option>
                <option value="All-Season">All-Season</option>
                <option value="Cool & Cold">Cool &amp; Cold</option>
              </select>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Color swatch"
                value={manualHex}
                onChange={(e) => setManualHex(e.target.value)}
                className="h-10 w-10 rounded-lg border border-[#E6ECFB]/15 bg-[#0B1536] p-1 shrink-0"
              />
              <button
                type="submit"
                className="flex-1 h-10 rounded-full bg-[#2547E0] text-[#FFFFFF] text-xs font-medium hover:bg-[#2547E0]/88"
              >
                Save Piece
              </button>
            </div>
          </form>
        )}

        {/* ==================== CLOSET NAVIGATION ==================== */}
        <div className="space-y-3">
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-7">
            {(['All', ...WARDROBE_CATEGORIES] as Array<'All' | WardrobeCategory>).map((cat) => {
              const active = categoryFilter === cat;
              const count = cat === 'All' ? wardrobe.length : wardrobe.filter((w) => w.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  aria-pressed={active}
                  className="group relative shrink-0 w-[88px] sm:w-auto rounded-t-[2.75rem] rounded-b-3xl pt-3 pb-2.5 flex flex-col items-center gap-1"
                >
                  {active ? (
                    <motion.span layoutId="closet-cat" className="absolute inset-0 rounded-t-[2.75rem] rounded-b-3xl bg-[#2547E0]" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
                  ) : (
                    <span className="absolute inset-0 rounded-t-[2.75rem] rounded-b-3xl bg-[#0B1536]/70" />
                  )}
                  <span className="relative w-11 h-11 transition-transform group-hover:-translate-y-1">
                    {cat === 'All' ? (
                      <span className={`w-full h-full flex items-center justify-center font-serif text-2xl ${active ? 'text-white' : ''}`}>{count}</span>
                    ) : (
                      <GarmentShapeArt shape={CATEGORY_SHAPE[cat]} color={active ? '#FFCDB5' : '#B7A6EE'} className="w-full h-full" />
                    )}
                  </span>
                  <span className={`relative text-xs font-semibold ${active ? 'text-white' : ''}`}>
                    {cat}
                    {cat !== 'All' && <span className="opacity-60 tabular-nums"> {count}</span>}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="ps-glass rounded-[2rem] p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="relative flex-1">
                <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 opacity-50" />
                <input
                  type="search"
                  aria-label="Search wardrobe by name, colour or category"
                  placeholder="Search name or colour"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-10 w-full !pl-10 bg-[#0B1536] border border-[#E6ECFB]/10 text-sm"
                />
              </div>
              <select
                aria-label="Filter by season warmth"
                value={warmthFilter}
                onChange={(e) => setWarmthFilter(e.target.value)}
                className="h-10 bg-[#0B1536] border border-[#E6ECFB]/10 text-sm font-medium"
              >
                <option value="All">All climates</option>
                <option value="Warm Weather">Warm Weather</option>
                <option value="All-Season">All-Season</option>
                <option value="Cool & Cold">Cool &amp; Cold</option>
              </select>
              <select
                aria-label="Filter by occasion"
                value={occasionFilter}
                onChange={(e) => setOccasionFilter(e.target.value)}
                className="h-10 bg-[#0B1536] border border-[#E6ECFB]/10 text-sm font-medium"
              >
                <option value="All">All occasions</option>
                {occasions.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div role="group" aria-label="Filter by colour" className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-1">
              <button
                type="button"
                onClick={() => setColorFilter('All')}
                aria-pressed={colorFilter === 'All'}
                className={`h-8 px-3 shrink-0 rounded-full text-xs font-semibold ${colorFilter === 'All' ? 'bg-[#2547E0] text-white' : 'bg-[#0B1536]'}`}
              >
                Any colour
              </button>
              {colours.map(([name, hex]) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-label={name}
                  aria-pressed={colorFilter === name}
                  onClick={() => setColorFilter(colorFilter === name ? 'All' : name)}
                  className={`w-8 h-8 shrink-0 rounded-full border-2 border-white shadow transition-transform hover:scale-110 ${
                    colorFilter === name ? 'ring-2 ring-[#E6ECFB] scale-110' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 text-sm">
          <p className="font-medium" aria-live="polite">
            Showing {filteredWardrobe.length} of {wardrobe.length}. Tap + or drag pieces together to build an outfit.
          </p>
          {filtersActive && (
            <button type="button" onClick={clearFilters} className="shrink-0 underline underline-offset-4 font-semibold">
              Clear filters
            </button>
          )}
        </div>

        {filteredWardrobe.length === 0 && (
          <div role="status" className="rounded-[2rem] bg-[#0B1536]/80 p-10 text-center space-y-2">
            <p className="font-serif text-2xl">
              {wardrobe.length === 0 ? 'Your wardrobe is empty' : 'No pieces match these filters'}
            </p>
            <p className="text-sm text-[#E6ECFB]/75">
              {wardrobe.length === 0
                ? 'Upload photos of clothes you own or add a piece by hand to start building outfits.'
                : 'Try a different category, colour, occasion or search word.'}
            </p>
          </div>
        )}

        {/* ==================== GALLERY ==================== */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-6">
          <AnimatePresence mode="popLayout">
            {filteredWardrobe.map((item) => {
              const isPicked = picked.includes(item.id);
              return (
                <motion.article
                  key={item.id}
                  layout
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6, rotate: -8 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                  className="group relative select-none"
                  onPointerDown={begin(item.id, item.name)}
                >
                  <button
                    type="button"
                    onClick={() => openItem(item)}
                    className={`ps-studio block w-full aspect-[4/5] rounded-t-[7rem] rounded-b-[1.75rem] overflow-hidden transition-shadow ${
                      isPicked ? 'ring-[3px] ring-[#5E7CF0]' : 'group-hover:shadow-[0_28px_44px_-28px_rgba(0,0,0,0.9)]'
                    }`}
                  >
                    <GarmentThumb
                      item={item}
                      photos={wardrobePhotos}
                      padding="14%"
                      className="w-full h-full transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3"
                    />
                    <span className="sr-only">Open details for {item.name}</span>
                  </button>
                  <button
                    type="button"
                    data-nodrag
                    onClick={() => togglePick(item.id)}
                    aria-pressed={isPicked}
                    aria-label={isPicked ? `Remove ${item.name} from outfit` : `Add ${item.name} to outfit`}
                    className={`absolute right-1.5 top-1.5 w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-75 ${
                      isPicked ? 'bg-[#2547E0] text-white' : 'bg-[#0B1536]'
                    }`}
                  >
                    {isPicked ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </button>
                  <div className="pt-2.5 px-1 flex items-start gap-1">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold leading-snug">{item.name}</h3>
                      <p className="text-xs text-[#E6ECFB]/65 mt-0.5">{item.warmth}, {item.volumeLiters} L</p>
                    </div>
                    <span data-grip aria-hidden="true" className="lg:opacity-0 group-hover:opacity-60 opacity-50 cursor-grab p-1" style={{ touchAction: 'none' }}>
                      <GripVertical className="w-4 h-4" />
                    </span>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {/* ==================== OUTFIT TRAY ==================== */}
      {createPortal(
        <AnimatePresence>
          {(pickedItems.length > 0 || drag) && (
            <motion.div
              data-dropzone="outfit-tray"
              initial={{ y: 120, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 120, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 26 }}
              className={`fixed z-40 inset-x-3 bottom-24 lg:bottom-5 mx-auto max-w-2xl ps-glass rounded-[2rem] p-2.5 flex items-center gap-3 ${
                drag?.overZone === 'outfit-tray' ? 'ring-[3px] ring-[#5E7CF0]' : ''
              }`}
            >
              <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {pickedItems.length === 0 && <p className="px-3 py-3 text-sm font-semibold">Drop here to start an outfit</p>}
                <AnimatePresence>
                  {pickedItems.map((item) => (
                    <motion.button
                      key={item.id}
                      type="button"
                      initial={{ scale: 0, rotate: -30 }}
                      animate={{ scale: 1, rotate: 0 }}
                      exit={{ scale: 0 }}
                      onClick={() => togglePick(item.id)}
                      aria-label={`Remove ${item.name} from outfit`}
                      title={item.name}
                      className="ps-studio shrink-0 w-13 h-13 rounded-2xl overflow-hidden"
                    >
                      <GarmentThumb item={item} photos={wardrobePhotos} className="w-full h-full" />
                    </motion.button>
                  ))}
                </AnimatePresence>
              </div>
              {pickedItems.length > 0 && (
                <>
                  <button type="button" onClick={() => setPicked([])} aria-label="Clear outfit tray" className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-[#E6ECFB]/10">
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStylePieces(picked)}
                    className="h-12 px-5 shrink-0 rounded-full bg-[#2547E0] text-white text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    Style {pickedItems.length}
                  </button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
      <DragGhost drag={drag} />

      {/* ==================== PIECE INSPECTOR ==================== */}
      {createPortal(
        <AnimatePresence>
          {selectedItem && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={selectedItem.name}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[#E6ECFB]/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
              onClick={() => setSelectedItem(null)}
            >
              <motion.div
                initial={{ y: 60, scale: 0.96 }}
                animate={{ y: 0, scale: 1 }}
                exit={{ y: 60, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] bg-[#0B1536] text-[#E6ECFB] grid sm:grid-cols-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="ps-studio aspect-square sm:aspect-auto sm:min-h-[420px] max-h-[40vh] sm:max-h-none w-full">
                  <GarmentThumb item={selectedItem} photos={wardrobePhotos} padding="14%" className="w-full h-full" />
                </div>
                <div className="p-6 space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm text-[#E6ECFB]/65">{selectedItem.category}</p>
                      <h2 className="text-3xl leading-tight">{selectedItem.name}</h2>
                    </div>
                    <button type="button" autoFocus onClick={() => setSelectedItem(null)} aria-label="Close modal" className="w-10 h-10 shrink-0 rounded-full bg-[#0E1A44] flex items-center justify-center">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <dl className="divide-y divide-[#E6ECFB]/10 text-sm">
                    {[
                      ['Colour', `${selectedItem.colorName}${selectedItem.pattern ? `, ${selectedItem.pattern.toLowerCase()}` : ''}`],
                      ['Climate', selectedItem.warmth],
                      ['In the suitcase', `${selectedItem.volumeLiters} L, ${selectedItem.weightGrams} g`],
                      ['Occasions', selectedItem.activities.join(', ') || 'None tagged'],
                    ].map(([k, v]) => (
                      <div key={k} className="py-2.5 flex justify-between gap-4">
                        <dt className="text-[#E6ECFB]/65 shrink-0">{k}</dt>
                        <dd className="font-semibold text-right">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {selectedItem.notes && <p className="text-sm leading-relaxed text-[#E6ECFB]/75">{selectedItem.notes}</p>}
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const id = selectedItem.id;
                        setSelectedItem(null);
                        onStylePieces(picked.includes(id) ? picked : [...picked, id]);
                      }}
                      className="h-12 rounded-full bg-[#2547E0] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      Style this piece
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!confirmRemove) {
                          setConfirmRemove(true);
                          return;
                        }
                        setPicked((prev) => prev.filter((p) => p !== selectedItem.id));
                        onDeleteWardrobeItem(selectedItem.id);
                        setSelectedItem(null);
                      }}
                      className={`h-11 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 ${
                        confirmRemove ? 'bg-[#A8432A] text-white' : 'bg-[#243C9A]/60'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                      {confirmRemove ? 'Tap again to remove for good' : 'Remove Item'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

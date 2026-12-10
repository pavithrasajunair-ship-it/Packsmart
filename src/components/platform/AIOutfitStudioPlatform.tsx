import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CloudSun, GripVertical, Pencil, Trash2 } from 'lucide-react';
import {
  Check,
  Heart,
  Loader2,
  Luggage,
  Plus,
  RefreshCw,
  Shirt,
  ShoppingBag,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  AIMatchedOutfit,
  AIMatchSession,
  AIMissingPieceSuggestion,
  DayOutfitPlan,
  OutfitCombination,
  PackingItem,
  PackingList,
  WardrobeCategory,
  WardrobeItem,
} from '../../types';
import {
  addDaysToDateStr,
  calculateTripDays,
  estimateItemVolumeLiters,
} from '../../utils/packingEngine';
import { compressImageFileToJpegDataUrl, uid } from '../../utils/storage';
import { PageHero } from './PageHero';
import type { WeatherReport } from '../../types';
import { WARDROBE_CATEGORIES } from '../../types';
import { GarmentThumb } from '../fashion/GarmentArt';
import { OutfitFlatlay } from '../fashion/OutfitFlatlay';
import { DragGhost, usePointerDrag } from './usePointerDrag';
import { climateFromWeather, OCCASIONS, suggestLooks, type Climate } from '../../utils/styleMatcher';
import type { PlatformRoute } from './HomePage';

interface AIOutfitStudioPlatformProps {
  lists: PackingList[];
  selectedTripId: string | null;
  wardrobe: WardrobeItem[];
  wardrobePhotos: Record<string, string>;
  savedOutfits: OutfitCombination[];
  isOnline: boolean;
  aiConfigured: boolean;
  onSelectTrip: (tripId: string) => void;
  onAddWardrobeItem: (item: WardrobeItem) => void;
  onSaveWardrobePhoto: (photoId: string, dataUrl: string) => Promise<void>;
  onSaveOutfit: (outfit: OutfitCombination) => void;
  onToggleFavoriteOutfit: (outfitId: string) => void;
  onUpdateTripDayOutfits: (tripId: string, dayOutfits: DayOutfitPlan[]) => void;
  onSyncWardrobeToTrip: (tripId: string, items: PackingItem[]) => number;
  onAddMissingPieceToShopping: (
    tripId: string,
    suggestion: AIMissingPieceSuggestion
  ) => boolean;
  onDeleteOutfit: (outfitId: string) => void;
  styleDraft: string[];
  onDraftConsumed: () => void;
  onSaveWeather: (tripId: string, weather: WeatherReport) => void;
  onNavigate: (route: PlatformRoute) => void;
}

const OCCASION_OPTIONS = [
  'City Sightseeing',
  'Smart Dinner',
  'Travel Day',
  'Cafe & Gallery',
  'Business Casual',
  'Resort & Coastal',
  'Evening Out',
];

const WEATHER_OPTIONS = [
  'Mild & Layered (16°–23°C)',
  'Warm & Sunny (25°–32°C)',
  'Cool & Crisp (8°–15°C)',
  'Rainy & Humid (20°–27°C)',
  'Cold & Winter (0°–8°C)',
];

export const AIOutfitStudioPlatform: React.FC<AIOutfitStudioPlatformProps> = ({
  lists,
  selectedTripId,
  wardrobe,
  wardrobePhotos,
  savedOutfits,
  isOnline,
  aiConfigured,
  onSelectTrip,
  onAddWardrobeItem,
  onSaveWardrobePhoto,
  onSaveOutfit,
  onToggleFavoriteOutfit,
  onUpdateTripDayOutfits,
  onSyncWardrobeToTrip,
  onAddMissingPieceToShopping,
  onDeleteOutfit,
  styleDraft,
  onDraftConsumed,
  onSaveWeather,
  onNavigate,
}) => {
  const activeTrip = useMemo(
    () =>
      lists.find((l) => l.id === selectedTripId) ||
      lists.find((l) => !l.completed) ||
      lists[0] ||
      null,
    [lists, selectedTripId]
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [destination, setDestination] = useState(
    activeTrip?.destination || activeTrip?.title || 'Kyoto, Japan'
  );
  const [durationDays, setDurationDays] = useState(
    activeTrip ? Math.min(7, Math.max(2, calculateTripDays(activeTrip.startDate, activeTrip.endDate))) : 4
  );
  const [weatherSummary, setWeatherSummary] = useState(
    activeTrip?.weather
      ? `${activeTrip.weather.summary.avgLow}°–${activeTrip.weather.summary.avgHigh}°C, ${activeTrip.weather.summary.primaryCondition}`
      : WEATHER_OPTIONS[0]
  );
  const [selectedOccasions, setSelectedOccasions] = useState<string[]>([
    'City Sightseeing',
    'Smart Dinner',
    'Travel Day',
  ]);

  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadNotice, setUploadNotice] = useState('');
  const [uploadError, setUploadError] = useState('');

  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [session, setSession] = useState<AIMatchSession | null>(null);
  const [activeDayIndex, setActiveDayIndex] = useState<number>(1);
  const [swappingSlot, setSwappingSlot] = useState<{
    outfitId: string;
    itemId: string;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const wardrobeMap = useMemo(() => {
    const map = new Map<string, WardrobeItem>();
    wardrobe.forEach((w) => map.set(w.id, w));
    return map;
  }, [wardrobe]);

  const toggleOccasion = (occ: string) => {
    setSelectedOccasions((prev) =>
      prev.includes(occ)
        ? prev.length > 1
          ? prev.filter((o) => o !== occ)
          : prev
        : [...prev, occ]
    );
  };

  const handleSelectTripChange = (tripId: string) => {
    onSelectTrip(tripId);
    const chosen = lists.find((l) => l.id === tripId);
    if (chosen) {
      setDestination(chosen.destination || chosen.title);
      setDurationDays(
        Math.min(7, Math.max(2, calculateTripDays(chosen.startDate, chosen.endDate)))
      );
      if (chosen.weather) {
        setWeatherSummary(
          `${chosen.weather.summary.avgLow}°–${chosen.weather.summary.avgHigh}°C, ${chosen.weather.summary.primaryCondition}`
        );
      }
    }
  };

  // Real Gemini Vision multi-photo clothing upload
  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!isOnline) {
      setUploadError('Connect to the internet for AI vision garment recognition.');
      return;
    }

    const fileArr = Array.from(files).slice(0, 8);
    setUploadingCount(fileArr.length);
    setUploadError('');
    setUploadNotice('');
    let added = 0;

    for (const file of fileArr) {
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
          setUploadError(data.error || `Could not analyze ${file.name}.`);
          continue;
        }
        const det = data.detected;
        const photoId = uid('photo');
        await onSaveWardrobePhoto(photoId, compressed.dataUrl);
        const newItem: WardrobeItem = {
          id: uid('ward'),
          name: det.name || 'Uploaded Garment',
          category: det.category as WardrobeCategory,
          colorName: det.colorName || 'Neutral',
          colorHex: det.colorHex || '#1B1926',
          secondaryColors: det.secondaryColors || [],
          pattern: det.pattern || 'Solid',
          style: det.style || 'Smart Casual',
          fabric: det.fabric || 'Cotton Blend',
          warmth: det.warmth || 'All-Season',
          activities: Array.isArray(det.occasions) ? det.occasions : ['Everyday'],
          weightGrams: det.estimatedWeightGrams || 240,
          volumeLiters: det.estimatedVolumeLiters || 1.1,
          reusableDays: 2,
          notes: det.stylingNote || '',
          photoId,
          aiDetected: true,
        };
        onAddWardrobeItem(newItem);
        added += 1;
      } catch {
        setUploadError(`Failed to process ${file.name}. Please try a clearer image.`);
      }
    }

    setUploadingCount(0);
    if (added > 0) {
      setUploadNotice(
        `Scanned and added ${added} ${added === 1 ? 'garment' : 'garments'} to your digital wardrobe.`
      );
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Real Owned-Wardrobe AI Outfit Generation
  const handleGenerateOutfits = async () => {
    if (wardrobe.length < 2) {
      setMatchError('Add or upload at least 2 garments in your wardrobe first.');
      return;
    }
    if (!isOnline) {
      setMatchError('An internet connection is required to generate AI outfits.');
      return;
    }

    setMatching(true);
    setMatchError('');
    setStatusMessage('');

    try {
      const startDate = activeTrip?.startDate || new Date().toISOString().slice(0, 10);
      const endDate = addDaysToDateStr(startDate, Math.max(1, durationDays - 1));

      const res = await fetch('/api/ai/match-outfits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination,
          startDate,
          endDate,
          durationDays,
          weatherSummary,
          occasions: selectedOccasions,
          wardrobeItems: wardrobe.map((w) => ({
            id: w.id,
            name: w.name,
            category: w.category,
            colorName: w.colorName,
            pattern: w.pattern,
            style: w.style,
            fabric: w.fabric,
            warmth: w.warmth,
            occasions: w.activities,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMatchError(data.error || 'Could not generate outfit combinations.');
        return;
      }

      const outfitsWithDates: AIMatchedOutfit[] = (data.outfits || []).map(
        (o: AIMatchedOutfit, idx: number) => ({
          ...o,
          id: o.id || uid('ai_look'),
          dayIndex: idx + 1,
          date: addDaysToDateStr(startDate, idx),
        })
      );

      const newSession: AIMatchSession = {
        generatedAt: new Date().toISOString(),
        destination,
        startDate,
        endDate,
        durationDays: outfitsWithDates.length,
        weatherSummary,
        occasions: selectedOccasions,
        capsuleSummary: data.capsuleSummary || '',
        outfits: outfitsWithDates,
        missingPieces: data.missingPieces || [],
        stats: data.stats || {
          totalOutfits: outfitsWithDates.length,
          uniquePiecesUsed: new Set(outfitsWithDates.flatMap((o) => o.itemIds)).size,
          reusedPiecesCount: 0,
        },
      };

      setSession(newSession);
      setActiveDayIndex(1);
      setSwappingSlot(null);

      // Persist daily outfit calendar to selected trip
      if (activeTrip) {
        const dayPlans: DayOutfitPlan[] = outfitsWithDates.map((o) => ({
          dayIndex: o.dayIndex,
          date: o.date || addDaysToDateStr(startDate, o.dayIndex - 1),
          label: `Day ${o.dayIndex}`,
          outfitName: o.title,
          itemIds: o.itemIds,
          activity: o.occasion,
          whyItWorks: o.whyItWorks,
        }));
        onUpdateTripDayOutfits(activeTrip.id, dayPlans);
      }
    } catch {
      setMatchError('Unable to reach AI Outfit Matcher right now. Please try again.');
    } finally {
      setMatching(false);
    }
  };

  // Interactive Click-to-Replace Garment Swapping
  const handleReplaceGarment = (outfitId: string, oldItemId: string, newItemId: string) => {
    if (!session) return;
    const updatedOutfits = session.outfits.map((o) => {
      if (o.id !== outfitId) return o;
      return {
        ...o,
        itemIds: o.itemIds.map((id) => (id === oldItemId ? newItemId : id)),
      };
    });

    const usageCounts = new Map<string, number>();
    updatedOutfits.forEach((o) =>
      o.itemIds.forEach((id) => usageCounts.set(id, (usageCounts.get(id) || 0) + 1))
    );

    const updatedSession: AIMatchSession = {
      ...session,
      outfits: updatedOutfits,
      stats: {
        totalOutfits: updatedOutfits.length,
        uniquePiecesUsed: usageCounts.size,
        reusedPiecesCount: Array.from(usageCounts.values()).filter((c) => c > 1).length,
      },
    };
    setSession(updatedSession);
    setSwappingSlot(null);

    if (activeTrip) {
      onUpdateTripDayOutfits(
        activeTrip.id,
        updatedOutfits.map((o) => ({
          dayIndex: o.dayIndex,
          date: o.date || addDaysToDateStr(activeTrip.startDate, o.dayIndex - 1),
          label: `Day ${o.dayIndex}`,
          outfitName: o.title,
          itemIds: o.itemIds,
          activity: o.occasion,
          whyItWorks: o.whyItWorks,
        }))
      );
    }
  };

  const handleSaveLook = (look: AIMatchedOutfit) => {
    const combo: OutfitCombination = {
      id: uid('outfit'),
      name: look.title,
      itemIds: look.itemIds,
      occasion: look.occasion,
      weatherFit: look.weatherFit,
      whyItWorks: look.whyItWorks,
      stylingTip: look.stylingTip,
      aiGenerated: true,
      isFavorite: true,
      createdAt: new Date().toISOString(),
    };
    onSaveOutfit(combo);
    setStatusMessage(`Saved "${look.title}" to your favorite looks.`);
    window.setTimeout(() => setStatusMessage(''), 3000);
  };

  const handleSyncCapsuleToSuitcase = () => {
    if (!session || !activeTrip) return;
    const uniqueIds = Array.from(new Set(session.outfits.flatMap((o) => o.itemIds)));
    const packingItems: PackingItem[] = uniqueIds
      .map((id) => wardrobeMap.get(id))
      .filter((w): w is WardrobeItem => Boolean(w))
      .map((w, idx) => ({
        id: uid('item'),
        name: w.name,
        category:
          w.category === 'Footwear'
            ? 'Footwear'
            : w.category === 'Accessories'
            ? 'Accessories'
            : 'Clothing',
        quantity: 1,
        packed: false,
        weightGrams: w.weightGrams,
        volumeLiters:
          w.volumeLiters || estimateItemVolumeLiters(w.category, w.weightGrams),
        priority: 'Essential',
        essential: true,
        aiRecommended: true,
        notes: `${w.colorName} · Capsule wardrobe piece`,
        order: idx,
      }));

    const addedCount = onSyncWardrobeToTrip(activeTrip.id, packingItems);
    setStatusMessage(
      addedCount > 0
        ? `Synced ${addedCount} capsule pieces into "${activeTrip.title}".`
        : `All capsule pieces are already packed in "${activeTrip.title}".`
    );
    window.setTimeout(() => setStatusMessage(''), 3500);
  };

  const activeOutfit = useMemo(() => {
    if (!session) return null;
    return (
      session.outfits.find((o) => o.dayIndex === activeDayIndex) ||
      session.outfits[0] ||
      null
    );
  }, [session, activeDayIndex]);

  const swapCandidates = useMemo(() => {
    if (!swappingSlot) return [];
    const currentItem = wardrobeMap.get(swappingSlot.itemId);
    if (!currentItem) return wardrobe;
    const sameCategory = wardrobe.filter(
      (w) => w.category === currentItem.category && w.id !== currentItem.id
    );
    return sameCategory.length > 0
      ? sameCategory
      : wardrobe.filter((w) => w.id !== currentItem.id);
  }, [swappingSlot, wardrobe, wardrobeMap]);

  // ---------------- Styling table: mix and match by hand ----------------
  const resolve = (ids: string[]) =>
    ids.map((id) => wardrobeMap.get(id)).filter((w): w is WardrobeItem => Boolean(w));

  const [table, setTable] = useState<string[]>(() =>
    styleDraft.length ? styleDraft : activeTrip?.dayOutfits?.[0]?.itemIds ?? []
  );
  const [lookName, setLookName] = useState('');
  const [occasion, setOccasion] = useState(OCCASIONS[0].label);
  const [climateChoice, setClimateChoice] = useState<Climate | null>(null);
  const [drawer, setDrawer] = useState<'All' | WardrobeCategory>('All');
  const [wearDay, setWearDay] = useState(1);
  const [tableNote, setTableNote] = useState('');
  const [forecastBusy, setForecastBusy] = useState(false);
  const tableRef = useRef<HTMLElement | null>(null);
  const tableItems = resolve(table);

  useEffect(() => {
    if (styleDraft.length) onDraftConsumed();
  }, [styleDraft, onDraftConsumed]);

  /** One piece per body slot; a dress replaces top and bottom, and the reverse. */
  const putOnTable = (id: string) => {
    const piece = wardrobeMap.get(id);
    if (!piece) return;
    setTable((prev) => {
      if (prev.includes(id)) return prev;
      const kept = resolve(prev).filter((other) => {
        if (piece.category === 'Accessories') return true;
        if (other.category === piece.category) return false;
        if (piece.category === 'Dresses') return other.category !== 'Tops' && other.category !== 'Bottoms';
        if (piece.category === 'Tops' || piece.category === 'Bottoms') return other.category !== 'Dresses';
        return true;
      });
      return [...kept.map((k) => k.id), id];
    });
  };
  const takeOff = (id: string) => setTable((prev) => prev.filter((p) => p !== id));
  const { drag, begin, wasDragged } = usePointerDrag((id, zone) => {
    if (zone === 'board') putOnTable(id);
  });

  const forecastClimate = climateFromWeather(activeTrip?.weather);
  const climate: Climate = climateChoice ?? forecastClimate ?? 'Mild';
  const rainy = !climateChoice && (activeTrip?.weather?.summary.maxRainChance ?? 0) >= 40;
  const ideas = useMemo(
    () => suggestLooks(wardrobe, occasion, climate, rainy),
    [wardrobe, occasion, climate, rainy]
  );

  const tripDayCount = activeTrip
    ? Math.min(21, Math.max(1, calculateTripDays(activeTrip.startDate, activeTrip.endDate)))
    : 0;
  const defaultLookName = lookName.trim() || `${occasion} look`;

  const saveTable = () => {
    if (!tableItems.length) return;
    onSaveOutfit({
      id: uid('outfit'),
      name: defaultLookName,
      itemIds: tableItems.map((i) => i.id),
      occasion,
      weatherFit: `${climate} weather`,
      aiGenerated: false,
      isFavorite: false,
      createdAt: new Date().toISOString(),
    });
    setLookName('');
    setTableNote(`Saved "${defaultLookName}". It is in Saved looks below.`);
  };

  const wearOnDay = () => {
    if (!activeTrip || !tableItems.length) return;
    const day = Math.min(wearDay, tripDayCount);
    const plan: DayOutfitPlan = {
      dayIndex: day,
      date: addDaysToDateStr(activeTrip.startDate, day - 1),
      label: `Day ${day}`,
      outfitName: defaultLookName,
      itemIds: tableItems.map((i) => i.id),
      activity: occasion,
    };
    onUpdateTripDayOutfits(
      activeTrip.id,
      [...activeTrip.dayOutfits.filter((d) => d.dayIndex !== day), plan].sort((a, b) => a.dayIndex - b.dayIndex)
    );
    setTableNote(`Planned for day ${day} of ${activeTrip.title}.`);
  };

  const toPackingItems = (pieces: WardrobeItem[]): PackingItem[] =>
    pieces.map((w, idx) => ({
      id: uid('item'),
      name: w.name,
      category: w.category === 'Footwear' ? 'Footwear' : w.category === 'Accessories' ? 'Accessories' : 'Clothing',
      quantity: 1,
      packed: false,
      weightGrams: w.weightGrams,
      volumeLiters: w.volumeLiters || estimateItemVolumeLiters(w.category, w.weightGrams),
      priority: 'Helpful',
      notes: `${w.colorName}, from your closet`,
      order: idx,
    }));

  const packTable = () => {
    if (!activeTrip || !tableItems.length) return;
    const added = onSyncWardrobeToTrip(activeTrip.id, toPackingItems(tableItems));
    setTableNote(
      added > 0
        ? `Added ${added} ${added === 1 ? 'piece' : 'pieces'} to the ${activeTrip.title} checklist.`
        : `These pieces are already on the ${activeTrip.title} checklist.`
    );
  };

  const loadForecast = async () => {
    if (!activeTrip) return;
    setForecastBusy(true);
    setTableNote('');
    try {
      const params = new URLSearchParams({
        city: activeTrip.destination || activeTrip.title,
        startDate: activeTrip.startDate,
        endDate: activeTrip.endDate,
      });
      const res = await fetch(`/api/weather?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) setTableNote(data.error || 'Could not load the forecast for this city.');
      else {
        const report = data as WeatherReport;
        onSaveWeather(activeTrip.id, report);
        setClimateChoice(null);
        setWeatherSummary(`${report.summary.avgLow}°–${report.summary.avgHigh}°C, ${report.summary.primaryCondition}`);
      }
    } catch {
      setTableNote('Unable to reach the weather service right now.');
    } finally {
      setForecastBusy(false);
    }
  };

  const showOnTable = (ids: string[], name: string) => {
    setTable(ids);
    setLookName(name);
    setTableNote('');
    tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const drawerItems = drawer === 'All' ? wardrobe : wardrobe.filter((w) => w.category === drawer);

  return (
    <div className="ps-work relative min-h-[calc(100vh-4rem)] py-6 sm:py-10">
      <div className="max-w-[1240px] mx-auto px-3 sm:px-6 lg:px-8 space-y-8">
        <PageHero
          tone="night"
          title="Outfit studio"
          tagline="Mix and match what you own, plan each day of the trip, and keep the looks you love."
          stats={[
            { label: 'pieces owned', value: wardrobe.length },
            { label: 'looks saved', value: savedOutfits.length },
            { label: 'days planned', value: activeTrip?.dayOutfits.length ?? 0 },
          ]}
          actions={
            <>
              {lists.length > 0 && activeTrip && (
                <select
                  aria-label="Link to trip"
                  value={activeTrip.id}
                  onChange={(e) => handleSelectTripChange(e.target.value)}
                  className="h-11 max-w-full bg-[#0B1536] text-[#E6ECFB] text-sm font-semibold"
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      Trip: {l.title}
                    </option>
                  ))}
                </select>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => handleUploadFiles(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingCount > 0}
                className="h-11 px-5 rounded-full border border-white/35 text-sm font-semibold inline-flex items-center gap-2 hover:bg-white/10 transition-colors disabled:opacity-50"
              >
                {uploadingCount > 0 ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploadingCount > 0 ? `Analyzing ${uploadingCount}...` : 'Upload Garment Photos'}
              </button>
            </>
          }
        >
          <div className="ps-studio absolute inset-y-0 left-1/2 -translate-x-1/2 aspect-square max-w-full rounded-full p-8">
            <OutfitFlatlay items={tableItems.length ? tableItems : ideas[0]?.items ?? []} photos={wardrobePhotos} className="h-full" />
          </div>
        </PageHero>

        {(uploadNotice || statusMessage) && (
          <div role="status" className="rounded-2xl bg-[#132466]/60 px-5 py-3 text-sm font-medium">
            {uploadNotice || statusMessage}
          </div>
        )}
        {(uploadError || matchError) && (
          <div role="alert" className="rounded-2xl bg-[#243C9A]/70 px-5 py-3 text-sm font-medium">
            {uploadError || matchError}
          </div>
        )}

        {/* ==================== STYLING TABLE ==================== */}
        <section ref={tableRef} aria-label="Styling table" className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
          <div className="lg:col-span-7 min-w-0 space-y-3">
            <div
              data-dropzone="board"
              className={`ps-dusk relative rounded-[2.25rem] p-6 sm:p-10 transition-shadow ${drag?.overZone === 'board' ? 'ring-4 ring-[#5E7CF0]' : ''}`}
            >
              <OutfitFlatlay
                items={tableItems}
                photos={wardrobePhotos}
                onPick={(item) => takeOff(item.id)}
                pickLabel={(item) => `Take ${item.name} off the table`}
                className="max-w-[460px] mx-auto"
              />
              {tableItems.length === 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8 pointer-events-none">
                  <p className="font-serif text-3xl">An empty table</p>
                  <p className="text-sm mt-1 max-w-xs">Tap or drag pieces from your closet, or try one of the matches below.</p>
                </div>
              )}
              {tableItems.length > 0 && (
                <button type="button" onClick={() => setTable([])} className="ps-glass absolute right-4 top-4 z-10 h-9 px-4 rounded-full text-xs font-semibold">
                  Clear table
                </button>
              )}
            </div>

            <div className="ps-glass rounded-[2rem] p-4 space-y-3">
              <p className="text-sm text-[#E6ECFB]/75">
                {tableItems.length
                  ? `${tableItems.length} pieces, ${tableItems.reduce((n, i) => n + i.volumeLiters, 0).toFixed(1)} L, ${(tableItems.reduce((n, i) => n + i.weightGrams, 0) / 1000).toFixed(2)} kg. Tap a piece to take it off.`
                  : 'Your outfit totals show up here.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label="Outfit name"
                  value={lookName}
                  onChange={(e) => setLookName(e.target.value)}
                  placeholder="Name this outfit"
                  className="h-11 flex-1 min-w-0 bg-[#0B1536] border border-[#E6ECFB]/10 text-sm"
                />
                <button type="button" onClick={saveTable} disabled={!tableItems.length} className="h-11 px-5 rounded-full bg-[#2547E0] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-95 transition-transform disabled:opacity-40">
                  <Heart className="w-4 h-4" />
                  Save outfit
                </button>
              </div>
              {activeTrip && (
                <div className="flex flex-wrap gap-2">
                  <select aria-label="Trip day" value={Math.min(wearDay, tripDayCount)} onChange={(e) => setWearDay(Number(e.target.value))} className="h-10 bg-[#0B1536] border border-[#E6ECFB]/10 text-sm">
                    {Array.from({ length: tripDayCount }, (_, i) => (
                      <option key={i} value={i + 1}>Day {i + 1}</option>
                    ))}
                  </select>
                  <button type="button" onClick={wearOnDay} disabled={!tableItems.length} className="h-10 px-4 rounded-full bg-[#1A2C78] text-sm font-semibold disabled:opacity-40">
                    Wear on this day
                  </button>
                  <button type="button" onClick={packTable} disabled={!tableItems.length} className="h-10 px-4 rounded-full bg-[#132466] text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40">
                    <Luggage className="w-4 h-4" />
                    Pack these
                  </button>
                </div>
              )}
              <p role="status" className="text-sm font-semibold text-[#8FA8FF]">{tableNote}</p>
            </div>
          </div>

          {/* Closet drawer: a swipeable strip on phones, a grid on desktop */}
          <div className="lg:col-span-5 min-w-0 rounded-[2.25rem] bg-[#0B1536]/80 p-4 sm:p-5 space-y-3 self-stretch">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-2xl">Your pieces</h2>
              <button type="button" onClick={() => onNavigate('digital-wardrobe')} className="text-sm font-semibold underline underline-offset-4">
                Open closet
              </button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {(['All', ...WARDROBE_CATEGORIES] as Array<'All' | WardrobeCategory>).map((c) => (
                <button key={c} type="button" aria-pressed={drawer === c} onClick={() => setDrawer(c)} className={`shrink-0 h-8 px-3.5 rounded-full text-xs font-semibold ${drawer === c ? 'bg-[#2547E0] text-white' : 'bg-[#0E1A44]'}`}>
                  {c}
                </button>
              ))}
            </div>
            <div className="flex lg:grid lg:grid-cols-3 gap-2.5 overflow-x-auto lg:overflow-y-auto lg:max-h-[600px] snap-x no-scrollbar p-1">
              {drawerItems.map((item) => {
                const on = table.includes(item.id);
                return (
                  <div key={item.id} onPointerDown={begin(item.id, item.name)} className="relative shrink-0 w-28 lg:w-auto snap-start select-none">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      aria-pressed={on}
                      aria-label={on ? `Take ${item.name} off the table` : `Put ${item.name} on the table`}
                      onClick={() => {
                        if (wasDragged()) return;
                        if (on) takeOff(item.id);
                        else putOnTable(item.id);
                      }}
                      className={`ps-studio block w-full aspect-square rounded-3xl overflow-hidden ${on ? 'ring-[3px] ring-[#5E7CF0]' : ''}`}
                    >
                      <GarmentThumb item={item} photos={wardrobePhotos} className="w-full h-full" />
                    </motion.button>
                    {on && (
                      <span aria-hidden="true" className="absolute right-1.5 top-1.5 w-5 h-5 rounded-full bg-[#2547E0] text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                    <span data-grip aria-hidden="true" className="absolute left-1 top-1 p-1 opacity-45 cursor-grab" style={{ touchAction: 'none' }}>
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                    <p className="mt-1 text-[11px] font-medium leading-tight line-clamp-2">{item.name}</p>
                  </div>
                );
              })}
              {drawerItems.length === 0 && <p className="col-span-3 text-sm py-8 text-center w-full">Nothing in this category yet.</p>}
            </div>
          </div>
        </section>
        <DragGhost drag={drag} />

        {/* ==================== CLOSET MATCHES (rules, not AI) ==================== */}
        <section aria-label="Outfit suggestions" className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-3xl sm:text-4xl">Matches for {activeTrip?.destination || 'your next day out'}</h2>
            <p className="text-sm text-[#E6ECFB]/70 max-w-2xl">
              Picked by simple rules from the climate and occasion tags on your own pieces.{' '}
              {forecastClimate && !climateChoice
                ? `Climate comes from your saved forecast: ${activeTrip!.weather!.summary.avgLow}° to ${activeTrip!.weather!.summary.avgHigh}°C${rainy ? ', with rain likely' : ''}.`
                : forecastClimate
                ? 'You have overridden the forecast.'
                : 'No forecast is loaded, so choose the climate yourself.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {OCCASIONS.map((o) => (
              <button key={o.label} type="button" aria-pressed={occasion === o.label} onClick={() => setOccasion(o.label)} className={`h-9 px-4 rounded-full text-sm font-semibold transition-colors ${occasion === o.label ? 'bg-[#2547E0] text-white' : 'bg-[#0B1536]'}`}>
                {o.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['Warm', 'Mild', 'Cold'] as Climate[]).map((c) => (
              <button key={c} type="button" aria-pressed={climate === c} onClick={() => setClimateChoice(c)} className={`h-9 px-4 rounded-full text-sm font-semibold ${climate === c ? 'bg-[#2547E0] text-white' : 'bg-[#0B1536]'}`}>
                {c}
              </button>
            ))}
            {activeTrip && (
              <button type="button" onClick={loadForecast} disabled={forecastBusy || !isOnline} className="h-9 px-4 rounded-full border border-[#E6ECFB]/20 text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
                {forecastBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudSun className="w-4 h-4" />}
                {activeTrip.weather ? 'Use latest forecast' : 'Load forecast'}
              </button>
            )}
          </div>
          {ideas.length === 0 ? (
            <p className="rounded-3xl bg-[#0B1536]/80 p-8 text-center text-sm">
              Add a top and a bottom, or a dress, that suits {climate.toLowerCase()} weather to get matches.
            </p>
          ) : (
            <div className="flex md:grid md:grid-cols-3 gap-4 overflow-x-auto snap-x no-scrollbar">
              {ideas.map((idea) => (
                <article key={idea.key} className="shrink-0 w-[78%] sm:w-[46%] md:w-auto snap-start rounded-[2rem] bg-[#0B1536]/85 p-4 space-y-3">
                  <div className="ps-studio rounded-3xl p-4">
                    <OutfitFlatlay items={idea.items} photos={wardrobePhotos} />
                  </div>
                  <p className="text-sm text-[#E6ECFB]/75 min-h-10">{idea.items.map((i) => i.name).join(', ')}</p>
                  <button type="button" onClick={() => showOnTable(idea.items.map((i) => i.id), `${occasion} look`)} className="w-full h-10 rounded-full bg-[#2547E0] text-white text-sm font-semibold">
                    Try it on the table
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* ==================== STYLING BRIEF & CONTROLS ==================== */}
        <div className="rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/10 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[#E6ECFB]">
                Plan the whole trip with AI
              </h2>
              <p className="text-xs text-[#E6ECFB]/65 mt-0.5">
                Using {wardrobe.length} owned wardrobe pieces ({wardrobe.filter((w) => w.photoId).length}{' '}
                photo-scanned).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
              <span>Destination</span>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
              <span>Days to Style</span>
              <select
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
              >
                {[2, 3, 4, 5, 6, 7].map((d) => (
                  <option key={d} value={d}>
                    {d} Days ({d} distinct outfits)
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
              <span>Expected Weather</span>
              <input
                type="text"
                list="weather-presets"
                value={weatherSummary}
                onChange={(e) => setWeatherSummary(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
              />
              <datalist id="weather-presets">
                {WEATHER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#E6ECFB]/75">Occasions</p>
            <div className="flex flex-wrap gap-2">
              {OCCASION_OPTIONS.map((occ) => {
                const selected = selectedOccasions.includes(occ);
                return (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => toggleOccasion(occ)}
                    className={`h-9 px-3.5 rounded-lg text-xs font-medium border transition-colors ${
                      selected
                        ? 'bg-[#2547E0] text-[#FFFFFF] border-[#E6ECFB]'
                        : 'bg-[#0B1536] text-[#E6ECFB] border-[#E6ECFB]/15 hover:border-[#E6ECFB]'
                    }`}
                  >
                    {occ}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-[#E6ECFB]/10 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#E6ECFB]/75">
              {aiConfigured
                ? 'Powered by Gemini Vision & Owned-Wardrobe Capsule Engine'
                : 'Configure GEMINI_API_KEY in Secrets to enable live AI vision & matching'}
            </p>
            <button
              type="button"
              onClick={handleGenerateOutfits}
              disabled={matching || wardrobe.length < 2}
              className="h-11 px-6 rounded-full bg-[#2547E0] text-[#FFFFFF] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#2547E0]/88 transition-colors disabled:opacity-50"
            >
              {matching ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {matching
                  ? 'Styling Your Wardrobe...'
                  : session
                  ? 'Regenerate Capsule Plan'
                  : 'Generate Daily Outfits'}
              </span>
            </button>
          </div>
        </div>

        {/* ==================== GENERATED OUTFIT PLAN & LOOKBOARD ==================== */}
        {session && activeOutfit && (
          <div className="space-y-6">
            {/* Capsule Metrics & Sync Bar */}
            <div className="rounded-3xl bg-[#1A2C78]/45 border border-[#E6ECFB]/10 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-1 max-w-2xl">
                <p className="text-xs font-medium text-[#E6ECFB]/65">Capsule Efficiency Summary</p>
                <p className="text-sm font-medium text-[#E6ECFB] leading-relaxed">
                  {session.capsuleSummary}
                </p>
                <p className="text-xs text-[#E6ECFB]/70 tabular-nums">
                  {session.stats.totalOutfits} unique looks · {session.stats.uniquePiecesUsed}{' '}
                  pieces packed · {session.stats.reusedPiecesCount} versatile items reused
                </p>
              </div>
              {activeTrip && (
                <button
                  type="button"
                  onClick={handleSyncCapsuleToSuitcase}
                  className="h-10 px-5 rounded-full bg-[#2547E0] text-[#FFFFFF] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#2547E0]/88 transition-colors shrink-0 self-start lg:self-auto"
                >
                  <Luggage className="w-4 h-4" />
                  <span>Sync Capsule to {activeTrip.title}</span>
                </button>
              )}
            </div>

            {/* Day Selector Tabs */}
            <div className="flex flex-wrap gap-2">
              {session.outfits.map((look) => {
                const isActive = look.dayIndex === activeOutfit.dayIndex;
                return (
                  <button
                    key={look.id}
                    type="button"
                    onClick={() => {
                      setActiveDayIndex(look.dayIndex);
                      setSwappingSlot(null);
                    }}
                    className={`h-10 px-4 rounded-lg text-xs font-medium border transition-colors ${
                      isActive
                        ? 'bg-[#2547E0] text-[#FFFFFF] border-[#E6ECFB]'
                        : 'bg-[#0B1536] text-[#E6ECFB] border-[#E6ECFB]/15 hover:border-[#E6ECFB]'
                    }`}
                  >
                    Day {look.dayIndex} · {look.occasion}
                  </button>
                );
              })}
            </div>

            {/* Active Outfit Composition Card */}
            <div className="rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/10 p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#E6ECFB]/75">
                    Day {activeOutfit.dayIndex}
                    {activeOutfit.date ? ` · ${activeOutfit.date}` : ''} · {activeOutfit.occasion}
                  </p>
                  <h3 className="font-serif text-3xl font-medium text-[#E6ECFB]">
                    {activeOutfit.title}
                  </h3>
                  <p className="text-xs text-[#E6ECFB]/65">
                    Weather fit: {activeOutfit.weatherFit}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleSaveLook(activeOutfit)}
                  className="h-10 px-4 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-xs font-medium text-[#E6ECFB] inline-flex items-center gap-1.5 hover:border-[#E6ECFB] transition-colors shrink-0 self-start"
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>Save Outfit</span>
                </button>
              </div>

              <div className="ps-dusk rounded-3xl p-5 space-y-3">
                <OutfitFlatlay items={resolve(activeOutfit.itemIds)} photos={wardrobePhotos} className="max-w-[360px] mx-auto" />
                <button type="button" onClick={() => showOnTable(activeOutfit.itemIds, activeOutfit.title)} className="ps-glass mx-auto flex h-10 px-4 rounded-full text-sm font-semibold items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5" />
                  Edit on the table
                </button>
              </div>

              {/* Pieces, with swap */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {activeOutfit.itemIds.map((itemId) => {
                  const piece = wardrobeMap.get(itemId);
                  if (!piece) return null;
                  const isSwappingThis =
                    swappingSlot?.outfitId === activeOutfit.id &&
                    swappingSlot?.itemId === itemId;

                  return (
                    <div
                      key={itemId}
                      className={`rounded-3xl border overflow-hidden flex flex-col justify-between bg-[#0B1536] ${
                        isSwappingThis ? 'border-[#E6ECFB] ring-1 ring-[#E6ECFB]' : 'border-[#E6ECFB]/10'
                      }`}
                    >
                      <div className="ps-studio aspect-square w-full flex items-center justify-center overflow-hidden">
                        <GarmentThumb item={piece} photos={wardrobePhotos} className="w-full h-full" />
                      </div>
                      <div className="p-3.5 space-y-2">
                        <div>
                          <p className="text-xs font-semibold text-[#E6ECFB] truncate">
                            {piece.name}
                          </p>
                          <p className="text-[11px] text-[#E6ECFB]/75 truncate">
                            {piece.category} · {piece.colorName}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSwappingSlot(
                              isSwappingThis
                                ? null
                                : { outfitId: activeOutfit.id, itemId }
                            )
                          }
                          className="w-full h-8 rounded-md bg-[#0B1536] border border-[#E6ECFB]/12 text-[11px] font-medium text-[#E6ECFB] inline-flex items-center justify-center gap-1 hover:border-[#E6ECFB] transition-colors"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{isSwappingThis ? 'Cancel Swap' : 'Swap Piece'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Inline Swap Selector Panel */}
              {swappingSlot && swappingSlot.outfitId === activeOutfit.id && (
                <div className="rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/15 p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#E6ECFB]">
                    Choose a replacement from your wardrobe:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {swapCandidates.slice(0, 8).map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() =>
                          handleReplaceGarment(
                            activeOutfit.id,
                            swappingSlot.itemId,
                            cand.id
                          )
                        }
                        className="p-2.5 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/12 hover:border-[#E6ECFB] text-left transition-colors"
                      >
                        <p className="text-xs font-semibold text-[#E6ECFB] truncate">
                          {cand.name}
                        </p>
                        <p className="text-[11px] text-[#E6ECFB]/75 truncate">
                          {cand.category} · {cand.colorName}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Styling Explanation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E6ECFB]/10">
                <div className="rounded-lg bg-[#0B1536] p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#E6ECFB]">Why this combination works</p>
                  <p className="text-sm text-[#E6ECFB]/75 leading-relaxed">
                    {activeOutfit.whyItWorks}
                  </p>
                </div>
                <div className="rounded-lg bg-[#132466]/25 p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#E6ECFB]">Styling note</p>
                  <p className="text-sm text-[#E6ECFB]/75 leading-relaxed">
                    {activeOutfit.stylingTip}
                  </p>
                </div>
              </div>
            </div>

            {/* Missing Wardrobe Pieces Recommendations */}
            {session.missingPieces.length > 0 && (
              <div className="rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/10 p-6 space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#E6ECFB]/75">Wardrobe Gap Analysis</p>
                  <h3 className="font-serif text-2xl font-medium text-[#E6ECFB]">
                    High-Impact Pieces to Expand Your Capsule
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {session.missingPieces.map((piece) => (
                    <div
                      key={piece.name}
                      className="rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/10 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#E6ECFB]">{piece.name}</p>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#243C9A]/60 text-[#E6ECFB] shrink-0">
                            +{piece.unlockedCombosCount} looks
                          </span>
                        </div>
                        <p className="text-xs text-[#E6ECFB]/65">
                          {piece.category} · Suggested shade: {piece.colorSuggestion}
                        </p>
                        <p className="text-xs text-[#E6ECFB]/75 leading-relaxed">
                          {piece.impactSummary}
                        </p>
                      </div>
                      {activeTrip && (
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onAddMissingPieceToShopping(activeTrip.id, piece);
                            setStatusMessage(
                              ok
                                ? `Added "${piece.name}" to ${activeTrip.title} shopping list.`
                                : `"${piece.name}" is already in your shopping list.`
                            );
                          }}
                          className="h-9 px-3.5 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-xs font-medium text-[#E6ECFB] inline-flex items-center justify-center gap-1.5 hover:border-[#E6ECFB] transition-colors self-start"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Add to Shopping List</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== SAVED LOOKS ==================== */}
        <section aria-label="Saved looks" className="space-y-4">
          <h2 className="text-3xl sm:text-4xl">Saved looks</h2>
          {savedOutfits.length === 0 ? (
            <p className="rounded-3xl bg-[#0B1536]/80 p-8 text-center text-sm">Save an outfit from the table and it will wait for you here.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedOutfits.map((look) => (
                <article key={look.id} className="rounded-[2rem] bg-[#0B1536]/85 p-4 space-y-3 flex flex-col">
                  <button type="button" onClick={() => showOnTable(look.itemIds, look.name)} aria-label={`Wear ${look.name} again`} className="ps-studio rounded-3xl p-5 block transition-transform hover:-translate-y-1">
                    <OutfitFlatlay items={resolve(look.itemIds)} photos={wardrobePhotos} />
                  </button>
                  <div className="flex-1">
                    <h3 className="font-serif text-xl">{look.name}</h3>
                    <p className="text-sm text-[#E6ECFB]/65">{look.occasion}, {look.weatherFit}</p>
                    <p className="text-xs text-[#E6ECFB]/65 mt-1">{resolve(look.itemIds).map((w) => w.name).join(', ')}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => showOnTable(look.itemIds, look.name)} className="flex-1 h-10 rounded-full bg-[#2547E0] text-white text-sm font-semibold">
                      Wear again
                    </button>
                    <button type="button" onClick={() => onToggleFavoriteOutfit(look.id)} aria-label={`Favourite ${look.name}`} aria-pressed={look.isFavorite} className="w-10 h-10 rounded-full bg-[#0E1A44] flex items-center justify-center active:scale-75 transition-transform">
                      <Heart className={`w-4 h-4 ${look.isFavorite ? 'fill-[#FF8F73] text-[#FF8F73]' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => window.confirm(`Delete "${look.name}"?`) && onDeleteOutfit(look.id)}
                      aria-label={`Delete ${look.name}`}
                      className="w-10 h-10 rounded-full bg-[#0E1A44] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

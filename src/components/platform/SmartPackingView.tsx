import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Loader2,
  Luggage,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  AISuggestedItem,
  PackingItem,
  PackingList,
} from '../../types';
import { LUGGAGE_PRESETS } from '../../types';
import {
  analyzeSuitcaseSpace,
  estimateItemVolumeLiters,
  generateOfflineAssistantAdvice,
  MemoryLearningInsights,
} from '../../utils/packingEngine';
import { uid } from '../../utils/storage';
import { FillCaseVisual, PageHero } from './PageHero';
import { PackCelebration, TickBox } from '../fashion/PackCelebration';
import { PackStation } from './PackStation';

interface SmartPackingViewProps {
  lists: PackingList[];
  selectedTripId: string | null;
  memoryInsights: MemoryLearningInsights;
  isOnline: boolean;
  aiConfigured: boolean;
  onSelectTrip: (tripId: string) => void;
  onUpdateList: (updated: PackingList) => void;
  onOpenClassicTripSubTab: (
    tripId: string,
    subTab: 'checklist' | 'suitcase' | 'before_leave' | 'group'
  ) => void;
}

const CATEGORIES = [
  'All',
  'Clothing',
  'Footwear',
  'Electronics',
  'Toiletries',
  'Accessories',
  'Documents',
  'Medicines & First Aid',
];

const QUICK_PROMPTS = [
  'What am I missing for this trip?',
  'How do I save suitcase space?',
  'Suggest weather-ready essentials',
  'Check carry-on liquids & electronics',
];

interface AssistantTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestedItems?: AISuggestedItem[];
  forgottenAlerts?: string[];
}

export const SmartPackingView: React.FC<SmartPackingViewProps> = ({
  lists,
  selectedTripId,
  memoryInsights,
  isOnline,
  aiConfigured,
  onSelectTrip,
  onUpdateList,
  onOpenClassicTripSubTab,
}) => {
  const activeTrip = useMemo(
    () =>
      lists.find((l) => l.id === selectedTripId) ||
      lists.find((l) => !l.completed) ||
      lists[0] ||
      null,
    [lists, selectedTripId]
  );

  const analysis = useMemo(
    () => (activeTrip ? analyzeSuitcaseSpace(activeTrip, memoryInsights) : null),
    [activeTrip, memoryInsights]
  );

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Clothing');
  const [newItemQty, setNewItemQty] = useState(1);

  // Intelligent Packing Assistant state
  const [assistantInput, setAssistantInput] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantTurns, setAssistantTurns] = useState<AssistantTurn[]>([]);
  const [addedFeedback, setAddedFeedback] = useState('');

  const filteredItems = useMemo(() => {
    if (!activeTrip) return [];
    if (selectedCategory === 'All') return activeTrip.items;
    return activeTrip.items.filter((i) => i.category === selectedCategory);
  }, [activeTrip, selectedCategory]);

  const packedCount = activeTrip ? activeTrip.items.filter((i) => i.packed).length : 0;
  const totalCount = activeTrip ? activeTrip.items.length : 0;
  const packedPct = totalCount > 0 ? Math.round((packedCount / totalCount) * 100) : 0;

  const missingCoreEssentials = useMemo(() => {
    if (!activeTrip) return [];
    const names = activeTrip.items.map((i) => i.name.toLowerCase());
    const checks = [
      { label: 'Phone charger & cable', match: ['charger', 'cable', 'usb'] },
      { label: 'Passport / Government ID', match: ['passport', 'id', 'licence'] },
      { label: 'Personal medication', match: ['medicine', 'medication', 'first aid'] },
      { label: 'Universal travel adapter', match: ['adapter', 'plug'] },
    ];
    return checks.filter((c) => !c.match.some((kw) => names.some((n) => n.includes(kw))));
  }, [activeTrip]);


  const handleToggleItem = (itemId: string) => {
    if (!activeTrip) return;
    onUpdateList({
      ...activeTrip,
      items: activeTrip.items.map((it) =>
        it.id === itemId ? { ...it, packed: !it.packed } : it
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDeleteItem = (itemId: string) => {
    if (!activeTrip) return;
    const item = activeTrip.items.find((it) => it.id === itemId);
    if (item) setRemoved({ tripId: activeTrip.id, item });
    onUpdateList({
      ...activeTrip,
      items: activeTrip.items.filter((it) => it.id !== itemId),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !newItemName.trim()) return;
    const weight =
      newItemCategory === 'Footwear'
        ? 620
        : newItemCategory === 'Electronics'
        ? 290
        : newItemCategory === 'Documents'
        ? 50
        : 220;
    const created: PackingItem = {
      id: uid('item'),
      name: newItemName.trim(),
      category: newItemCategory,
      quantity: Math.max(1, newItemQty),
      packed: false,
      weightGrams: weight,
      volumeLiters: estimateItemVolumeLiters(newItemCategory, weight),
      priority: 'Essential',
      essential: true,
      order: 0,
    };
    onUpdateList({
      ...activeTrip,
      items: [created, ...activeTrip.items],
      updatedAt: new Date().toISOString(),
    });
    setNewItemName('');
    setNewItemQty(1);
  };

  const handleAddSuggestedItem = (item: {
    name: string;
    category: string;
    quantity?: number;
    weightGrams?: number;
    reason?: string;
  }) => {
    if (!activeTrip) return;
    const exists = activeTrip.items.some(
      (i) => i.name.trim().toLowerCase() === item.name.trim().toLowerCase()
    );
    if (exists) {
      setAddedFeedback(`"${item.name}" is already in your checklist.`);
      window.setTimeout(() => setAddedFeedback(''), 2500);
      return;
    }
    const weight = item.weightGrams || 220;
    const created: PackingItem = {
      id: uid('item'),
      name: item.name,
      category: item.category || 'Miscellaneous',
      quantity: item.quantity || 1,
      packed: false,
      weightGrams: weight,
      volumeLiters: estimateItemVolumeLiters(item.category || 'Miscellaneous', weight),
      priority: 'Helpful',
      aiRecommended: true,
      notes: item.reason,
      order: activeTrip.items.length,
    };
    onUpdateList({
      ...activeTrip,
      items: [created, ...activeTrip.items],
      updatedAt: new Date().toISOString(),
    });
    setAddedFeedback(`Added "${item.name}" to ${activeTrip.title}.`);
    window.setTimeout(() => setAddedFeedback(''), 2500);
  };

  const handleChangeLuggagePreset = (presetType: string) => {
    if (!activeTrip) return;
    const preset = LUGGAGE_PRESETS.find((p) => p.type === presetType);
    if (!preset) return;
    onUpdateList({
      ...activeTrip,
      luggageType: preset.type,
      luggageCapacityLiters: preset.capacityLiters,
      baggageAllowanceKg: preset.defaultAllowanceKg,
      bagWeightKg: preset.emptyWeightKg,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAskAssistant = async (promptText: string) => {
    const query = promptText.trim();
    if (!query || !activeTrip || assistantBusy) return;

    const userTurn: AssistantTurn = {
      id: uid('msg'),
      role: 'user',
      content: query,
    };
    setAssistantTurns((prev) => [...prev, userTurn]);
    setAssistantInput('');
    setAssistantBusy(true);

    try {
      if (isOnline && aiConfigured) {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: query,
            tripContext: {
              title: activeTrip.title,
              destination: activeTrip.destination,
              startDate: activeTrip.startDate,
              endDate: activeTrip.endDate,
              tripType: activeTrip.tripType,
              weather: activeTrip.weather?.summary || null,
              items: activeTrip.items.map((i) => ({
                name: i.name,
                category: i.category,
                packed: i.packed,
              })),
            },
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setAssistantTurns((prev) => [
            ...prev,
            {
              id: uid('msg'),
              role: 'assistant',
              content: data.reply || 'Here are my tailored packing suggestions.',
              suggestedItems: data.suggestedItems || [],
              forgottenAlerts: data.forgottenAlerts || [],
            },
          ]);
          setAssistantBusy(false);
          return;
        }
      }

      const offline = generateOfflineAssistantAdvice(query, activeTrip);
      setAssistantTurns((prev) => [
        ...prev,
        {
          id: uid('msg'),
          role: 'assistant',
          content: offline.reply,
          suggestedItems: offline.suggestedItems,
          forgottenAlerts: offline.forgottenAlerts,
        },
      ]);
    } catch {
      const offline = generateOfflineAssistantAdvice(query, activeTrip);
      setAssistantTurns((prev) => [
        ...prev,
        {
          id: uid('msg'),
          role: 'assistant',
          content: offline.reply,
          suggestedItems: offline.suggestedItems,
          forgottenAlerts: offline.forgottenAlerts,
        },
      ]);
    } finally {
      setAssistantBusy(false);
    }
  };

  // Undo for the last removed item
  const [removed, setRemoved] = useState<{ tripId: string; item: PackingItem } | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = window.setTimeout(() => setRemoved(null), 6000);
    return () => window.clearTimeout(t);
  }, [removed]);
  const undoRemove = () => {
    if (!removed || !activeTrip || removed.tripId !== activeTrip.id) return;
    onUpdateList({ ...activeTrip, items: [...activeTrip.items, removed.item], updatedAt: new Date().toISOString() });
    setRemoved(null);
  };

  // Celebrate only when this trip crosses into 100% while you watch
  const [celebrating, setCelebrating] = useState(false);
  const endCelebration = useCallback(() => setCelebrating(false), []);
  const lastProgress = useRef({ id: activeTrip?.id, pct: packedPct });
  useEffect(() => {
    const prev = lastProgress.current;
    if (prev.id === activeTrip?.id && prev.pct < 100 && packedPct === 100) setCelebrating(true);
    lastProgress.current = { id: activeTrip?.id, pct: packedPct };
  }, [activeTrip?.id, packedPct]);

  const groups = useMemo(() => {
    const map = new Map<string, PackingItem[]>();
    filteredItems.forEach((i) => map.set(i.category, [...(map.get(i.category) || []), i]));
    return Array.from(map);
  }, [filteredItems]);

  /** Forecast-based suggestions from the real weather report, minus what is already listed. */
  const weatherGaps = useMemo(() => {
    if (!activeTrip?.weather) return [];
    const have = new Set(activeTrip.items.map((i) => i.name.trim().toLowerCase()));
    return activeTrip.weather.recommendations.filter((r) => !have.has(r.name.trim().toLowerCase())).slice(0, 4);
  }, [activeTrip]);

  const toPack = totalCount - packedCount;

  if (!activeTrip || !analysis) {
    return (
      <div className="bg-[#FCFAFD] min-h-[calc(100vh-4rem)] py-12">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center rounded-3xl bg-[#FCFAFD] border border-[#1B1926]/10 p-10 space-y-3">
          <h1 className="font-serif text-3xl font-medium text-[#1B1926]">Smart Packing</h1>
          <p className="text-sm text-[#1B1926]/70">
            Create your first trip in the Trip Planner to start organizing luggage and checklists.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="ps-work relative min-h-[calc(100vh-4rem)] py-6 sm:py-10">
      <div className="max-w-[1240px] mx-auto px-3 sm:px-6 lg:px-8 space-y-6">
        <PageHero
          tone="lavender"
          title="Pack the bag"
          tagline={
            totalCount === 0
              ? 'Add your first item and watch the case fill.'
              : toPack === 0
              ? `Everything for ${activeTrip.title} is in. Enjoy the trip.`
              : packedPct >= 75
              ? `Nearly there. ${toPack} ${toPack === 1 ? 'item' : 'items'} left for ${activeTrip.title}.`
              : `${toPack} items to go for ${activeTrip.title}.`
          }
          stats={[
            { label: `of ${totalCount} packed`, value: packedCount },
            { label: `of ${analysis.capacityLiters} litres`, value: analysis.totalVolumeLiters, decimals: 1 },
            { label: `of ${analysis.allowanceKg} kg`, value: analysis.totalWeightKg, decimals: 1 },
          ]}
          actions={
            <>
              <select aria-label="Select trip" value={activeTrip.id} onChange={(e) => onSelectTrip(e.target.value)} className="h-11 max-w-full bg-white text-sm font-semibold">
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>{l.title}</option>
                ))}
              </select>
              <select aria-label="Select luggage size" value={activeTrip.luggageType} onChange={(e) => handleChangeLuggagePreset(e.target.value)} className="h-11 max-w-full bg-white text-sm font-semibold">
                {LUGGAGE_PRESETS.map((preset) => (
                  <option key={preset.type} value={preset.type}>{preset.type}</option>
                ))}
              </select>
            </>
          }
        >
          <FillCaseVisual pct={packedPct} />
        </PageHero>

        {addedFeedback && (
          <div role="status" className="rounded-2xl bg-[#BDD8F4]/60 px-5 py-3 text-sm font-medium">{addedFeedback}</div>
        )}
        {(analysis.isVolumeOverloaded || analysis.isWeightOverloaded) && (
          <div role="alert" className="rounded-2xl bg-[#FFCDB5] px-5 py-3 text-sm font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            This list is over your {analysis.isVolumeOverloaded ? 'case volume' : 'weight allowance'}. Pick a bigger bag or trim a few items.
          </div>
        )}

        <PackStation trip={activeTrip} onUpdateList={onUpdateList} />

        {/* ==================== MAIN 12-COL LAYOUT ==================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 7 COLS: CHECKLIST & QUICK ADD */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-3xl bg-[#FCFAFD] border border-[#1B1926]/10 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl font-medium text-[#1B1926]">
                    Packing Checklist
                  </h2>
                  <p className="text-xs text-[#1B1926]/75 mt-0.5">
                    Tap any item to mark packed. Filter by category or add custom essentials.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenClassicTripSubTab(activeTrip.id, 'group')}
                  className="h-9 px-3.5 rounded-lg bg-[#FCFAFD] border border-[#1B1926]/15 text-xs font-medium text-[#1B1926] hover:border-[#1B1926] transition-colors shrink-0"
                >
                  Group Packing
                </button>
              </div>

              {/* Add Item Form */}
              <form
                onSubmit={handleAddItem}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
              >
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="Add an item (e.g., Merino cardigan, Power bank)..."
                  className="sm:col-span-6 h-10 px-3.5 rounded-lg bg-[#FCFAFD] border border-[#1B1926]/15 text-sm text-[#1B1926] placeholder:text-[#1B1926]/45"
                />
                <select
                  aria-label="New item category"
                  value={newItemCategory}
                  onChange={(e) => setNewItemCategory(e.target.value)}
                  className="sm:col-span-3 h-10 px-3 rounded-lg bg-[#FCFAFD] border border-[#1B1926]/15 text-xs font-medium text-[#1B1926]"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={20}
                  aria-label="Quantity"
                  value={newItemQty}
                  onChange={(e) => setNewItemQty(Math.max(1, Number(e.target.value) || 1))}
                  className="sm:col-span-1 h-10 px-2 rounded-lg bg-[#FCFAFD] border border-[#1B1926]/15 text-sm text-center text-[#1B1926] tabular-nums"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 h-10 rounded-full bg-[#1B1926] text-[#FCFAFD] text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-[#1B1926]/88 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>

              {/* Category Tabs */}
              <div className="flex flex-wrap gap-1.5 border-b border-[#1B1926]/10 pb-3">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`h-8 px-3 rounded-md text-xs font-medium transition-colors duration-150 ${
                        active
                          ? 'bg-[#1B1926] text-[#FCFAFD]'
                          : 'bg-[#FCFAFD] text-[#1B1926]/70 hover:text-[#1B1926]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {/* Items, grouped by category */}
              <div className="space-y-6">
                {groups.length === 0 && (
                  <p className="py-8 text-center text-sm text-[#1B1926]/75">No items in this category yet.</p>
                )}
                {groups.map(([category, items]) => {
                  const done = items.filter((i) => i.packed).length;
                  return (
                    <section key={category} aria-label={category}>
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="font-serif text-lg">{category}</h3>
                        <div className="flex-1 h-1.5 rounded-full bg-[#1B1926]/10 overflow-hidden">
                          <motion.div
                            className="h-full rounded-full"
                            style={{ background: 'linear-gradient(90deg, #9CC3EE, #5B48A0)' }}
                            initial={{ width: 0 }}
                            animate={{ width: `${(done / items.length) * 100}%` }}
                            transition={{ type: 'spring', stiffness: 90, damping: 18 }}
                          />
                        </div>
                        <span className="text-xs font-semibold tabular-nums">{done}/{items.length}</span>
                      </div>
                      <ul className="space-y-1.5">
                        <AnimatePresence initial={false}>
                          {items.map((item) => (
                            <motion.li
                              key={item.id}
                              layout="position"
                              initial={{ opacity: 0, x: -24 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 60 }}
                              className={`flex items-center gap-2 rounded-2xl pl-3 pr-1.5 transition-colors ${item.packed ? 'bg-[#D9D0F7]/35' : 'bg-white'}`}
                            >
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={item.packed}
                                onClick={() => handleToggleItem(item.id)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left py-2.5"
                              >
                                <TickBox checked={item.packed} />
                                <span className="min-w-0">
                                  <span className={`block text-sm font-semibold ${item.packed ? 'line-through text-[#1B1926]/50' : ''}`}>{item.name}</span>
                                  <span className="block text-xs text-[#1B1926]/65 tabular-nums">
                                    Qty {item.quantity}, {item.volumeLiters} L{item.essential ? ', essential' : ''}
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(item.id)}
                                aria-label={`Remove ${item.name}`}
                                className="w-10 h-10 rounded-full flex items-center justify-center text-[#1B1926]/45 hover:text-[#A8432A] hover:bg-[#FFCDB5]/50 transition-colors shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </motion.li>
                          ))}
                        </AnimatePresence>
                      </ul>
                    </section>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT 5 COLS: COMPARTMENT BREAKDOWN + MISSING ESSENTIALS + ASSISTANT */}
          <div className="lg:col-span-5 space-y-5">
            {/* Missing Essentials Alert */}
            {missingCoreEssentials.length > 0 && (
              <div className="rounded-3xl bg-[#FFCDB5]/35 border border-[#1B1926]/12 p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#1B1926]" />
                  <h3 className="text-sm font-semibold text-[#1B1926]">
                    Quick Essentials Check
                  </h3>
                </div>
                <p className="text-xs text-[#1B1926]/75">
                  A few high-priority travel items are not on this list yet:
                </p>
                <div className="space-y-2">
                  {missingCoreEssentials.map((ess) => (
                    <div
                      key={ess.label}
                      className="flex items-center justify-between gap-2 bg-[#FCFAFD]/80 rounded-lg px-3 py-2 border border-[#1B1926]/8"
                    >
                      <span className="text-xs font-medium text-[#1B1926]">{ess.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddSuggestedItem({
                            name: ess.label,
                            category: ess.label.includes('Passport')
                              ? 'Documents'
                              : ess.label.includes('medication')
                              ? 'Medicines & First Aid'
                              : 'Electronics',
                          })
                        }
                        className="h-7 px-2.5 rounded-md bg-[#1B1926] text-[#FCFAFD] text-[11px] font-medium hover:bg-[#1B1926]/85 transition-colors shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {weatherGaps.length > 0 && (
              <div className="rounded-3xl bg-[#BDD8F4]/55 p-5 space-y-3">
                <h3 className="font-serif text-xl">For the forecast in {activeTrip.weather!.shortLocation}</h3>
                {weatherGaps.map((rec) => (
                  <div key={rec.name} className="flex items-center justify-between gap-3 bg-white/80 rounded-2xl px-3.5 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{rec.name}</span>
                      <span className="block text-xs text-[#1B1926]/70">{rec.reason}</span>
                    </span>
                    <button type="button" onClick={() => handleAddSuggestedItem(rec)} className="h-8 px-3.5 rounded-full bg-[#1B1926] text-white text-xs font-semibold shrink-0">
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Suitcase Compartment Breakdown */}
            <div className="rounded-3xl bg-[#FCFAFD] border border-[#1B1926]/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#1B1926]/75">Space Optimizer</p>
                  <h3 className="font-serif text-xl font-medium text-[#1B1926]">
                    Compartment Allocation
                  </h3>
                </div>
                <Luggage className="w-4 h-4 text-[#1B1926]/75" />
              </div>

              <div className="space-y-3">
                {analysis.compartments.slice(0, 6).map((comp, idx) => {
                  const barTint =
                    idx % 3 === 0
                      ? 'bg-[#BDD8F4]'
                      : idx % 3 === 1
                      ? 'bg-[#D9D0F7]'
                      : 'bg-[#FFCDB5]';
                  return (
                    <div key={comp.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-medium text-[#1B1926]">{comp.category}</span>
                        <span className="text-[#1B1926]/65">
                          {comp.volumeLiters}L · {comp.weightKg} kg
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#1B1926]/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barTint}`}
                          style={{ width: `${Math.min(100, Math.max(6, comp.percentOfBag))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {analysis.spaceSavingAlternatives.length > 0 && (
                <div className="pt-3 border-t border-[#1B1926]/10 space-y-2">
                  <p className="text-xs font-medium text-[#1B1926]/75">Space-Saving Tips</p>
                  {analysis.spaceSavingAlternatives.slice(0, 2).map((tip) => (
                    <div
                      key={tip.title}
                      className="rounded-lg bg-[#FCFAFD] p-3 text-xs space-y-0.5"
                    >
                      <p className="font-semibold text-[#1B1926]">
                        {tip.title}{' '}
                        <span className="font-normal text-[#1B1926]/75">
                          ({tip.savingsEstimate})
                        </span>
                      </p>
                      <p className="text-[#1B1926]/70">{tip.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Packing Assistant */}
            <div className="rounded-3xl bg-[#BDD8F4]/25 border border-[#1B1926]/10 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1B1926]" />
                <h3 className="font-serif text-xl font-medium text-[#1B1926]">
                  Packing Advisor
                </h3>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAskAssistant(q)}
                    disabled={assistantBusy}
                    className="px-2.5 py-1.5 rounded-md bg-[#FCFAFD] border border-[#1B1926]/12 text-xs text-[#1B1926] hover:border-[#1B1926] transition-colors text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {assistantTurns.length > 0 && (
                <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
                  {assistantTurns.map((turn) => (
                    <div
                      key={turn.id}
                      className={`rounded-lg p-3 text-xs leading-relaxed space-y-2 ${
                        turn.role === 'user'
                          ? 'bg-[#1B1926] text-[#FCFAFD] ml-6'
                          : 'bg-[#FCFAFD] border border-[#1B1926]/10 text-[#1B1926]'
                      }`}
                    >
                      <p>{turn.content}</p>
                      {turn.suggestedItems && turn.suggestedItems.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {turn.suggestedItems.slice(0, 4).map((si) => (
                            <div
                              key={si.name}
                              className="flex items-center justify-between gap-2 bg-[#FCFAFD] rounded-md px-2.5 py-1.5"
                            >
                              <span className="font-medium text-[#1B1926] truncate">
                                {si.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddSuggestedItem(si)}
                                className="px-2 py-0.5 rounded bg-[#1B1926] text-[#FCFAFD] text-[11px] font-medium shrink-0"
                              >
                                + Add
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskAssistant(assistantInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={assistantInput}
                  onChange={(e) => setAssistantInput(e.target.value)}
                  placeholder="Ask about gear, baggage limits, or climate..."
                  className="flex-1 h-10 px-3 rounded-lg bg-[#FCFAFD] border border-[#1B1926]/15 text-xs text-[#1B1926] placeholder:text-[#1B1926]/45"
                />
                <button
                  type="submit"
                  disabled={assistantBusy || !assistantInput.trim()}
                  aria-label="Send question"
                  className="h-10 w-10 rounded-full bg-[#1B1926] text-[#FCFAFD] flex items-center justify-center hover:bg-[#1B1926]/88 transition-colors disabled:opacity-50 shrink-0"
                >
                  {assistantBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {removed && removed.tripId === activeTrip.id && (
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            className="fixed z-40 bottom-24 lg:bottom-6 inset-x-3 mx-auto max-w-sm rounded-full bg-[#1B1926] text-white pl-5 pr-1.5 py-1.5 flex items-center justify-between gap-3 shadow-2xl"
          >
            <span className="text-sm truncate">Removed {removed.item.name}</span>
            <button type="button" onClick={undoRemove} className="h-9 px-4 rounded-full bg-white text-[#1B1926] text-sm font-semibold inline-flex items-center gap-1.5 shrink-0">
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {celebrating && <PackCelebration title={activeTrip.title} onDone={endCelebration} />}
    </div>
  );
};

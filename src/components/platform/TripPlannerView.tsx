import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudFog,
  CloudRain,
  CloudSnow,
  CloudSun,
  CloudLightning,
  Sun,
  GripVertical,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  DocumentRecord,
  PackingList,
  PersonalEssential,
  TripType,
  UserAccount,
  WardrobeItem,
  WeatherPreference,
  WeatherReport,
} from '../../types';
import {
  calculateTripDays,
  createDefaultBeforeLeaveTasks,
  daysUntilDate,
  generateSmartPackingItems,
  generateSmartTimeline,
  MemoryLearningInsights,
} from '../../utils/packingEngine';
import { uid } from '../../utils/storage';
import type { PlatformRoute } from './HomePage';
import { OutfitFlatlay } from '../fashion/OutfitFlatlay';
import { TickBox } from '../fashion/PackCelebration';
import { DragGhost, usePointerDrag } from './usePointerDrag';

import kyotoCoverImg from '../../assets/images/editorial_destination_kyoto_1795242652961.jpg';
import amalfiCoverImg from '../../assets/images/editorial_destination_amalfi_1795242652302.jpg';
import horizonCoverImg from '../../assets/images/spatial_trip_horizon_1795246613797.jpg';

interface TripPlannerViewProps {
  user: UserAccount;
  lists: PackingList[];
  selectedTripId: string | null;
  wardrobe: WardrobeItem[];
  wardrobePhotos: Record<string, string>;
  documents: DocumentRecord[];
  personalEssentials: PersonalEssential[];
  memoryInsights: MemoryLearningInsights;
  defaultAllowanceKg: number;
  isOnline: boolean;
  onSelectTrip: (tripId: string) => void;
  onCreateList: (created: PackingList) => void;
  onUpdateList: (updated: PackingList) => void;
  onSaveWeather: (tripId: string, weather: WeatherReport) => void;
  onNavigate: (route: PlatformRoute) => void;
}

const TRIP_TYPES: TripType[] = ['Vacation', 'Business', 'Adventure', 'College', 'Family', 'Other'];
const WEATHER_PREFS: WeatherPreference[] = [
  'Auto (Live Weather)',
  'Warm & Sunny',
  'Mild & Layered',
  'Rainy / Monsoon',
  'Cold & Winter',
];
function weatherIcon(code: number) {
  if (code === 0 || code === 1) return Sun;
  if (code === 2) return CloudSun;
  if (code === 45 || code === 48) return CloudFog;
  if (code >= 95) return CloudLightning;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return CloudSnow;
  if (code >= 51) return CloudRain;
  return Cloud;
}

const prettyDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, opts);
};

const ACTIVITY_OPTIONS = [
  'City Sightseeing',
  'Fine Dining',
  'Beach / Swimming',
  'Hiking / Outdoors',
  'Business Meetings',
  'Photography',
];

export const TripPlannerView: React.FC<TripPlannerViewProps> = ({
  user,
  lists,
  selectedTripId,
  wardrobe,
  wardrobePhotos,
  documents,
  personalEssentials,
  memoryInsights,
  defaultAllowanceKg,
  isOnline,
  onSelectTrip,
  onCreateList,
  onUpdateList,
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

  const [showComposer, setShowComposer] = useState(false);
  const [destination, setDestination] = useState('');
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().slice(0, 10);
  });
  const [tripType, setTripType] = useState<TripType>('Vacation');
  const [weatherPreference, setWeatherPreference] =
    useState<WeatherPreference>('Auto (Live Weather)');
  const [selectedActivities, setSelectedActivities] = useState<string[]>([
    'City Sightseeing',
    'Fine Dining',
  ]);
  const [creating, setCreating] = useState(false);
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [weatherError, setWeatherError] = useState('');
  const [reorderNote, setReorderNote] = useState('');
  const taskDrag = usePointerDrag((id, zone) => {
    if (zone.startsWith('task:')) moveTimeline(id, zone.slice(5));
  });

  const coverPool = [kyotoCoverImg, amalfiCoverImg, horizonCoverImg];

  const toggleActivity = (act: string) => {
    setSelectedActivities((prev) =>
      prev.includes(act) ? prev.filter((a) => a !== act) : [...prev, act]
    );
  };

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination.trim()) return;
    setCreating(true);

    let liveWeather: WeatherReport | null = null;
    if (isOnline && weatherPreference === 'Auto (Live Weather)') {
      try {
        const params = new URLSearchParams({
          city: destination.trim(),
          startDate,
          endDate,
        });
        const res = await fetch(`/api/weather?${params.toString()}`);
        if (res.ok) {
          liveWeather = (await res.json()) as WeatherReport;
        }
      } catch {
        // Proceed with smart fallback weather preference
      }
    }

    const mode = tripType === 'Business' ? 'Work' : tripType === 'College' ? 'College' : 'Travel';
    const items = generateSmartPackingItems({
      mode,
      tripType,
      destination: destination.trim(),
      startDate,
      endDate,
      travellers: 1,
      purpose: tripType,
      travelMethod: 'Flight',
      accommodation: 'Hotel',
      weatherPreference,
      laundryAvailable: false,
      activities: selectedActivities,
      preference: 'Balanced',
      weather: liveWeather,
      personalEssentials,
      includePersonalEssentials: true,
      memoryInsights,
    });

    const created: PackingList = {
      id: uid('trip'),
      title: title.trim() || `${destination.trim()} ${tripType}`,
      mode,
      tripType,
      destination: destination.trim(),
      coverImage: coverPool[lists.length % coverPool.length],
      startDate,
      endDate,
      travellers: 1,
      purpose: tripType,
      travelMethod: 'Flight',
      accommodation: 'Hotel',
      weatherPreference,
      laundryAvailable: false,
      activities: selectedActivities,
      preference: 'Balanced',
      customCategories: [],
      items,
      deletedItems: [],
      weather: liveWeather,
      luggageType: 'Carry-On Spinner (40L)',
      luggageCapacityLiters: 40,
      baggageAllowanceKg: defaultAllowanceKg,
      bagWeightKg: 2.5,
      dayOutfits: [],
      beforeLeaveTasks: createDefaultBeforeLeaveTasks(),
      timelineTasks: generateSmartTimeline(startDate, destination.trim(), tripType, 'Flight'),
      shoppingBudget: 5000,
      shoppingItems: [],
      isShared: false,
      shareCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
      allowMemberEdits: true,
      groupMembers: [
        {
          id: 'm-owner',
          name: user.name,
          role: 'Owner',
          initials: user.initials,
          color: '#E6ECFB',
        },
      ],
      groupActivity: [],
      groupSuggestions: [],
      postTripMemory: null,
      completed: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    onCreateList(created);
    onSelectTrip(created.id);
    setDestination('');
    setTitle('');
    setShowComposer(false);
    setCreating(false);
  };

  const coverFor = (trip: PackingList, idx: number) =>
    trip.coverImage && !trip.coverImage.startsWith('http') ? trip.coverImage : coverPool[idx % coverPool.length];

  const handleRefreshWeather = async () => {
    if (!activeTrip) return;
    const city = activeTrip.destination || activeTrip.title;
    if (!city || !isOnline) return;
    setWeatherBusy(true);
    setWeatherError('');
    try {
      const params = new URLSearchParams({
        city,
        startDate: activeTrip.startDate,
        endDate: activeTrip.endDate,
      });
      const res = await fetch(`/api/weather?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setWeatherError(data.error || 'Could not load forecast for this city.');
      } else {
        onSaveWeather(activeTrip.id, data as WeatherReport);
      }
    } catch {
      setWeatherError('Unable to reach weather service right now.');
    } finally {
      setWeatherBusy(false);
    }
  };

  const handleToggleTimeline = (taskId: string) => {
    if (!activeTrip) return;
    onUpdateList({
      ...activeTrip,
      timelineTasks: activeTrip.timelineTasks.map((t) =>
        t.id === taskId ? { ...t, completed: !t.completed } : t
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  const moveTimeline = (fromId: string, toId: string) => {
    if (!activeTrip || fromId === toId) return;
    const list = [...activeTrip.timelineTasks];
    const from = list.findIndex((t) => t.id === fromId);
    const to = list.findIndex((t) => t.id === toId);
    if (from < 0 || to < 0) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    onUpdateList({ ...activeTrip, timelineTasks: list, updatedAt: new Date().toISOString() });
    setReorderNote(`Moved ${moved.title} to position ${to + 1} of ${list.length}.`);
  };
  const nudgeTimeline = (id: string, dir: -1 | 1) => {
    if (!activeTrip) return;
    const i = activeTrip.timelineTasks.findIndex((t) => t.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= activeTrip.timelineTasks.length) return;
    moveTimeline(id, activeTrip.timelineTasks[j].id);
  };

  const handleToggleBeforeLeave = (taskId: string) => {
    if (!activeTrip) return;
    onUpdateList({
      ...activeTrip,
      beforeLeaveTasks: activeTrip.beforeLeaveTasks.map((t) =>
        t.id === taskId ? { ...t, completed: !t.completed } : t
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  const activeIdx = Math.max(0, lists.findIndex((l) => l.id === activeTrip?.id));
  const days = activeTrip ? calculateTripDays(activeTrip.startDate, activeTrip.endDate) : 0;
  const until = activeTrip ? daysUntilDate(activeTrip.startDate) : 0;
  const packedItems = activeTrip ? activeTrip.items.filter((i) => i.packed).length : 0;
  const pct = activeTrip && activeTrip.items.length ? Math.round((packedItems / activeTrip.items.length) * 100) : 0;
  const essentialsLeft = activeTrip ? activeTrip.items.filter((i) => i.essential && !i.packed) : [];
  const resolve = (ids: string[]) =>
    ids.map((id) => wardrobe.find((w) => w.id === id)).filter((w): w is WardrobeItem => Boolean(w));

  return (
    <div className="ps-work relative min-h-[calc(100vh-4rem)] py-6 sm:py-10">
      <div className="max-w-[1240px] mx-auto px-3 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-1">
          <div className="space-y-3">
            <h1 className="text-5xl sm:text-7xl leading-none">Your journeys</h1>
            <p className="text-base text-[#E6ECFB]/70">Where to next? Pick a place, read the sky, pack for it.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowComposer((v) => !v)}
            aria-expanded={showComposer}
            className="h-12 px-6 rounded-full bg-[#2547E0] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 self-start sm:self-auto whitespace-nowrap transition-transform hover:-translate-y-0.5"
          >
            {showComposer ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showComposer ? 'Close Composer' : 'New Trip'}</span>
          </button>
        </div>

        {/* ==================== COLLAPSIBLE TRIP COMPOSER ==================== */}
        {showComposer && (
          <form
            onSubmit={handleCreateTrip}
            className="rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/15 p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-medium text-[#E6ECFB]">
                Plan a New Journey
              </h2>
              <p className="text-xs text-[#E6ECFB]/65">
                PackSmart will fetch live destination weather and build your checklist, timeline, and departure tasks automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
                <span>Destination City *</span>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g., Kyoto, Lisbon, Goa"
                  className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
                />
              </label>

              <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
                <span>Trip Name (Optional)</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Autumn in Kyoto"
                  className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
                />
              </label>

              <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
                <span>Departure Date</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
                />
              </label>

              <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
                <span>Return Date</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
                <span>Trip Purpose</span>
                <select
                  value={tripType}
                  onChange={(e) => setTripType(e.target.value as TripType)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
                >
                  {TRIP_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs font-medium text-[#E6ECFB]/75">
                <span>Climate &amp; Weather</span>
                <select
                  value={weatherPreference}
                  onChange={(e) => setWeatherPreference(e.target.value as WeatherPreference)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm text-[#E6ECFB]"
                >
                  {WEATHER_PREFS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#E6ECFB]/75">Planned Activities</p>
              <div className="flex flex-wrap gap-2">
                {ACTIVITY_OPTIONS.map((act) => {
                  const selected = selectedActivities.includes(act);
                  return (
                    <button
                      key={act}
                      type="button"
                      onClick={() => toggleActivity(act)}
                      className={`h-9 px-3.5 rounded-lg text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-[#2547E0] text-[#FFFFFF] border-[#E6ECFB]'
                          : 'bg-[#0B1536] text-[#E6ECFB] border-[#E6ECFB]/15 hover:border-[#E6ECFB]'
                      }`}
                    >
                      {act}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-[#E6ECFB]/10">
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                className="h-10 px-4 rounded-lg bg-[#0B1536] border border-[#E6ECFB]/15 text-sm font-medium text-[#E6ECFB]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating || !destination.trim()}
                className="h-10 px-6 rounded-full bg-[#2547E0] text-[#FFFFFF] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#2547E0]/88 disabled:opacity-50"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Create Trip &amp; Smart Checklist</span>
              </button>
            </div>
          </form>
        )}

        {/* ==================== POSTCARD STRIP ==================== */}
        <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x py-2 px-1">
          {lists.map((trip, idx) => {
            const isSelected = activeTrip?.id === trip.id;
            const left = daysUntilDate(trip.startDate);
            return (
              <button
                key={trip.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectTrip(trip.id)}
                className={`group snap-start shrink-0 flex items-center gap-3 rounded-[1.5rem] p-2 pr-5 text-left transition-all ${
                  isSelected ? 'bg-[#2547E0] text-white -translate-y-0.5 shadow-xl' : 'bg-[#0B1536] hover:-translate-y-0.5'
                }`}
              >
                <span className="w-16 h-16 rounded-2xl overflow-hidden shrink-0">
                  <img src={coverFor(trip, idx)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                </span>
                <span>
                  <span className="block font-serif text-lg leading-tight max-w-[200px] truncate">{trip.title}</span>
                  <span className="block text-xs opacity-70 tabular-nums">
                    {trip.completed ? 'Completed' : left > 0 ? `In ${left} days` : left === 0 ? 'Today' : prettyDate(trip.startDate)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* ==================== EDITORIAL TRIP SPREAD ==================== */}
        {activeTrip && (
          <div className="space-y-6">
            <motion.article key={activeTrip.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="rounded-[2.5rem] overflow-hidden bg-[#0B1536]">
              <div className="relative h-[380px] sm:h-[500px] overflow-hidden">
                <motion.img
                  src={coverFor(activeTrip, activeIdx)}
                  alt={`Cover for ${activeTrip.title}`}
                  className="absolute inset-0 w-full h-full object-cover"
                  initial={{ scale: 1.14 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
                />
                <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#070E26]/90 via-[#070E26]/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 text-white space-y-2">
                  <h2 className="text-5xl sm:text-8xl leading-[0.95] break-words">
                    {(activeTrip.destination || activeTrip.title).split(',')[0]}
                  </h2>
                  <p className="text-base sm:text-lg opacity-90">
                    {activeTrip.title}
                    {activeTrip.destination.includes(',') ? ` in ${activeTrip.destination.split(',').slice(1).join(',').trim()}` : ''}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#E6ECFB]/10">
                {[
                  ['Leaves', prettyDate(activeTrip.startDate, { weekday: 'short', day: 'numeric', month: 'short' })],
                  ['Returns', prettyDate(activeTrip.endDate, { weekday: 'short', day: 'numeric', month: 'short' })],
                  ['Duration', `${days} ${days === 1 ? 'day' : 'days'}`],
                  ['Countdown', activeTrip.completed ? 'Completed' : until > 0 ? `${until} days to go` : until === 0 ? 'Today' : 'Under way or past'],
                ].map(([k, v]) => (
                  <div key={k} className="bg-[#0B1536] px-6 py-4">
                    <dt className="text-xs text-[#E6ECFB]/60">{k}</dt>
                    <dd className="font-serif text-xl sm:text-2xl">{v}</dd>
                  </div>
                ))}
              </dl>
            </motion.article>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:items-start">
              {/* Weather */}
              <section aria-label="Weather" className="lg:col-span-8 min-w-0 rounded-[2rem] bg-[#132466]/60 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-2xl">The sky there</h3>
                    {activeTrip.weather && (
                      <p className="text-sm tabular-nums">
                        {activeTrip.weather.summary.avgLow}° to {activeTrip.weather.summary.avgHigh}°C, {activeTrip.weather.summary.primaryCondition.toLowerCase()}, rain up to {activeTrip.weather.summary.maxRainChance}%
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={handleRefreshWeather} disabled={weatherBusy || !isOnline} className="h-10 px-4 rounded-full bg-[#2547E0] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
                    {weatherBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudSun className="w-4 h-4" />}
                    {activeTrip.weather ? 'Refresh Weather' : 'Load Weather'}
                  </button>
                </div>
                {weatherError && <p role="alert" className="text-sm font-medium bg-[#243C9A] rounded-2xl px-4 py-2">{weatherError}</p>}
                {activeTrip.weather ? (
                  <>
                    <ul className="flex gap-2 overflow-x-auto no-scrollbar">
                      {activeTrip.weather.days.map((d) => {
                        const Icon = weatherIcon(d.weatherCode);
                        return (
                          <li key={d.date} title={d.condition} className="shrink-0 w-[72px] rounded-full bg-[#0B1536]/85 py-4 flex flex-col items-center gap-2">
                            <span className="text-xs font-semibold">{prettyDate(d.date, { weekday: 'short' })}</span>
                            <Icon className="w-6 h-6" aria-label={d.condition} />
                            <span className="font-serif text-xl tabular-nums">{Math.round(d.tempMax)}°</span>
                            <span className="text-xs opacity-60 tabular-nums">{Math.round(d.tempMin)}°</span>
                          </li>
                        );
                      })}
                    </ul>
                    <p className="text-xs opacity-70">{activeTrip.weather.note}</p>
                  </>
                ) : (
                  <p className="text-sm">No forecast saved yet. Load it to see each day and get packing suggestions.</p>
                )}
              </section>

              {/* Packing progress + essentials */}
              <section aria-label="Packing progress" className="lg:col-span-4 rounded-[2rem] bg-[#2547E0] text-white p-6 space-y-4">
                <div className="flex items-baseline justify-between">
                  <h3 className="font-serif text-2xl">Packing</h3>
                  <span className="font-serif text-4xl tabular-nums">{pct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
                  <motion.div className="h-full rounded-full" style={{ background: 'linear-gradient(90deg,#BDD8F4,#B7A6EE,#FFB797)' }} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1 }} />
                </div>
                <p className="text-sm opacity-80">{packedItems} of {activeTrip.items.length} items in the case.</p>
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold">{essentialsLeft.length ? 'Essentials still out' : 'Every essential is packed.'}</p>
                  {essentialsLeft.slice(0, 4).map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => onUpdateList({ ...activeTrip, items: activeTrip.items.map((x) => (x.id === i.id ? { ...x, packed: true } : x)), updatedAt: new Date().toISOString() })}
                      aria-label={`Mark ${i.name} packed`}
                      className="w-full flex items-center gap-2.5 text-left text-sm rounded-2xl bg-white/10 px-3 py-2 hover:bg-white/20"
                    >
                      <TickBox checked={false} />
                      <span>{i.name}</span>
                    </button>
                  ))}
                </div>
                <p className="text-xs opacity-70">{documents.length} documents kept in your vault.</p>
                <button type="button" onClick={() => onNavigate('smart-packing')} className="w-full h-11 rounded-full bg-[#0B1536] text-[#E6ECFB] text-sm font-semibold inline-flex items-center justify-center gap-1.5">
                  Smart Packing
                  <ArrowRight className="w-4 h-4" />
                </button>
              </section>
            </div>

            {/* Planned outfits */}
            <section aria-label="Planned outfits" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <h3 className="font-serif text-3xl">Planned outfits</h3>
                <button type="button" onClick={() => onNavigate('ai-outfit-studio')} className="h-10 px-4 rounded-full bg-[#1A2C78] text-sm font-semibold inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  Plan Outfits
                </button>
              </div>
              {activeTrip.dayOutfits.length === 0 ? (
                <p className="rounded-[2rem] bg-[#0B1536]/80 p-8 text-center text-sm">No outfits planned yet. Build one in the studio and choose a day for it.</p>
              ) : (
                <div className="flex gap-4 overflow-x-auto no-scrollbar snap-x">
                  {activeTrip.dayOutfits.map((d) => (
                    <figure key={d.dayIndex} className="shrink-0 snap-start w-[240px] sm:w-[280px] space-y-2">
                      <div className="ps-dusk rounded-t-[8rem] rounded-b-[2rem] px-6 pt-12 pb-6">
                        <OutfitFlatlay items={resolve(d.itemIds)} photos={wardrobePhotos} />
                      </div>
                      <figcaption className="px-2">
                        <span className="block font-serif text-lg">{d.outfitName}</span>
                        <span className="block text-sm opacity-70">{d.label}, {prettyDate(d.date)}{d.activity ? `. ${d.activity}` : ''}</span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Preparation Timeline */}
              <div className="lg:col-span-6 rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/10 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#E6ECFB]/75">Countdown Schedule</p>
                    <h3 className="font-serif text-2xl font-medium text-[#E6ECFB]">
                      Preparation Timeline
                    </h3>
                  </div>
                  <span className="text-xs font-medium text-[#E6ECFB]/65 tabular-nums">
                    {activeTrip.timelineTasks.filter((t) => t.completed).length}/
                    {activeTrip.timelineTasks.length}
                  </span>
                </div>

                <p className="text-xs text-[#E6ECFB]/70">
                  Drag a step by its handle, or use the arrows, to reorder your plan.
                </p>
                <div className="divide-y divide-[#E6ECFB]/8">
                  {activeTrip.timelineTasks.map((task, idx) => {
                    const dragging = taskDrag.drag?.id === task.id;
                    const target =
                      taskDrag.drag?.overZone === `task:${task.id}` && taskDrag.drag.id !== task.id;
                    return (
                      <div
                        key={task.id}
                        data-dropzone={`task:${task.id}`}
                        onPointerDown={taskDrag.begin(task.id, task.title)}
                        className={`flex items-start gap-1 -mx-2 px-2 rounded-lg transition-colors select-none ${
                          dragging ? 'opacity-40' : ''
                        } ${target ? 'bg-[#132466]/40 shadow-[inset_0_2px_0_#8FA8FF]' : ''}`}
                      >
                        <span
                          data-grip
                          aria-hidden="true"
                          className="pt-3.5 text-[#E6ECFB]/45 cursor-grab"
                          style={{ touchAction: 'none' }}
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (taskDrag.wasDragged()) return;
                            handleToggleTimeline(task.id);
                          }}
                          className="flex-1 min-w-0 py-3 flex items-start justify-between gap-3 text-left hover:bg-[#0B1536]/60 rounded-lg transition-colors"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                task.completed
                                  ? 'bg-[#2547E0] border-[#E6ECFB] text-[#FFFFFF]'
                                  : 'border-[#E6ECFB]/30 bg-[#0B1536]'
                              }`}
                            >
                              {task.completed && <Check className="w-3 h-3" />}
                            </span>
                            <div className="min-w-0">
                              <p
                                className={`text-sm ${
                                  task.completed
                                    ? 'line-through text-[#E6ECFB]/45'
                                    : 'text-[#E6ECFB] font-medium'
                                }`}
                              >
                                {task.title}
                              </p>
                              {task.notes && (
                                <p className="text-xs text-[#E6ECFB]/75 mt-0.5">{task.notes}</p>
                              )}
                            </div>
                          </div>
                          <span className="text-xs text-[#E6ECFB]/75 tabular-nums shrink-0">
                            {task.dueDate}
                          </span>
                        </button>
                        <span data-nodrag className="flex flex-col pt-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => nudgeTimeline(task.id, -1)}
                            disabled={idx === 0}
                            aria-label={`Move ${task.title} up`}
                            className="p-1 rounded text-[#E6ECFB]/60 hover:text-[#E6ECFB] disabled:opacity-25"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => nudgeTimeline(task.id, 1)}
                            disabled={idx === activeTrip.timelineTasks.length - 1}
                            aria-label={`Move ${task.title} down`}
                            className="p-1 rounded text-[#E6ECFB]/60 hover:text-[#E6ECFB] disabled:opacity-25"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="sr-only" aria-live="polite">
                  {reorderNote}
                </p>
                <DragGhost drag={taskDrag.drag} />
              </div>

              {/* Before You Leave Mode */}
              <div className="lg:col-span-6 rounded-3xl bg-[#0B1536] border border-[#E6ECFB]/10 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#E6ECFB]/75">Departure Safety</p>
                    <h3 className="font-serif text-2xl font-medium text-[#E6ECFB]">
                      Before You Leave
                    </h3>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-[#E6ECFB]/65" />
                </div>

                <div className="divide-y divide-[#E6ECFB]/8">
                  {activeTrip.beforeLeaveTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => handleToggleBeforeLeave(task.id)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#0B1536]/60 px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            task.completed
                              ? 'bg-[#2547E0] border-[#E6ECFB] text-[#FFFFFF]'
                              : 'border-[#E6ECFB]/30 bg-[#0B1536]'
                          }`}
                        >
                          {task.completed && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={`text-sm ${
                            task.completed
                              ? 'line-through text-[#E6ECFB]/45'
                              : 'text-[#E6ECFB] font-medium'
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#0B1536] text-[#E6ECFB]/65 shrink-0">
                        {task.category}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

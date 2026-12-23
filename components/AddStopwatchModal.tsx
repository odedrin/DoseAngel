import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutAnimation,
  Modal,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { effectiveElapsed, typeIdsInInteractionWindow, useStopwatch } from '@/store/StopwatchContext';
import { InteractionWarningModal } from '@/components/InteractionWarningModal';
import { RedoseWarningModal } from '@/components/RedoseWarningModal';
import { StartTimePrompt } from '@/components/StartTimePrompt';
import { SubstanceQuickInfo } from '@/components/SubstanceQuickInfo';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Callout, SpotlightMask, useTourTargetRect } from '@/components/TourOverlay';
import { useInteractionGuard } from '@/hooks/use-interaction-guard';
import { useTour } from '@/store/TourContext';
import { useTourTarget } from '@/store/tourTargets';
import {
  getInteraction,
  INTERACTION_COLOR,
  INTERACTION_SEVERITY,
  type Interaction,
  type InteractionStatus,
} from '@/constants/interactions';
import type { ActiveStopwatch, StopwatchType } from '@/types/models';
import { formatDuration, totalDuration } from '@/engine/curveEngine';

// How long to wait after the tour asks this sheet to open before actually
// presenting its Modal — gives TourOverlay's own Modal (for the previous
// step) time to finish closing first, since iOS only supports one presented
// native Modal at a time.
const TOUR_OPEN_DELAY_MS = 380;

// Let the expand animation settle before measuring whether the opened row
// still fits in the list.
const EXPAND_SETTLE_MS = 320;

// Time for the sheet's slide-out before navigating to a substance's page.
const CLOSE_SHEET_MS = 300;

interface Props {
  visible: boolean;
  onClose: () => void;
  isDark: boolean;
  /** Current wall-clock time in ms, ticked by the Live screen. */
  now: number;
}

function TypeRow({
  item,
  isDark,
  onStart,
  warningStatus,
  isFavorite,
  onToggleFavorite,
  runningCount,
  expanded,
  onToggleExpanded,
  onExpandedLayout,
  activeStopwatches,
  allTypes,
  now,
  onOpenPage,
  tourTargetId,
}: {
  item: StopwatchType;
  isDark: boolean;
  onStart: (type: StopwatchType) => void;
  warningStatus?: InteractionStatus;
  isFavorite: boolean;
  onToggleFavorite: (typeId: string) => void;
  /** Doses of this type taken and not finished yet. Hidden when 0. */
  runningCount: number;
  expanded: boolean;
  onToggleExpanded: (typeId: string) => void;
  /** Called with the row's view once it has expanded, to scroll it into view. */
  onExpandedLayout: (row: React.ComponentRef<typeof View>) => void;
  activeStopwatches: ActiveStopwatch[];
  allTypes: StopwatchType[];
  now: number;
  onOpenPage: (typeId: string) => void;
  /**
   * When set, this row's star registers itself as a tour target under this
   * id (see `live.favoriteStar` in TOUR_STEPS) — used for exactly one row
   * (the first one rendered) so the tour has a single stable element to
   * spotlight. Every other row registers under a throwaway id nobody looks
   * up, so this hook can always be called unconditionally.
   */
  tourTargetId?: string;
}) {
  const textColor    = isDark ? '#ECEDEE' : '#11181C';
  const subColor     = isDark ? '#9BA1A6' : '#687076';
  const rowBg        = isDark ? '#1E2022' : '#F5F5F7';
  const border       = isDark ? '#2A2D2F' : '#E5E5EA';
  const warningColor = warningStatus ? INTERACTION_COLOR[warningStatus] : undefined;
  const starRef = useTourTarget(tourTargetId ?? `_unused:${item.id}`);

  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (!expanded) return;
    const t = setTimeout(() => {
      if (rowRef.current) onExpandedLayout(rowRef.current);
    }, EXPAND_SETTLE_MS);
    return () => clearTimeout(t);
  }, [expanded, onExpandedLayout]);

  return (
    <View
      ref={rowRef}
      collapsable={false}
      style={[styles.rowWrap, { backgroundColor: rowBg, borderColor: border }]}
    >
    {/* The detail is a sibling of this touchable, not a child, so taps
        inside it don't collapse the row (same as the Live screen's rows). */}
    <TouchableOpacity
      style={styles.row}
      onPress={() => onToggleExpanded(item.id)}
      activeOpacity={0.6}
      accessibilityState={{ expanded }}
    >
      <View style={[styles.dot, { backgroundColor: item.color }]} />
      <View style={styles.rowInfo}>
        <View style={styles.nameLine}>
          <Text style={[styles.rowName, { color: textColor }]}>{item.name}</Text>
          {runningCount > 0 && (
            <View
              style={[styles.countPill, { borderColor: item.color, backgroundColor: item.color + '22' }]}
              accessible
              accessibilityLabel={`${runningCount} running`}
            >
              <IconSymbol name="waveform.path.ecg" size={12} color={textColor} />
              <Text style={[styles.countText, { color: textColor }]}>{runningCount}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.rowMeta, { color: subColor }]}>
          {formatDuration(totalDuration(item))}
          {'  ·  '}
          <Text style={[styles.detailsHint, { color: textColor }]}>{expanded ? 'Details ▴' : 'Details ▾'}</Text>
        </Text>
      </View>
      <TouchableOpacity
        ref={starRef}
        onPress={() => onToggleFavorite(item.id)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.starBtn}
      >
        <Text style={[styles.star, { color: isFavorite ? '#FFD700' : subColor }]}>
          {isFavorite ? '★' : '☆'}
        </Text>
      </TouchableOpacity>
      {warningColor && (
        <View style={[styles.warningBadge, { backgroundColor: warningColor + '22', borderColor: warningColor }]}>
          <Text style={[styles.warningText, { color: warningColor }]}>
            {warningStatus === 'Low Risk & Synergy' ? '↑' :
             warningStatus === 'Low Risk & Decrease' ? '↓' :
             warningStatus === 'Low Risk & No Synergy' ? '▲' : '⚠'}
          </Text>
        </View>
      )}
      <TouchableOpacity
        style={[styles.startBtn, { backgroundColor: item.color }]}
        onPress={() => onStart(item)}
      >
        <Text style={styles.startText}>▶ Start</Text>
      </TouchableOpacity>
    </TouchableOpacity>

    {expanded && (
      <SubstanceQuickInfo
        type={item}
        activeStopwatches={activeStopwatches}
        allTypes={allTypes}
        now={now}
        isDark={isDark}
        onOpenPage={() => onOpenPage(item.id)}
      />
    )}
    </View>
  );
}

export function AddStopwatchModal({ visible, onClose, isDark, now }: Props) {
  const { state, toggleFavorite } = useStopwatch();
  const {
    handleStart, handleStartAt, pendingType, warningPairs,
    redosePendingType, redoseRemainingMs, redoseInfo, isScheduling,
    onConfirm, onCancel,
  } = useInteractionGuard();

  // Type awaiting the "start now or another time?" choice (full mode only).
  const [timePromptType, setTimePromptType] = useState<StopwatchType | null>(null);

  // One row open at a time, so the list stays scannable.
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const toggleExpanded = useCallback((id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedId(prev => (prev === id ? null : id));
  }, []);

  // Let this sheet finish closing before the page slides in over Live.
  const router = useRouter();
  const openPage = useCallback((id: string) => {
    onClose();
    setTimeout(() => router.push({ pathname: '/substance/[id]', params: { id } }), CLOSE_SHEET_MS);
  }, [onClose, router]);

  // Opening a row near the bottom would put its detail below the fold, so
  // scroll just far enough to show it. Never past the row's own top.
  const listRef = useRef<SectionList<StopwatchType, { title: string; data: StopwatchType[] }>>(null);
  const listWrapRef = useRef<React.ComponentRef<typeof View>>(null);
  const scrollYRef = useRef(0);
  const revealRow = useCallback((row: React.ComponentRef<typeof View>) => {
    listWrapRef.current?.measureInWindow((_lx, listY, _lw, listH) => {
      row.measureInWindow((_rx, rowY, _rw, rowH) => {
        const overflow = rowY + rowH - (listY + listH);
        if (overflow <= 0) return;
        const delta = Math.min(overflow + 8, rowY - listY);
        listRef.current?.getScrollResponder()?.scrollTo({ y: scrollYRef.current + delta, animated: true });
      });
    });
  }, []);

  // Doses taken and still in effect. Scheduled ones are not running yet, and
  // finished ones can stay listed for 48h, so neither counts.
  const runningCounts = new Map<string, number>();
  for (const sw of state.activeStopwatches) {
    if (sw.scheduled) continue;
    const type = state.types.find(t => t.id === sw.typeId);
    if (!type || effectiveElapsed(sw, now) >= totalDuration(type)) continue;
    runningCounts.set(type.id, (runningCounts.get(type.id) ?? 0) + 1);
  }

  // Onboarding tour: the "Mark a favorite" step spotlights the real star on
  // the first row of this sheet, so it needs to be able to open the sheet
  // itself. See store/TourContext.tsx (embeddedTarget) and TourOverlay.tsx.
  const tour = useTour();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const tourStep = tour.active ? tour.steps[tour.stepIndex] : null;
  const tourWantsOpen = tourStep?.id === 'live-favorite';
  const [tourReady, setTourReady] = useState(false);

  useEffect(() => {
    if (tourWantsOpen) {
      const t = setTimeout(() => setTourReady(true), TOUR_OPEN_DELAY_MS);
      return () => clearTimeout(t);
    }
    setTourReady(false);
  }, [tourWantsOpen]);

  const effectiveVisible = visible || tourReady;
  const favoriteStarRect = useTourTargetRect('live.favoriteStar', tourReady, screenW, screenH);

  // Precompute worst interaction for each type vs currently active stopwatches
  const warningMap = useMemo(() => {
    const activeTypeIds = typeIdsInInteractionWindow(state.activeStopwatches, state.types, Date.now());
    const activeTypes = state.types.filter(t => activeTypeIds.includes(t.id));
    const map = new Map<string, InteractionStatus>();
    for (const type of state.types) {
      let worst: Interaction | undefined;
      for (const active of activeTypes) {
        const inter = getInteraction(type, active);
        if (!inter) continue;
        if (!worst || INTERACTION_SEVERITY[inter.status] < INTERACTION_SEVERITY[worst.status]) {
          worst = inter;
        }
      }
      if (worst) map.set(type.id, worst.status);
    }
    return map;
  // effectiveVisible: recompute on open, since windows expire with time.
  }, [state.activeStopwatches, state.types, effectiveVisible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clear pending warning whenever the sheet is closed externally
  useEffect(() => {
    if (!effectiveVisible) {
      onCancel();
      setTimePromptType(null);
      setExpandedId(null);
    }
  }, [effectiveVisible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Start a type: close the sheet only if no interaction warning was triggered.
  // If a warning was triggered, the sheet stays open and the warning modal appears on top.
  // Outside Simple mode, first ask whether to start now or at another time.
  const handleTypeStart = useCallback((type: StopwatchType) => {
    if (!state.simpleMode) {
      setTimePromptType(type);
      return;
    }
    const warned = handleStart(type.id);
    if (!warned) onClose();
  }, [handleStart, onClose, state.simpleMode]);

  const handlePromptStartNow = useCallback(() => {
    if (!timePromptType) return;
    const id = timePromptType.id;
    setTimePromptType(null);
    const warned = handleStart(id);
    if (!warned) onClose();
  }, [timePromptType, handleStart, onClose]);

  const handlePromptStartAt = useCallback((startTime: number) => {
    if (!timePromptType) return;
    const id = timePromptType.id;
    setTimePromptType(null);
    const warned = handleStartAt(id, startTime);
    if (!warned) onClose();
  }, [timePromptType, handleStartAt, onClose]);

  // Confirm from warning modal: only close the sheet once the warning chain
  // is fully resolved and the timer has actually started. If onConfirm
  // returns false, a chained warning (e.g. interaction after redose) is now
  // pending — closing the sheet here would unmount it before it's shown.
  const handleConfirm = useCallback(() => {
    const started = onConfirm();
    if (started) onClose();
  }, [onConfirm, onClose]);

  const bgColor     = isDark ? '#111' : '#fff';
  const textColor   = isDark ? '#ECEDEE' : '#11181C';
  const subColor    = isDark ? '#9BA1A6' : '#687076';
  const handleColor = isDark ? '#444' : '#DDD';

  const favIds = new Set(state.favoriteTypeIds ?? []);

  const favorites        = state.types.filter(t =>  favIds.has(t.id));
  const nonFavNonSubst   = state.types.filter(t => !favIds.has(t.id) && !t.isSubstance);
  const nonFavSubstances = state.types.filter(t => !favIds.has(t.id) &&  t.isSubstance);

  const sections = [
    ...(favorites.length > 0
      ? [{ title: 'Favorites', data: favorites }]
      : []),
    ...(nonFavNonSubst.length > 0
      ? [{ title: favorites.length > 0 ? 'All Types' : '', data: nonFavNonSubst }]
      : []),
    ...(nonFavSubstances.length > 0
      ? [{ title: 'Substances', data: nonFavSubstances }]
      : []),
  ];

  // Whichever row renders first is the one the "Mark a favorite" tour step
  // spotlights — deliberately dynamic rather than a fixed id, since which
  // type ends up first depends on existing favorites.
  const firstItemId = sections[0]?.data[0]?.id;

  return (
    <Modal
      visible={effectiveVisible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

      <View style={[styles.sheet, { backgroundColor: bgColor }]}>
        <View style={[styles.handle, { backgroundColor: handleColor }]} />
        <Text style={[styles.title, { color: textColor }]}>Start a Stopwatch</Text>

        <View ref={listWrapRef} collapsable={false} style={styles.listWrap}>
        <SectionList
          ref={listRef}
          onScroll={e => { scrollYRef.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          sections={sections}
          keyExtractor={item => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) =>
            section.title ? (
              <Text style={[styles.sectionHeader, { color: subColor }]}>
                {section.title}
              </Text>
            ) : null
          }
          renderItem={({ item }) => (
            <TypeRow
              item={item}
              isDark={isDark}
              onStart={handleTypeStart}
              warningStatus={state.showInteractionBadges ? warningMap.get(item.id) : undefined}
              isFavorite={favIds.has(item.id)}
              onToggleFavorite={toggleFavorite}
              runningCount={runningCounts.get(item.id) ?? 0}
              expanded={expandedId === item.id}
              onToggleExpanded={toggleExpanded}
              onExpandedLayout={revealRow}
              activeStopwatches={state.activeStopwatches}
              allTypes={state.types}
              now={now}
              onOpenPage={openPage}
              tourTargetId={item.id === firstItemId ? 'live.favoriteStar' : undefined}
            />
          )}
        />
        </View>
      </View>

      {/* Interaction and redose warnings — rendered as absoluteFill overlays inside
          this Modal to avoid iOS's limitation of only one presented native Modal
          at a time. At most one of the two is ever pending simultaneously. */}
      <StartTimePrompt
        modal={false}
        type={timePromptType}
        isDark={isDark}
        onStartNow={handlePromptStartNow}
        onStartAt={handlePromptStartAt}
        onCancel={() => setTimePromptType(null)}
      />
      <InteractionWarningModal
        modal={false}
        visible={pendingType !== null}
        isDark={isDark}
        newSubstanceName={pendingType?.name ?? ''}
        pairs={warningPairs}
        confirmLabel={isScheduling ? 'Schedule anyway' : 'Start anyway'}
        onConfirm={handleConfirm}
        onCancel={onCancel}
      />
      <RedoseWarningModal
        modal={false}
        visible={redosePendingType !== null}
        isDark={isDark}
        typeName={redosePendingType?.name ?? ''}
        remainingMs={redoseRemainingMs}
        info={redoseInfo}
        onConfirm={handleConfirm}
        onCancel={onCancel}
      />

      {/* Onboarding tour: "Mark a favorite" step, embedded here (rather than
          drawn by TourOverlay) because the star it explains only exists once
          this sheet is open. Rendered as an absoluteFill overlay inside this
          same Modal for the same one-native-Modal-at-a-time reason as above. */}
      {tourReady && tourStep && favoriteStarRect && (
        <>
          <SpotlightMask
            rect={favoriteStarRect}
            screenW={screenW}
            screenH={screenH}
            isDark={isDark}
            blockTouches
          />
          <Callout
            step={tourStep}
            stepIndex={tour.stepIndex}
            total={tour.steps.length}
            rect={favoriteStarRect}
            screenW={screenW}
            screenH={screenH}
            isDark={isDark}
            onNext={tour.next}
            onPrev={tour.prev}
            onSkip={tour.skip}
          />
        </>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 12,
    paddingHorizontal: 16,
    maxHeight: '70%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  listContent: {
    paddingBottom: 36,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: 8,
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  listWrap: {
    flexShrink: 1,
  },
  rowWrap: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 6,
    rowGap: 2,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
  },
  detailsHint: {
    fontWeight: '600',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  rowInfo: {
    flex: 1,
  },
  rowName: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 12,
    marginTop: 1,
  },
  starBtn: {
    padding: 2,
  },
  star: {
    fontSize: 18,
  },
  warningBadge: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningText: {
    fontSize: 12,
    fontWeight: '700',
  },
  startBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  startText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
});

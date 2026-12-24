/**
 * TourDemos: the short animations in the onboarding tour.
 *
 * They play the app's real components on sample data (see
 * StopwatchDemoProvider), so nothing is stored, the user's own doses are never
 * touched, and the tour can't drift from how the screens look.
 *
 * Each one plays once and rests on its final state. With Reduce Motion on, it
 * shows the final state straight away.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { TypeRow } from '@/components/AddStopwatchModal';
import { DoseRow } from '@/components/DoseRow';
import { DoseTimePicker } from '@/components/DoseTimePicker';
import { Graph } from '@/components/Graph';
import { SwipeRow } from '@/components/SwipeRow';
import { getInteraction } from '@/constants/interactions';
import { SUBSTANCE_TYPES } from '@/constants/substanceDB';
import { StopwatchDemoProvider } from '@/store/StopwatchContext';
import type { TourDemo } from '@/store/TourContext';
import type { ActiveStopwatch, StopwatchType } from '@/types/models';

const MIN = 60_000;
const HOUR = 60 * MIN;

const sample = (id: string): StopwatchType =>
  SUBSTANCE_TYPES.find(t => t.id === id) ?? SUBSTANCE_TYPES[0];

// Two doses, so the combined line has something to add up. A low-risk pair:
// the tour should not make a risky mix look routine.
const FIRST  = sample('substance-lsd');
const SECOND = sample('substance-caffeine');
// Placed next to FIRST on the details and time slides. This pair does carry a
// warning, and it stays on screen while the dose is dragged.
const ADDED  = sample('substance-cannabis-smoked');

/** The sample running doses, as they stand at `now`. */
export function tourDemoDoses(now: number): ActiveStopwatch[] {
  return [
    { id: '__tour_demo_1__', typeId: FIRST.id,  startTime: now - 5 * HOUR },
    { id: '__tour_demo_2__', typeId: SECOND.id, startTime: now - 4 * HOUR },
  ];
}

// ---------------------------------------------------------------------------
// Timing helpers
// ---------------------------------------------------------------------------

/** null until the phone has answered. */
function useReduceMotion(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(on => { if (alive) setReduced(on); })
      .catch(() => { if (alive) setReduced(false); });
    return () => { alive = false; };
  }, []);
  return reduced;
}

/** How many of `marks` (ms, a constant array) have gone by since mount. */
function useBeats(marks: number[]): number {
  const reduced = useReduceMotion();
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (reduced !== false) return;
    const timers = marks.map((ms, i) => setTimeout(() => setBeat(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [marks, reduced]);
  return reduced ? marks.length : beat;
}

const FRAME_MS = 40; // ~25 fps: these redraw an SVG graph from JS

/** Eased 0 to 1 over `durationMs` once `run` is true. */
function useSweep(run: boolean, durationMs: number): number {
  const reduced = useReduceMotion();
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!run || reduced !== false) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - startedAt) / durationMs);
      setProgress(t * t * (3 - 2 * t));
      if (t === 1) clearInterval(timer);
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [run, reduced, durationMs]);
  return reduced ? 1 : progress;
}

// ---------------------------------------------------------------------------
// "See where you are": the Live screen's graph, with time running forward
// ---------------------------------------------------------------------------

const GRAPH_MARKS = [900]; // after the spotlight has faded in
const DEMO_WINDOW = 14 * HOUR;

/**
 * Its own component so that only the graph redraws on each frame, not the
 * whole Live screen.
 */
export function TourGraphDemo({ height, isDark }: { height: number; isDark: boolean }) {
  const [now] = useState(Date.now);
  const started = useBeats(GRAPH_MARKS) >= 1;
  const progress = useSweep(started, 3000);
  const entries = useMemo(() => [
    { type: FIRST,  startTime: now - 5 * HOUR },
    { type: SECOND, startTime: now - 4 * HOUR },
  ], [now]);
  return (
    <Graph
      currentTime={now - (1 - progress) * 4 * HOUR}
      height={height}
      colorScheme={isDark ? 'dark' : 'light'}
      overrideEntries={entries}
      initialWindowMs={DEMO_WINDOW}
    />
  );
}

// ---------------------------------------------------------------------------
// "Your doses": hide and show with the eye, then swipe both ways
// ---------------------------------------------------------------------------

//                  tap  hide  lift  tap   show  lift  edit  shut  remove shut
const DOSES_MARKS = [700, 1000, 1400, 2100, 2400, 2800, 3300, 4400, 4900, 6000];

function DosesDemo({ width, isDark }: { width: number; isDark: boolean }) {
  const [now] = useState(Date.now);
  const beat = useBeats(DOSES_MARKS);
  const tapping = beat === 1 || beat === 2 || beat === 4 || beat === 5;
  const hidden  = beat >= 2 && beat < 5;
  const swipe   = beat === 7 ? 'edit' : beat === 9 ? 'remove' : null;

  const doses = useMemo(() => tourDemoDoses(now), [now]);
  const entries = useMemo(
    () => doses
      .filter((_, i) => !(hidden && i === 0))
      .map(d => ({ type: sample(d.typeId), startTime: d.startTime })),
    [doses, hidden],
  );

  return (
    <View>
      <Graph
        currentTime={now}
        width={width}
        height={180}
        colorScheme={isDark ? 'dark' : 'light'}
        overrideEntries={entries}
        initialWindowMs={DEMO_WINDOW}
      />
      {doses.map((dose, i) => (
        <View key={dose.id} style={[styles.doseRow, { borderTopColor: isDark ? '#2A2D2F' : '#E5E5EA' }]}>
          <SwipeRow
            backgroundColor={isDark ? '#1E2022' : '#fff'}
            onEdit={noop}
            onRemove={noop}
            active={false}
            onActivate={noop}
            onClose={noop}
            disabled
            demoSide={i === 0 ? swipe : null}
          >
            <DoseRow
              stopwatch={dose}
              type={sample(dose.typeId)}
              now={now}
              isDark={isDark}
              hiddenFromGraph={hidden && i === 0}
              tapEye={tapping && i === 0}
            />
          </SwipeRow>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// "Check before you take it": an opened row of the + sheet (still for now)
// ---------------------------------------------------------------------------

function DetailsDemo({ isDark, running, now }: { isDark: boolean; running: ActiveStopwatch[]; now: number }) {
  return (
    <View style={styles.padded}>
      <Text style={[styles.sheetTitle, { color: isDark ? '#ECEDEE' : '#11181C' }]}>Start a Stopwatch</Text>
      <TypeRow
        item={ADDED}
        isDark={isDark}
        onStart={noop}
        warningStatus={getInteraction(ADDED, FIRST)?.status}
        isFavorite={false}
        onToggleFavorite={noop}
        runningCount={0}
        expanded
        onToggleExpanded={noop}
        onExpandedLayout={noop}
        activeStopwatches={running}
        allTypes={SUBSTANCE_TYPES}
        now={now}
        onOpenPage={noop}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// "Choose the right time": open the Graph tab, then drag the dose later
// ---------------------------------------------------------------------------

//                 tap   graph touch drag  lift
const TIME_MARKS = [1300, 1600, 2300, 2700, 5000];
const DRAG_MS = 2000;
const DRAG_BY = 2.5 * HOUR;
const SNAP = 5 * MIN; // same steps as a real drag

function TimeDemo({ isDark, now }: { isDark: boolean; now: number }) {
  const beat = useBeats(TIME_MARKS);
  const progress = useSweep(beat >= 4, DRAG_MS);
  const startMs = now + Math.round((progress * DRAG_BY) / SNAP) * SNAP;
  return (
    <View style={[styles.padded, styles.timeDemo]}>
      <View style={styles.header}>
        <View style={[styles.dot, { backgroundColor: ADDED.color }]} />
        <Text style={[styles.title, { color: isDark ? '#ECEDEE' : '#11181C' }]}>{ADDED.name}</Text>
      </View>
      <DoseTimePicker
        type={ADDED}
        startMs={startMs}
        onChange={noop}
        now={now}
        isDark={isDark}
        demo={{
          mode: beat >= 2 ? 'graph' : 'start',
          tapGraphTab: beat === 1 || beat === 2,
          touchCurve: beat === 3 || beat === 4,
        }}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------

function noop() {}

/** The demo for one tour step, laid out at `width`. Never interactive. */
export function TourDemoView({ demo, width, isDark }: { demo: TourDemo; width: number; isDark: boolean }) {
  const [now] = useState(Date.now);
  const running = useMemo<ActiveStopwatch[]>(
    () => [{ id: '__tour_demo_1__', typeId: FIRST.id, startTime: now - 2 * HOUR }],
    [now],
  );
  return (
    <StopwatchDemoProvider types={SUBSTANCE_TYPES} activeStopwatches={running}>
      {demo === 'doses' && <DosesDemo width={width} isDark={isDark} />}
      {demo === 'details' && <DetailsDemo isDark={isDark} running={running} now={now} />}
      {demo === 'time' && <TimeDemo isDark={isDark} now={now} />}
    </StopwatchDemoProvider>
  );
}

const styles = StyleSheet.create({
  doseRow: { borderTopWidth: StyleSheet.hairlineWidth },
  padded: { padding: 14 },
  sheetTitle: { fontSize: 17, fontWeight: '600', textAlign: 'center', marginBottom: 12 },
  // Holds the card still when the Graph tab replaces the clock wheels.
  timeDemo: { minHeight: 480 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
});

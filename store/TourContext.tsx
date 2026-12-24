/**
 * TourContext — drives the first-time-user spotlight walkthrough.
 *
 * Steps are static config, each naming a tab and either a `targetId`, matching
 * an id registered via `useTourTarget` (see tourTargets.ts) on the relevant
 * screen, or a `demo` to play (see components/TourDemos.tsx). TourOverlay (rendered once at the app root) reads this context,
 * navigates to the right tab, measures the target, and draws the spotlight.
 *
 * Persistence mirrors the existing DisclosureModal pattern in app/_layout.tsx:
 * a single AsyncStorage key, absent until the tour is finished or skipped.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export type TourTab = 'explore' | 'substances' | 'interactions' | 'settings';

/** Animations drawn by components/TourDemos.tsx. */
export type TourDemo = 'doses' | 'details' | 'time';

export type TourStep = {
  id: string;
  tab: TourTab;
  title: string;
  body: string;
} & (
  /** Spotlights a registered element on the tab's screen. */
  | { targetId: string; demo?: undefined }
  /** Plays a demo on a card above the text, for UI that isn't on screen yet. */
  | { demo: TourDemo; targetId?: undefined }
);

// Basics first (1 to 3), so someone who skips after them can use the app.
export const TOUR_STEPS: TourStep[] = [
  {
    id: 'live-fab',
    tab: 'explore',
    targetId: 'live.fab',
    title: 'Track a dose',
    body: "Tap + and pick what you're taking. Start it now, or choose another time.",
  },
  {
    // The Live screen swaps in sample doses while this step is showing.
    id: 'live-graph',
    tab: 'explore',
    targetId: 'live.graph',
    title: 'See where you are',
    body: 'Each dose is a curve, and the red line is now. With several doses, a combined line adds them up. These are estimates, so your experience may differ.',
  },
  {
    id: 'live-doses',
    tab: 'explore',
    demo: 'doses',
    title: 'Your doses',
    body: 'Tap a dose for details. Tap the eye to hide it from the graph. Swipe right to edit its time, or left to remove it.',
  },
  {
    id: 'add-details',
    tab: 'explore',
    demo: 'details',
    title: 'Check before you take it',
    body: "In the + list, tap a substance to see its timing and how it mixes with alcohol and anything you're tracking. You can add cannabis, or turn alcohol off, in Settings.",
  },
  {
    id: 'add-time',
    tab: 'explore',
    demo: 'time',
    title: 'Choose the right time',
    body: "Pick when it starts, peaks or wears off. Or open Graph and drag the dose to see how it overlaps with what's running or scheduled. A smooth curve doesn't mean a safe mix.",
  },
  {
    id: 'combos-intro',
    tab: 'interactions',
    targetId: 'combos.example',
    title: 'Check a combo',
    body: "Pick any two substances to see the known risks. DoseAngel also warns you when you add a dose that interacts with one you're tracking.",
  },
  {
    id: 'substances-intro',
    tab: 'substances',
    targetId: 'substances.search',
    title: 'Look up a substance',
    body: 'See how long it lasts and what to avoid. You can also adjust its timing or add your own. Replay this tour anytime from Settings.',
  },
];

const TOUR_KEY = 'tour:completed';

type TourContextValue = {
  active: boolean;
  stepIndex: number;
  steps: TourStep[];
  start: (options?: { simpleMode?: boolean }) => void;
  next: () => void;
  prev: () => void;
  skip: () => void;
};

const TourContext = createContext<TourContextValue | null>(null);

export function TourProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [steps, setSteps] = useState(TOUR_STEPS);

  // Completed or skipped, always end on the Live screen rather than wherever
  // the tour happened to stop.
  const finish = useCallback(() => {
    setActive(false);
    AsyncStorage.setItem(TOUR_KEY, 'true');
    router.navigate('/explore');
  }, [router]);

  const start = useCallback(({ simpleMode = false }: { simpleMode?: boolean } = {}) => {
    // Simple mode starts doses straight away, with no time picker to explain.
    setSteps(simpleMode ? TOUR_STEPS.filter(s => s.demo !== 'time') : TOUR_STEPS);
    setStepIndex(0);
    setActive(true);
  }, []);

  const next = useCallback(() => {
    setStepIndex(i => {
      if (i + 1 >= steps.length) {
        finish();
        return i;
      }
      return i + 1;
    });
  }, [finish, steps.length]);

  const prev = useCallback(() => {
    setStepIndex(i => Math.max(0, i - 1));
  }, []);

  const skip = useCallback(() => {
    finish();
  }, [finish]);

  const value = useMemo<TourContextValue>(
    () => ({ active, stepIndex, steps, start, next, prev, skip }),
    [active, stepIndex, steps, start, next, prev, skip],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used within a TourProvider');
  return ctx;
}

export async function hasTourCompleted(): Promise<boolean> {
  return (await AsyncStorage.getItem(TOUR_KEY)) !== null;
}

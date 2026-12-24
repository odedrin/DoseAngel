/**
 * TourOverlay — renders the spotlight walkthrough driven by TourContext.
 *
 * Mounted once at the app root (app/_layout.tsx), sibling to the tab
 * navigator. For each step it navigates to the right tab, measures the
 * registered target (see store/tourTargets.ts) with `measureInWindow`, and
 * draws a dimmed full-screen mask with a cutout around the target plus a
 * callout bubble with an arrow pointing at it. Steps with a `demo` show an
 * animated card (components/TourDemos.tsx) above the bubble instead.
 *
 * Deliberately built with plain Views + the RN Animated API — no
 * react-native-reanimated (see project conventions) and no gesture
 * handling: this is a look-don't-touch walkthrough, not an interactive one.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import type { LayoutChangeEvent, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { TourDemoView } from '@/components/TourDemos';
import { TourDemo, TourStep, TourTab, useTour } from '@/store/TourContext';
import { getTourTargetRef } from '@/store/tourTargets';

export type Rect = { x: number; y: number; width: number; height: number };

const TAB_PATH: Record<TourTab, string> = {
  explore: '/explore',
  substances: '/substances',
  interactions: '/interactions',
  settings: '/settings',
};

// Matches the tour targets registered on each tab icon in app/(tabs)/_layout.tsx.
const TAB_TARGET_ID: Record<TourTab, string> = {
  explore: 'tab.explore',
  substances: 'tab.substances',
  interactions: 'tab.interactions',
  settings: 'tab.settings',
};

const HOLE_PADDING = 10;
const MEASURE_RETRY_MS = 80;
const MEASURE_MAX_TRIES = 25; // ~2s before giving up and falling back to a centered bubble
const MEASURE_SETTLE_MS = 220; // re-confirm once after a target's first successful measurement
const GAP = 16;
const ARROW_SIZE = 14;

// All spotlight/ring drawing happens inside TourOverlay's own <Modal
// statusBarTranslucent>, whose internal coordinate origin sits at the very
// physical top of the screen (statusBarTranslucent makes it draw under the
// status bar). measureInWindow(), however, is called on the *real* target
// view living in the app's normal, non-modal window — and on Android, that
// window's origin can sit *below* the status bar (its exact behavior
// depends on the host shell; e.g. Expo Go doesn't apply this project's
// edgeToEdgeEnabled config the way a standalone build would). The two
// coordinate spaces end up offset by the status bar's height, which is why
// every highlight renders too high on Android. iOS doesn't have this
// mismatch, so this only applies on Android.
const ANDROID_STATUS_BAR_OFFSET = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0;

function toModalRect(x: number, y: number, width: number, height: number): Rect {
  return { x, y: y + ANDROID_STATUS_BAR_OFFSET, width, height };
}

function measureTarget(
  targetId: string,
  onRect: (r: Rect | null) => void,
  triesRef: React.MutableRefObject<number>,
  screenW: number,
  screenH: number,
) {
  const ref = getTourTargetRef(targetId);
  const view = ref?.current as React.ComponentRef<typeof RNView> | null | undefined;

  if (!view) {
    if (triesRef.current < MEASURE_MAX_TRIES) {
      triesRef.current += 1;
      setTimeout(() => measureTarget(targetId, onRect, triesRef, screenW, screenH), MEASURE_RETRY_MS);
    } else {
      onRect({ x: screenW / 2 - 1, y: screenH / 2 - 1, width: 2, height: 2 });
    }
    return;
  }

  view.measureInWindow((x: number, y: number, width: number, height: number) => {
    if (width === 0 && height === 0) {
      if (triesRef.current < MEASURE_MAX_TRIES) {
        triesRef.current += 1;
        setTimeout(() => measureTarget(targetId, onRect, triesRef, screenW, screenH), MEASURE_RETRY_MS);
      } else {
        onRect({ x: screenW / 2 - 1, y: screenH / 2 - 1, width: 2, height: 2 });
      }
      return;
    }
    onRect(toModalRect(x, y, width, height));

    // A target that just mounted (e.g. a card with wrapped multi-line text,
    // or right after a scroll) can report a size here before its layout has
    // fully settled. Re-confirm once, shortly after, and use that instead
    // if it differs — otherwise the spotlight can silently lock onto a
    // too-small rect, cutting off content and misplacing the callout.
    setTimeout(() => {
      view.measureInWindow((x2: number, y2: number, width2: number, height2: number) => {
        if (width2 > 0 || height2 > 0) onRect(toModalRect(x2, y2, width2, height2));
      });
    }, MEASURE_SETTLE_MS);
  });
}

/** Position of a registered target while `active`, for the tab icon ring. */
function useTourTargetRect(
  targetId: string | null,
  active: boolean,
  screenW: number,
  screenH: number,
): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);
  const triesRef = useRef(0);

  useEffect(() => {
    if (!active || !targetId) {
      setRect(null);
      return;
    }
    triesRef.current = 0;
    setRect(null);
    measureTarget(targetId, setRect, triesRef, screenW, screenH);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, targetId]);

  return rect;
}

export function TourOverlay() {
  const { active, stepIndex, steps, next, prev, skip } = useTour();
  const router = useRouter();
  const pathname = usePathname();
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const { width: screenW, height: screenH } = useWindowDimensions();

  const step = steps[stepIndex];
  const [rect, setRect] = useState<Rect | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const triesRef = useRef(0);

  // Secondary highlight around whichever tab icon this step lives on, so
  // it's always clear which screen the tour is currently talking about.
  const tabRect = useTourTargetRect(step ? TAB_TARGET_ID[step.tab] : null, active, screenW, screenH);

  // Step 1: get onto the right tab.
  useEffect(() => {
    if (!active || !step) return;
    const target = TAB_PATH[step.tab];
    if (pathname !== target) {
      router.navigate(target as never);
    }
  }, [active, step, pathname, router]);

  // Step 2: once we're on the right tab, measure the target (with retries).
  useEffect(() => {
    if (!active || !step?.targetId) {
      setRect(null);
      return;
    }
    const target = TAB_PATH[step.tab];
    if (pathname !== target) return; // waiting on navigation from the effect above

    triesRef.current = 0;
    setRect(null);
    fade.setValue(0);
    measureTarget(step.targetId, setRect, triesRef, screenW, screenH);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, stepIndex, pathname]);

  useEffect(() => {
    if (rect) {
      Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    }
  }, [rect, fade]);

  if (!active || !step) return null;

  const nav = { stepIndex, total: steps.length, isDark, onNext: next, onPrev: prev, onSkip: skip };

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={skip}>
      <Animated.View style={[styles.root, { opacity: step.demo ? 1 : rect ? fade : 0 }]}>
        {step.demo && <View style={[StyleSheet.absoluteFill, { backgroundColor: dimColor(isDark) }]} />}
        {step.demo && <DemoStage key={step.id} step={step} demo={step.demo} screenW={screenW} {...nav} />}
        {!step.demo && rect && <SpotlightMask rect={rect} screenW={screenW} screenH={screenH} isDark={isDark} />}
        {tabRect && <TabBadge rect={tabRect} tab={step.tab} isDark={isDark} />}
        {!step.demo && rect && (
          <Callout
            key={step.id}
            step={step}
            rect={rect}
            screenW={screenW}
            screenH={screenH}
            {...nav}
          />
        )}
      </Animated.View>
    </Modal>
  );
}

function dimColor(isDark: boolean): string {
  return isDark ? 'rgba(0,0,0,0.8)' : 'rgba(0,0,0,0.68)';
}

/** Dims everything except the spotlighted element. */
function SpotlightMask({
  rect,
  screenW,
  screenH,
  isDark,
}: {
  rect: Rect;
  screenW: number;
  screenH: number;
  isDark: boolean;
}) {
  const hole = {
    x: Math.max(0, rect.x - HOLE_PADDING),
    y: Math.max(0, rect.y - HOLE_PADDING),
    width: rect.width + HOLE_PADDING * 2,
    height: rect.height + HOLE_PADDING * 2,
  };
  const dim = dimColor(isDark);
  const accent = '#4ECDC4';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.dim, { top: 0, left: 0, right: 0, height: Math.max(0, hole.y), backgroundColor: dim }]} />
      <View
        style={[
          styles.dim,
          { top: hole.y + hole.height, left: 0, right: 0, bottom: 0, backgroundColor: dim },
        ]}
      />
      <View
        style={[
          styles.dim,
          { top: hole.y, left: 0, width: Math.max(0, hole.x), height: hole.height, backgroundColor: dim },
        ]}
      />
      <View
        style={[
          styles.dim,
          {
            top: hole.y,
            left: hole.x + hole.width,
            right: 0,
            height: hole.height,
            backgroundColor: dim,
          },
        ]}
      />
      <View
        style={[
          styles.ring,
          {
            top: hole.y,
            left: hole.x,
            width: hole.width,
            height: hole.height,
            borderRadius: Math.min(20, hole.height / 2),
            borderColor: accent,
          },
        ]}
      />
    </View>
  );
}

// Same icons and labels as the tab bar in app/(tabs)/_layout.tsx.
const TAB_FACE: Record<TourTab, { icon: React.ComponentProps<typeof IconSymbol>['name']; label: string }> = {
  explore: { icon: 'waveform.path.ecg', label: 'Live' },
  substances: { icon: 'book.fill', label: 'Substances' },
  interactions: { icon: 'exclamationmark.triangle.fill', label: 'Combos' },
  settings: { icon: 'gearshape.fill', label: 'Settings' },
};

const TAB_BADGE_W = 78;

/**
 * Shows which screen the current step lives on. The real tab bar sits under
 * the dimming, so this draws the tab again on top, at full brightness and
 * covering the original.
 */
function TabBadge({ rect, tab, isDark }: { rect: Rect; tab: TourTab; isDark: boolean }) {
  const { icon, label } = TAB_FACE[tab];
  const tint = isDark ? '#4ECDC4' : Colors.light.tint;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.tabBadge,
        {
          top: rect.y - 10, // clears the screen edge on phones without a home bar
          left: rect.x + rect.width / 2 - TAB_BADGE_W / 2,
          backgroundColor: isDark ? '#1E2022' : '#fff',
        },
      ]}
    >
      <IconSymbol size={26} name={icon} color={tint} />
      <Text style={[styles.tabBadgeText, { color: tint }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
        {label}
      </Text>
    </View>
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// Reserves room below the hole for the tab bar (its exact height isn't
// known here — this is a deliberately generous fixed buffer on top of the
// safe-area bottom inset).
const BOTTOM_CHROME_RESERVE = 66;
const EDGE_MARGIN = 12;

interface NavProps {
  stepIndex: number;
  total: number;
  isDark: boolean;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
}

/** The text and buttons inside every bubble. */
function BubbleContent({ step, stepIndex, total, isDark, onNext, onPrev, onSkip }: NavProps & { step: TourStep }) {
  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor = isDark ? '#9BA1A6' : '#687076';
  return (
    <>
      <View style={styles.bubbleHeader}>
        <Text style={[styles.stepCounter, { color: subColor }]}>
          {stepIndex + 1} of {total}
        </Text>
        <TouchableOpacity onPress={onSkip} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={[styles.skipText, { color: subColor }]}>Skip</Text>
        </TouchableOpacity>
      </View>
      <Text style={[styles.title, { color: textColor }]}>{step.title}</Text>
      <Text style={[styles.body, { color: subColor }]}>{step.body}</Text>
      <View style={styles.buttonRow}>
        {stepIndex > 0 ? (
          <TouchableOpacity onPress={onPrev} style={styles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={[styles.backText, { color: subColor }]}>Back</Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}
        <TouchableOpacity onPress={onNext} style={[styles.nextBtn, { backgroundColor: '#4ECDC4' }]}>
          <Text style={styles.nextText}>{stepIndex + 1 === total ? 'Done' : 'Next'}</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

// The demo never shrinks below this, so it stays readable.
const MIN_DEMO_SCALE = 0.5;

/**
 * A demo card with the bubble under it, centred between the status bar and
 * the tab bar. The card is laid out at full size and then scaled down as far
 * as needed, so the bubble and its buttons fit on any phone.
 */
function DemoStage({ step, demo, screenW, ...nav }: NavProps & { step: TourStep; demo: TourDemo; screenW: number }) {
  const insets = useSafeAreaInsets();
  const { isDark } = nav;
  const [stageH, setStageH] = useState(0);
  const [bubbleH, setBubbleH] = useState(0);
  const [cardH, setCardH] = useState(0);

  const width = Math.min(380, screenW - EDGE_MARGIN * 2);
  const top = insets.top + EDGE_MARGIN;
  const bottom = insets.bottom + BOTTOM_CHROME_RESERVE;
  const ready = stageH > 0 && bubbleH > 0 && cardH > 0;
  const room = stageH - top - bottom - GAP - bubbleH;
  const scale = ready ? Math.max(MIN_DEMO_SCALE, Math.min(1, room / cardH)) : 1;
  const surface = isDark ? '#1E2022' : '#fff';

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.stage, { paddingTop: top, paddingBottom: bottom, opacity: ready ? 1 : 0 }]}
      onLayout={e => setStageH(e.nativeEvent.layout.height)}
    >
      {/* Decoration for screen readers and touches alike: the bubble says it all */}
      <View
        style={{ width, height: cardH * scale }}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View
          style={[
            styles.demoCard,
            { width, backgroundColor: surface, borderColor: isDark ? '#3A3D40' : '#E5E5EA', transform: [{ scale }] },
          ]}
          onLayout={e => setCardH(e.nativeEvent.layout.height)}
        >
          {/* 2: the card's border */}
          <TourDemoView demo={demo} width={width - 2} isDark={isDark} />
        </View>
      </View>
      <View
        style={[styles.bubble, styles.stageBubble, { width: Math.min(BUBBLE_MAX_W, width), backgroundColor: surface }]}
        onLayout={e => setBubbleH(e.nativeEvent.layout.height)}
      >
        <BubbleContent step={step} {...nav} />
      </View>
    </View>
  );
}

const BUBBLE_MAX_W = 320;

function Callout({
  step,
  rect,
  screenW,
  screenH,
  ...nav
}: NavProps & {
  step: TourStep;
  rect: Rect;
  screenW: number;
  screenH: number;
}) {
  const insets = useSafeAreaInsets();
  const bg = nav.isDark ? '#1E2022' : '#fff';

  // Height isn't known until the bubble itself has laid out (the text can
  // wrap to any number of lines), so the first render is measured
  // off-screen and invisible, then repositioned once we know it.
  const [bubbleHeight, setBubbleHeight] = useState<number | null>(null);
  const onBubbleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setBubbleHeight(prev => (prev === h ? prev : h));
  };

  const BUBBLE_W = Math.min(BUBBLE_MAX_W, screenW - 32);
  const hole = {
    x: Math.max(0, rect.x - HOLE_PADDING),
    y: Math.max(0, rect.y - HOLE_PADDING),
    width: rect.width + HOLE_PADDING * 2,
    height: rect.height + HOLE_PADDING * 2,
  };
  const holeCenterX = hole.x + hole.width / 2;
  const holeBottom = hole.y + hole.height;
  const minTop = insets.top + EDGE_MARGIN;
  const maxBottomEdge = screenH - insets.bottom - BOTTOM_CHROME_RESERVE;
  const spaceBelow = maxBottomEdge - holeBottom;
  const spaceAbove = hole.y - minTop;
  const placeBelow = spaceBelow >= 180 || spaceBelow >= spaceAbove;

  const bubbleLeft = clamp(holeCenterX - BUBBLE_W / 2, EDGE_MARGIN, Math.max(EDGE_MARGIN, screenW - EDGE_MARGIN - BUBBLE_W));

  const measured = bubbleHeight !== null;
  const h = bubbleHeight ?? 0;
  const idealTop = placeBelow ? holeBottom + GAP : hole.y - GAP - h;

  // Clamp toward the safe-area edges when there's room, but never let the
  // bubble's position cross into the hole's own vertical span. The old clamp
  // bounded finalTop against the screen edges only, with no idea where the
  // hole actually was — for a tall target with a long body (like this step),
  // that could walk the bubble straight down over the exact content it's
  // meant to explain. Better to slightly crowd a screen edge than hide the
  // thing being pointed at.
  const besideHole = !measured
    ? idealTop
    : placeBelow
      ? Math.max(holeBottom + GAP, Math.min(idealTop, maxBottomEdge - h))
      : Math.min(hole.y - GAP - h, Math.max(idealTop, minTop));

  // Except when that would push the buttons off the screen: then covering a
  // bit of the target is the lesser evil.
  const finalTop = clamp(besideHole, minTop, Math.max(minTop, screenH - insets.bottom - EDGE_MARGIN - h));

  // Only draw the little arrow tail when the bubble actually landed where
  // it was aimed — once clamping kicks in (e.g. the spotlighted element is
  // large and leaves no room), the bubble floats as a plain card instead of
  // pretending to point at something it no longer sits next to.
  const showArrow = measured && Math.abs(finalTop - idealTop) < 2;
  const arrowTop = placeBelow ? holeBottom + GAP / 2 - ARROW_SIZE / 2 : hole.y - GAP / 2 - ARROW_SIZE / 2;
  const arrowLeft = clamp(holeCenterX - ARROW_SIZE / 2, bubbleLeft + 16, bubbleLeft + BUBBLE_W - 16 - ARROW_SIZE);

  return (
    <>
      {showArrow && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: arrowTop,
            left: arrowLeft,
            width: ARROW_SIZE,
            height: ARROW_SIZE,
            backgroundColor: bg,
            transform: [{ rotate: '45deg' }],
          }}
        />
      )}
      <View
        onLayout={onBubbleLayout}
        style={[
          styles.bubble,
          {
            left: bubbleLeft,
            width: BUBBLE_W,
            top: finalTop,
            backgroundColor: bg,
            opacity: measured ? 1 : 0,
          },
        ]}
      >
        <BubbleContent step={step} {...nav} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  tabBadge: {
    position: 'absolute',
    width: TAB_BADGE_W,
    alignItems: 'center',
    height: 50,
    paddingTop: 4,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#4ECDC4',
  },
  tabBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 15,
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: GAP,
  },
  // Absolute, so its own height never depends on the space left for it.
  demoCard: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    transformOrigin: 'top',
  },
  stageBubble: {
    position: 'relative',
  },
  root: {
    flex: 1,
  },
  dim: {
    position: 'absolute',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
  },
  bubble: {
    position: 'absolute',
    borderRadius: 16,
    padding: 16,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 10,
  },
  bubbleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepCounter: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  skipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  backBtn: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
  },
  nextBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    marginLeft: 'auto',
  },
  nextText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '700',
  },
});

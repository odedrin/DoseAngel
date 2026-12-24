/**
 * TotalCurve
 *
 * Places one dose while previewing the combined curve it would produce with
 * the other tracked doses. One finger on the dose's own curve moves the dose,
 * one finger anywhere else moves the view, two fingers zoom. Chips under the
 * graph hide and show the other doses, for this view only.
 *
 * The total only adds up curve heights. It says nothing about how risky a
 * combination is, so nothing here may style it as good or bad.
 *
 * Uses the plain responder props instead of PanResponder so the handlers
 * always see the current render's values.
 */

import React, { useId, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { evaluate, totalDuration } from '@/engine/curveEngine';
import { sumGradientStops, type SumContributor } from '@/engine/sumGradient';
import type { StopwatchType } from '@/types/models';
import { fmtClock } from '@/components/TimePickers';
import { formatClock } from '@/utils/formatClock';

const MIN = 60_000;
const HOUR = 60 * MIN;
const SNAP_MS = 5 * MIN;
const HEIGHT = 220;
const TOP = 20;                 // leaves room for the "now" label
const BASE = HEIGHT - 24;       // y of the time axis
const SAMPLES = 140;
const MIN_SPAN = 1 * HOUR;
const MAX_SPAN = 48 * HOUR;
const ZOOM_STEP = 1.5;
const CYCLE_PX = 30;            // same colour rhythm as the Live graph's sum line
const REACH = 24;               // px around the dose's curve that still grab it
const TICKS = [0.25, 0.5, 1, 2, 3, 4, 6, 12, 24].map(h => h * HOUR);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface OtherDose extends SumContributor { id: string }

interface View2D { start: number; span: number }

type Gesture =
  | { kind: 'dose'; pageX: number; startMs: number }
  | { kind: 'pan'; pageX: number; viewStart: number }
  | { kind: 'pinch'; dist: number; span: number; anchorMs: number }
  // A finger left over from a pinch: ignored until it lifts, so the view
  // doesn't jump.
  | { kind: 'done' };

interface Props {
  type: StopwatchType;
  startMs: number;
  onChangeStart: (startMs: number) => void;
  /** Every other tracked dose, with its effective start time */
  others: OtherDose[];
  now: number;
  isDark: boolean;
  /** Tour only: just the times and the graph, without the controls below it. */
  compact?: boolean;
  /** Tour only: shows a fingertip on the dose's curve. */
  showTouch?: boolean;
}

const clampSpan = (span: number) => Math.min(MAX_SPAN, Math.max(MIN_SPAN, span));

/** A view holding now, the dose, and every other dose that isn't over yet. */
function fitView(type: StopwatchType, startMs: number, others: SumContributor[], now: number): View2D {
  const live = [...others.filter(o => o.startTime + totalDuration(o.type) > now), { type, startTime: startMs }];
  const from = Math.min(now, ...live.map(o => o.startTime));
  const to   = Math.max(now, ...live.map(o => o.startTime + totalDuration(o.type)));
  const span = clampSpan(Math.max((to - from) * 1.12, 4 * HOUR));
  return { start: (from + to) / 2 - span / 2, span };
}

export function TotalCurve({ type, startMs, onChangeStart, others: allOthers, now, isDark, compact = false, showTouch = false }: Props) {
  // Starts with everything shown each time the picker opens, so a dose can't
  // stay hidden by accident.
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const others = allOthers.filter(o => !hiddenIds.has(o.id));
  // Finished doses only shape the past, so they get no chip.
  const chips = allOthers
    .filter(o => o.startTime + totalDuration(o.type) > now)
    .sort((a, b) => a.startTime - b.startTime);
  const [width, setWidth] = useState(0);
  const [view, setView]   = useState<View2D>(() => fitView(type, startMs, others, now));
  const gesture = useRef<Gesture | null>(null);
  const pageLeft = useRef(0);
  const gradientId = `total${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const total  = totalDuration(type);
  const peakMs = startMs + type.onsetDuration + type.comeupDuration;

  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const axisColor = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.14)';
  const pastColor = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
  const surface   = isDark ? '#1E2022' : '#fff';
  const btnBg     = isDark ? '#2A2D2F' : '#F0F0F2';

  const x = (ms: number) => ((ms - view.start) / view.span) * width;

  // ── Curves ───────────────────────────────────────────────────────────────
  const times = Array.from({ length: SAMPLES + 1 }, (_, i) => view.start + (i / SAMPLES) * view.span);
  const othersAt = (t: number) => others.reduce((s, o) => s + evaluate(o.type, t - o.startTime), 0);
  const without  = times.map(othersAt);
  const own      = times.map(t => evaluate(type, t - startMs));
  // Tallest the total could get anywhere, so the scale holds still while the
  // dose is dragged or the view moves. The sum of falling and flat curves
  // peaks as some dose reaches its own peak.
  const tallest = Math.max(0, ...others.map(o =>
    othersAt(o.startTime + o.type.onsetDuration + o.type.comeupDuration))) + type.peakValue;
  const y = (v: number) => BASE - (v / tallest) * (BASE - TOP);
  const path = (values: number[]) =>
    values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(times[i]).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const ownPath = path(own);
  const stops = width > 0
    ? sumGradientStops(
        [...others, { type, startTime: startMs }],
        view.start, view.start + view.span, now, (CYCLE_PX / width) * view.span, isDark ? '#777' : '#888',
      )
    : [];

  // ── Axis ─────────────────────────────────────────────────────────────────
  const tickMs = TICKS.find(t => (t / view.span) * width >= 46) ?? 24 * HOUR;
  const ticks: { ms: number; label: string }[] = [];
  const first = new Date(view.start);
  first.setHours(0, 0, 0, 0);
  for (let t = first.getTime(); t < view.start + view.span; t += tickMs) {
    if (x(t) < 16 || x(t) > width - 16) continue;
    const d = new Date(t);
    const h = d.getHours();
    const m = d.getMinutes();
    ticks.push({
      ms: t,
      label: h === 0 && m === 0
        ? DAYS[d.getDay()]
        : `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`,
    });
  }

  // ── Gestures ─────────────────────────────────────────────────────────────
  function hitsDose(px: number, py: number): boolean {
    // Sideways reach is a minimum width, so a short dose stays easy to grab
    // when zoomed out.
    if (px < x(startMs) - REACH || px > x(startMs + total) + REACH) return false;
    const t = view.start + (px / width) * view.span;
    return py >= y(evaluate(type, t - startMs)) - REACH;
  }

  function grab(e: GestureResponderEvent) {
    const { locationX, locationY, pageX } = e.nativeEvent;
    pageLeft.current = pageX - locationX;
    gesture.current = hitsDose(locationX, locationY)
      ? { kind: 'dose', pageX, startMs }
      : { kind: 'pan', pageX, viewStart: view.start };
  }

  function move(e: GestureResponderEvent) {
    const g = gesture.current;
    if (!g || width === 0) return;
    const { touches, pageX } = e.nativeEvent;

    if (touches && touches.length >= 2) {
      const [a, b] = touches;
      const dist = Math.max(10, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY));
      const mid  = ((a.pageX + b.pageX) / 2 - pageLeft.current) / width;
      if (g.kind !== 'pinch') {
        gesture.current = { kind: 'pinch', dist, span: view.span, anchorMs: view.start + mid * view.span };
        return;
      }
      // The moment under the fingers stays under them, so a pinch also pans.
      const span = clampSpan(g.span * (g.dist / dist));
      setView({ span, start: g.anchorMs - mid * span });
      return;
    }

    if (g.kind === 'pinch') { gesture.current = { kind: 'done' }; return; }
    if (g.kind === 'done') return;

    const dx = pageX - g.pageX;
    const shift = (dx / width) * view.span;
    if (g.kind === 'pan') {
      setView({ span: view.span, start: g.viewStart - shift });
      return;
    }
    const next = Math.round((g.startMs + shift) / SNAP_MS) * SNAP_MS;
    // A tap or a tiny wobble must not snap the time the user already has.
    if (Math.abs(dx) >= 3 && next !== startMs) onChangeStart(next);
  }

  function toggleHidden(id: string) {
    setHiddenIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const release = () => { gesture.current = null; };

  function zoom(factor: number) {
    const span = clampSpan(view.span * factor);
    setView({ span, start: view.start + (view.span - span) / 2 });
  }

  function nudge(direction: 1 | -1) {
    const step = direction > 0 ? Math.floor(startMs / SNAP_MS) + 1 : Math.ceil(startMs / SNAP_MS) - 1;
    onChangeStart(step * SNAP_MS);
  }

  const nowX = x(now);
  const startX = x(startMs);
  const labelLeft = nowX > width - 34;
  const touchMs = peakMs + type.peakDuration / 2;

  return (
    <View style={styles.root}>
      {/* Above the graph, so the dragging finger never covers the times */}
      <View style={styles.times}>
        {[{ label: 'Start', ms: startMs }, { label: 'Peak', ms: peakMs }].map(t => (
          <View key={t.label} style={styles.time}>
            <Text style={[styles.timeLabel, { color: subColor }]}>{t.label}</Text>
            <Text style={[styles.timeValue, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatClock(t.ms, now)}
            </Text>
          </View>
        ))}
      </View>

      <View
        style={styles.graph}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={grab}
        onResponderMove={move}
        onResponderRelease={release}
        onResponderTerminate={release}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Dose time"
        accessibilityValue={{ text: `Starts at ${formatClock(startMs, now)}` }}
        accessibilityHint="Swipe up or down to move the dose by 5 minutes"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        {width > 0 && (
          // pointerEvents none: touches must land on the View, or locationX
          // would be relative to whichever shape was hit.
          <View pointerEvents="none">
            <Svg width={width} height={HEIGHT}>
              <Defs>
                <LinearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={width} y2={0}>
                  {stops.map((s, i) => (
                    <Stop key={i} offset={s.offset} stopColor={s.color} stopOpacity={1} />
                  ))}
                </LinearGradient>
              </Defs>

              {nowX > 0 && <Rect x={0} y={0} width={Math.min(nowX, width)} height={BASE} fill={pastColor} />}
              {ticks.map(t => (
                <React.Fragment key={t.ms}>
                  <Line x1={x(t.ms)} y1={BASE} x2={x(t.ms)} y2={BASE + 4} stroke={axisColor} strokeWidth={1} />
                  <SvgText x={x(t.ms)} y={BASE + 18} fontSize={11} fill={subColor} textAnchor="middle">
                    {t.label}
                  </SvgText>
                </React.Fragment>
              ))}
              <Line x1={0} y1={BASE} x2={width} y2={BASE} stroke={axisColor} strokeWidth={1} />

              {others.map((o, i) => (
                <Path
                  key={i}
                  d={path(times.map(t => evaluate(o.type, t - o.startTime)))}
                  stroke={o.type.color} strokeWidth={1.5} strokeOpacity={0.4} fill="none"
                />
              ))}

              <Path d={`${ownPath} L${width},${BASE} L0,${BASE} Z`} fill={type.color} fillOpacity={0.22} />
              <Path d={ownPath} stroke={type.color} strokeWidth={2} fill="none" />

              {others.length > 0 && (
                <>
                  <Path d={path(without)} stroke={subColor} strokeWidth={1.5} strokeDasharray="2,4" fill="none" />
                  <Path
                    d={path(own.map((v, i) => v + without[i]))}
                    stroke={`url(#${gradientId})`} strokeWidth={3} strokeLinejoin="round" fill="none"
                  />
                </>
              )}

              {nowX >= 0 && nowX <= width && (
                <>
                  <Line x1={nowX} y1={0} x2={nowX} y2={BASE} stroke="#FF6B6B" strokeWidth={1.5} strokeDasharray="4,3" />
                  <SvgText
                    x={nowX + (labelLeft ? -5 : 5)} y={11} fontSize={11} fontWeight="600" fill="#FF6B6B"
                    textAnchor={labelLeft ? 'end' : 'start'}
                  >
                    now
                  </SvgText>
                </>
              )}
              <Circle cx={startX} cy={BASE} r={6} fill={type.color} stroke={surface} strokeWidth={2} />
              {showTouch && (
                <Circle
                  cx={x(touchMs)} cy={y(evaluate(type, touchMs - startMs)) + 16} r={17}
                  fill={textColor} fillOpacity={0.4}
                />
              )}
            </Svg>
          </View>
        )}
      </View>

      {!compact && <View style={styles.zoomRow}>
        {[
          { key: 'out', icon: 'minus.magnifyingglass' as const, a11y: 'Zoom out', onPress: () => zoom(ZOOM_STEP) },
          { key: 'fit', label: 'Fit', a11y: 'Show all doses', onPress: () => setView(fitView(type, startMs, others, now)) },
          { key: 'in', icon: 'plus.magnifyingglass' as const, a11y: 'Zoom in', onPress: () => zoom(1 / ZOOM_STEP) },
        ].map(b => (
          <TouchableOpacity
            key={b.key}
            style={[styles.zoomBtn, { backgroundColor: btnBg }]}
            onPress={b.onPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={b.a11y}
          >
            {b.icon
              ? <IconSymbol name={b.icon} size={22} color={textColor} />
              : <Text style={[styles.zoomText, { color: textColor }]}>{b.label}</Text>}
          </TouchableOpacity>
        ))}
      </View>}

      {!compact && chips.length > 0 && (
        <View style={styles.chips}>
          {chips.map(o => {
            const shown = !hiddenIds.has(o.id);
            // The time only tells apart two doses of the same substance.
            const repeated = chips.some(c => c.id !== o.id && c.type.id === o.type.id);
            return (
              <TouchableOpacity
                key={o.id}
                style={[
                  styles.chip,
                  shown
                    ? { backgroundColor: o.type.color + '2E', borderColor: o.type.color }
                    : { borderColor: subColor, borderStyle: 'dashed' },
                ]}
                onPress={() => toggleHidden(o.id)}
                activeOpacity={0.7}
                accessibilityRole="switch"
                accessibilityLabel={`Show ${o.type.name}${repeated ? `, ${formatClock(o.startTime, now)}` : ''} on the graph`}
                accessibilityState={{ checked: shown }}
              >
                <View style={[styles.chipDot, { backgroundColor: o.type.color, opacity: shown ? 1 : 0.35 }]} />
                <Text
                  style={[styles.chipText, { color: shown ? textColor : subColor }, !shown && styles.chipTextHidden]}
                  numberOfLines={1}
                >
                  {repeated ? `${o.type.name} ${fmtClock(o.startTime)}` : o.type.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {!compact && <Text style={[styles.hint, { color: subColor }]}>
        {others.length < allOthers.length
          ? 'Hidden doses are left out of the total. Warnings still include them.'
          : others.length > 0
          ? 'Drag the filled curve to move the dose. The thick line is the total with it, the dotted line without it.'
          : 'Drag the filled curve to move the dose.'}
      </Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  times: { flexDirection: 'row' },
  time: { flex: 1, alignItems: 'center' },
  timeLabel: { fontSize: 12, fontWeight: '600' },
  timeValue: { fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  graph: { height: HEIGHT, borderRadius: 10, overflow: 'hidden' },
  zoomRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  zoomBtn: { minWidth: 60, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  zoomText: { fontSize: 16, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%',
    height: 36, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 12,
  },
  chipDot: { width: 10, height: 10, borderRadius: 5 },
  chipText: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  chipTextHidden: { textDecorationLine: 'line-through' },
  hint: { fontSize: 15, lineHeight: 20, textAlign: 'center' },
});

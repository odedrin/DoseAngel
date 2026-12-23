/**
 * DoseCurve
 *
 * A single dose drawn on a time axis, for choosing when it has faded to a given
 * level. Dragging the curve sideways moves the dose; sliding the dot along the
 * falling slope chooses the level.
 *
 * Uses the plain responder props instead of PanResponder so the handlers
 * always see the current render's values.
 */

import React, { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { evaluate, totalDuration } from '@/engine/curveEngine';
import type { StopwatchType } from '@/types/models';

const HOUR = 3_600_000;
const SNAP_MS = 5 * 60_000;
const HEIGHT = 170;
const TOP = 28;                 // leaves room for the "now" label above the peak
const BASE = HEIGHT - 26;      // y of the time axis
const DOT_REACH = 28;          // px around the dot that grab it instead of the curve
const TICKS = [0.5, 1, 2, 3, 4, 6, 12, 24].map(h => h * HOUR);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface Props {
  type: StopwatchType;
  startMs: number;
  onChangeStart: (startMs: number) => void;
  /** How long after the start the dose has faded to `value`, in ms */
  lag: number;
  /** Comedown level, in the same units as type.peakValue */
  value: number;
  /** Slide the comedown dot. The dose itself stays where it is. */
  onChangeValue: (value: number) => void;
  now: number;
  isDark: boolean;
}

export function DoseCurve({ type, startMs, onChangeStart, lag, value, onChangeValue, now, isDark }: Props) {
  const total = totalDuration(type);
  const [span] = useState(() => Math.max(total * 1.6, 4 * HOUR));
  const [width, setWidth] = useState(0);
  const [windowStart, setWindowStart] = useState(() => startMs - span * 0.14);
  const drag = useRef<{ target: 'curve' | 'dot'; pageX: number; startMs: number; dotX: number } | null>(null);

  // Keep the whole curve in view: pushing it past an edge scrolls the axis.
  const margin = span * 0.04;
  const fitted = Math.min(startMs - margin, Math.max(windowStart, startMs + total + margin - span));
  if (fitted !== windowStart) setWindowStart(fitted);

  const x = (ms: number) => ((ms - fitted) / span) * width;
  const y = (v: number) => BASE - (v / type.peakValue) * (BASE - TOP);

  const textColor = isDark ? '#9BA1A6' : '#687076';
  const axisColor = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.14)';
  const pastColor = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
  const surface   = isDark ? '#1E2022' : '#fff';

  const points: string[] = [];
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * total;
    points.push(`${x(startMs + t).toFixed(1)},${y(evaluate(type, t)).toFixed(1)}`);
  }
  const line = `M${points.join(' L')}`;
  const fill = `${line} L${x(startMs + total).toFixed(1)},${BASE} L${x(startMs).toFixed(1)},${BASE} Z`;

  const tickMs = TICKS.find(t => (t / span) * width >= 44) ?? 24 * HOUR;
  const ticks: { ms: number; label: string }[] = [];
  const first = new Date(fitted);
  first.setHours(0, 0, 0, 0);
  for (let t = first.getTime(); t < fitted + span; t += tickMs) {
    if (x(t) < 14 || x(t) > width - 14) continue;
    const d = new Date(t);
    const isMidnight = d.getHours() === 0 && d.getMinutes() === 0;
    ticks.push({
      ms: t,
      label: isMidnight
        ? DAYS[d.getDay()]
        : `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`,
    });
  }

  const anchorX = x(startMs + lag);
  const anchorY = y(value);
  const nowX    = x(now);

  function grab(e: GestureResponderEvent) {
    const { locationX, locationY, pageX } = e.nativeEvent;
    const onDot = Math.hypot(locationX - anchorX, locationY - anchorY) < DOT_REACH;
    drag.current = { target: onDot ? 'dot' : 'curve', pageX, startMs, dotX: anchorX };
  }

  function move(e: GestureResponderEvent) {
    const d = drag.current;
    if (!d || width === 0) return;
    const dx = e.nativeEvent.pageX - d.pageX;
    if (d.target === 'dot') {
      const elapsed = fitted + ((d.dotX + dx) / width) * span - startMs;
      const peakEnd = total - type.offsetDuration;
      const level = evaluate(type, Math.min(total, Math.max(peakEnd, elapsed))) / type.peakValue;
      const pct = Math.min(95, Math.max(5, Math.round((level * 100) / 5) * 5));
      if ((pct / 100) * type.peakValue !== value) onChangeValue((pct / 100) * type.peakValue);
      return;
    }
    const anchorMs = d.startMs + (dx / width) * span + lag;
    const next = Math.round(anchorMs / SNAP_MS) * SNAP_MS - lag;
    // A tap or a tiny wobble must not snap the time the user already has.
    if (Math.abs(dx) >= 3 && next !== startMs) onChangeStart(next);
  }

  const release = () => { drag.current = null; };

  function nudge(direction: 1 | -1) {
    const anchorMs = startMs + lag;
    const step = direction > 0
      ? Math.floor(anchorMs / SNAP_MS) + 1
      : Math.ceil(anchorMs / SNAP_MS) - 1;
    onChangeStart(step * SNAP_MS - lag);
  }

  return (
    <View
      style={styles.root}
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
      accessibilityHint="Swipe up or down to move the dose by 5 minutes"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      {width > 0 && (
        // pointerEvents none: touches must land on the View, or locationX
        // would be relative to whichever shape was hit.
        <View pointerEvents="none">
          <Svg width={width} height={HEIGHT}>
            {nowX > 0 && (
              <Rect x={0} y={0} width={Math.min(nowX, width)} height={BASE} fill={pastColor} />
            )}
            {ticks.map(t => (
              <React.Fragment key={t.ms}>
                <Line x1={x(t.ms)} y1={BASE} x2={x(t.ms)} y2={BASE + 5} stroke={axisColor} strokeWidth={1} />
                <SvgText x={x(t.ms)} y={BASE + 19} fontSize={11} fill={textColor} textAnchor="middle">
                  {t.label}
                </SvgText>
              </React.Fragment>
            ))}
            <Line x1={0} y1={BASE} x2={width} y2={BASE} stroke={axisColor} strokeWidth={1} />

            <Path d={fill} fill={type.color} fillOpacity={0.16} />
            <Path d={line} stroke={type.color} strokeWidth={3} fill="none" strokeLinejoin="round" />

            {nowX >= 0 && nowX <= width && (
              <>
                <Line x1={nowX} y1={0} x2={nowX} y2={BASE} stroke="#FF6B6B" strokeWidth={1.5} strokeDasharray="4,3" />
                <SvgText
                  x={nowX + (nowX > width - 34 ? -5 : 5)} y={11} fontSize={11} fontWeight="600" fill="#FF6B6B"
                  textAnchor={nowX > width - 34 ? 'end' : 'start'}
                >
                  now
                </SvgText>
              </>
            )}

            <Line x1={anchorX} y1={anchorY} x2={anchorX} y2={BASE} stroke={type.color} strokeWidth={1.5} strokeDasharray="2,3" />
            <Circle cx={anchorX} cy={anchorY} r={15} fill={type.color} fillOpacity={0.22} />
            <Circle cx={anchorX} cy={anchorY} r={8} fill={type.color} stroke={surface} strokeWidth={2} />
          </Svg>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: HEIGHT, borderRadius: 10, overflow: 'hidden' },
});

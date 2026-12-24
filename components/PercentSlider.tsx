/**
 * PercentSlider
 *
 * A bar for picking a percentage in 5% steps. Touch anywhere on it to jump
 * there, or drag. Uses the plain responder props instead of PanResponder so
 * the handlers always see the current render's values.
 */

import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

const STEP = 5;
const MIN = 5;
const MAX = 95;
const THUMB = 28;

interface Props {
  label: string;
  percent: number;
  onChange: (percent: number) => void;
  color: string;
  isDark: boolean;
}

export function PercentSlider({ label, percent, onChange, color, isDark }: Props) {
  const [width, setWidth] = useState(0);
  const pageLeft = useRef(0);

  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const trackBg   = isDark ? '#2A2D2F' : '#E5E5EA';

  // The thumb's centre travels between THUMB / 2 and width - THUMB / 2, and
  // the ends of the bar are 0% and 100% even though both are out of reach.
  const travel = Math.max(1, width - THUMB);
  const thumbLeft = (percent / 100) * travel;

  function pick(px: number) {
    const raw = ((px - THUMB / 2) / travel) * 100;
    const next = Math.min(MAX, Math.max(MIN, Math.round(raw / STEP) * STEP));
    if (next !== percent) onChange(next);
  }

  function nudge(direction: 1 | -1) {
    const next = Math.min(MAX, Math.max(MIN, percent + direction * STEP));
    if (next !== percent) onChange(next);
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={[styles.label, { color: subColor }]}>{label}</Text>
        <Text style={[styles.value, { color: textColor }]}>{`${percent}%`}</Text>
      </View>
      <View
        style={styles.touchArea}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e: GestureResponderEvent) => {
          pageLeft.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
          pick(e.nativeEvent.locationX);
        }}
        onResponderMove={(e: GestureResponderEvent) => pick(e.nativeEvent.pageX - pageLeft.current)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: MIN, max: MAX, now: percent, text: `${percent}%` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        {/* pointerEvents none: touches must land on the area itself, or
            locationX would be relative to the thumb. */}
        <View pointerEvents="none" style={[styles.track, { backgroundColor: trackBg }]}>
          <View style={[styles.fill, { width: thumbLeft + THUMB / 2, backgroundColor: color }]} />
        </View>
        {width > 0 && (
          <View pointerEvents="none" style={[styles.thumb, { left: thumbLeft, borderColor: color }]} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  value: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  touchArea: { height: 44, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8 },
  thumb: {
    position: 'absolute',
    top: (44 - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 3,
    backgroundColor: '#fff',
  },
});

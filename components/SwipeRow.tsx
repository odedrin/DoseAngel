/**
 * SwipeRow
 *
 * A row with two swipe actions: drag left for Remove, right for Edit. A light
 * swipe leaves the action showing as a button; dragging most of the way across
 * and letting go runs it straight away.
 *
 * Built on PanResponder and Animated, like the graph. The ready-made swipeable
 * in react-native-gesture-handler needs Reanimated, which this app avoids
 * because it triggered a Motion & Fitness permission prompt.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, PanResponder, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { IconSymbol } from '@/components/ui/icon-symbol';

/** How far the row rests open, and so the width of the action button. */
const OPEN_W = 92;
/** Share of the row's width past which letting go runs the action. */
const FULL = 0.6;
/** Speed (px/ms) at which a short flick still opens or closes the row. */
const FLICK = 0.3;

type Side = 'edit' | 'remove';

interface Props {
  children: React.ReactNode;
  /** Must be opaque: the action sits behind the row. */
  backgroundColor: string;
  onEdit: () => void;
  onRemove: () => void;
  /** Whether this is the one row allowed to be open. */
  active: boolean;
  onActivate: () => void;
  /** Called when the open row closes itself. */
  onClose: () => void;
  disabled?: boolean;
  /** Tour only: slides the row open to this action, or shut when null. */
  demoSide?: Side | null;
}

function buzz() {
  if (process.env.EXPO_OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

export function SwipeRow(props: Props) {
  const { children, backgroundColor, onEdit, onRemove, active, demoSide } = props;
  const { width: screenW } = useWindowDimensions();
  const [rowW, setRowW] = useState(0);
  const width = rowW || screenW;

  const [x] = useState(() => new Animated.Value(0));
  // Which action is uncovered, and whether letting go now would run it.
  const [side, setSide] = useState<Side | null>(null);
  const [armed, setArmed] = useState(false);
  const [open, setOpen] = useState(false);

  // The gesture handlers are created once, so they read current values here.
  const latest = useRef({ ...props, width });
  useEffect(() => { latest.current = { ...props, width }; });
  const drag = useRef({ base: 0, at: 0, armed: false });

  // The refs are only read once a gesture or animation runs, never in render.
  // eslint-disable-next-line react-hooks/refs
  const [api] = useState(() => {
    const settle = (to: number, then?: () => void) => {
      drag.current.base = to;
      drag.current.at = to;
      drag.current.armed = false;
      setArmed(false);
      setOpen(to !== 0);
      Animated.timing(x, { toValue: to, duration: 180, useNativeDriver: true }).start(({ finished }) => {
        if (!finished) return; // grabbed again mid-way
        if (to === 0) setSide(null);
        then?.();
      });
    };

    const release = (vx: number) => {
      const { at, armed: run } = drag.current;
      const { width: w, onEdit: edit, onRemove: remove, onClose } = latest.current;
      if (run && at < 0) { settle(-w, remove); return; }
      if (run) { settle(0); onClose(); edit(); return; }
      const outward = at < 0 ? -vx : vx;
      const stayOpen = at !== 0 && outward > -FLICK && (Math.abs(at) > OPEN_W / 2 || outward > FLICK);
      settle(stayOpen ? Math.sign(at) * OPEN_W : 0);
      if (!stayOpen) onClose();
    };

    const pan = PanResponder.create({
      // Only clear sideways drags, so scrolling and taps still work.
      onMoveShouldSetPanResponder: (_e, g) =>
        !latest.current.disabled && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        // Caught mid-slide: carry on from where the row actually is.
        x.stopAnimation(value => { drag.current.base = value; });
        latest.current.onActivate();
      },
      onPanResponderMove: (_e, g) => {
        const d = drag.current;
        const w = latest.current.width;
        let at = Math.max(-w, Math.min(w, d.base + g.dx));
        // Closing an open row stops at closed instead of running on into the
        // other action.
        if (d.base < 0) at = Math.min(0, at);
        if (d.base > 0) at = Math.max(0, at);
        d.at = at;
        x.setValue(at);
        if (at !== 0) setSide(at < 0 ? 'remove' : 'edit');
        const nowArmed = Math.abs(at) > w * FULL;
        if (nowArmed !== d.armed) {
          d.armed = nowArmed;
          setArmed(nowArmed);
          if (nowArmed) buzz();
        }
      },
      onPanResponderRelease: (_e, g) => release(g.vx),
      onPanResponderTerminate: () => { settle(0); latest.current.onClose(); },
    });

    const show = (which: Side | null) => {
      if (which) setSide(which);
      settle(which === 'edit' ? OPEN_W : which === 'remove' ? -OPEN_W : 0);
    };

    return { pan, settle, show };
  });

  // Another row was swiped, or the page scrolled.
  useEffect(() => {
    if (!active && drag.current.base !== 0) api.settle(0);
  }, [active, api]);

  useEffect(() => {
    if (demoSide !== undefined) api.show(demoSide);
  }, [demoSide, api]);

  const close = () => { api.settle(0); props.onClose(); };
  const isRemove = side === 'remove';

  return (
    <View style={styles.root} onLayout={e => setRowW(e.nativeEvent.layout.width)}>
      {side && (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.under,
            { backgroundColor: isRemove ? '#D70015' : '#0A6E8F', justifyContent: isRemove ? 'flex-end' : 'flex-start' },
          ]}
        >
          <TouchableOpacity
            style={[styles.action, armed && styles.actionArmed]}
            onPress={() => {
              if (isRemove) api.settle(-width, onRemove);
              else { close(); onEdit(); }
            }}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <IconSymbol name={isRemove ? 'trash.fill' : 'pencil'} size={20} color="#fff" />
            <Text style={styles.actionText}>{isRemove ? 'Remove' : 'Edit time'}</Text>
          </TouchableOpacity>
        </View>
      )}
      <Animated.View style={{ backgroundColor, transform: [{ translateX: x }] }} {...api.pan.panHandlers}>
        {children}
        {/* While open, a tap on the row closes it instead of expanding it. */}
        {open && (
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  under: { flexDirection: 'row' },
  action: { width: OPEN_W, alignItems: 'center', justifyContent: 'center', gap: 2 },
  actionArmed: { transform: [{ scale: 1.15 }] },
  actionText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});

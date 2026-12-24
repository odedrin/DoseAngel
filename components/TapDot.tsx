/**
 * TapDot: a fingertip that presses once in the middle of its parent, for the
 * onboarding tour's animations. Purely visual; it never triggers anything.
 */

import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

const SIZE = 34;

export function TapDot({ isDark }: { isDark: boolean }) {
  const [press] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.sequence([
      Animated.timing(press, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.timing(press, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [press]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      <Animated.View
        style={[
          styles.dot,
          {
            backgroundColor: isDark ? '#fff' : '#11181C',
            opacity: press.interpolate({ inputRange: [0, 1], outputRange: [0, 0.4] }),
            transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1.5, 0.9] }) }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  dot: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
});

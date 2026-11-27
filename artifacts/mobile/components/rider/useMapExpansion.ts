import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

/** Screen-local: only the explicit interaction callback can expand the map. */
export function useMapExpansion(compactHeight: number, reducedMotion: boolean) {
  const [expanded, setExpanded] = useState(false);
  const [extra, setExtra] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const id = progress.addListener(({ value }) => setExtra(value));
    return () => progress.removeListener(id);
  }, [progress]);
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: expanded ? 120 : 0,
      duration: reducedMotion ? 0 : 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [expanded, reducedMotion, progress]);
  return { expanded, height: compactHeight + extra, expand: () => setExpanded(true), collapse: () => setExpanded(false) };
}

import React from 'react';
import { Image, StyleSheet } from 'react-native';

export function JeenyLogo() {
  return (
    <Image
      testID="jeeny-logo"
      source={require('../assets/images/jeeny-terrainfit.png')}
      resizeMode="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel="Jeeny TerrainFit"
      style={styles.logo}
    />
  );
}

const styles = StyleSheet.create({
  // Preserve the full 2123 × 741 image within the existing 42-unit header.
  logo: { width: 42 * (2123 / 741), height: 42, flexShrink: 1 },
});

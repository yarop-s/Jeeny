import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useColors } from '@/hooks/useColors';

interface CampusMapProps {
  onScooterPress: (scooterId: 'A' | 'B') => void;
  onEndpointPress: (endpoint: 'start' | 'end') => void;
  brokenScooterIds: string[];
  reservedScooterIds: string[];
  wet: boolean;
  recovered: boolean;
  routeId: 'A' | 'B';
  reverse: boolean;
  arabic: boolean;
}

export function CampusMap({
  onScooterPress,
  onEndpointPress,
  brokenScooterIds,
  reservedScooterIds,
  wet,
  recovered,
  routeId,
  reverse,
  arabic,
}: CampusMapProps) {
  const colors = useColors();
  const [zoom, setZoom] = useState(1);
  const markerPosition = (x: number, y: number) => ({
    left: `${((170 + (x - 170) * zoom) / 340) * 100}%` as const,
    top: `${((102 + (y - 102) * zoom) / 204) * 100}%` as const,
  });

  return (
    <View {...(Platform.OS === 'web' ? { dir: 'ltr' } : {})} style={styles.container}>
      <Svg
        width="100%"
        height={164}
        viewBox="0 0 340 204"
        preserveAspectRatio="none"
        accessibilityLabel="Offline campus route map from ASU Gate to Shafa Badran"
      >
        <Rect x="0" y="0" width="340" height="204" rx="18" fill={colors.map} />
        <G transform={`translate(${170 - 170 * zoom} ${102 - 102 * zoom}) scale(${zoom})`}>
          <Path d="M-10 41 C47 45 55 92 93 97 S145 84 176 113 S231 126 359 140" stroke={colors.mapRoad} strokeWidth="26" fill="none" strokeLinecap="round" />
          <Path d="M8 157 C54 137 73 137 107 146 S159 173 203 160 S259 89 345 73" stroke={colors.mapRoad} strokeWidth="16" fill="none" strokeLinecap="round" />
          <Path d="M21 20 C84 57 102 33 156 51 S238 35 336 21" stroke={colors.mapRoad} strokeWidth="12" fill="none" strokeLinecap="round" />
          <Path d={routeId === 'A' ? "M40 44 C59 47 64 89 97 95 S143 83 176 112 S236 124 318 139" : "M40 44 C48 94 62 135 107 146 S159 173 203 160 S259 153 318 139"} stroke={wet && routeId === 'A' && !recovered ? colors.warning : colors.lime} strokeWidth="6" fill="none" strokeLinecap="round" />
          {recovered ? <Path d="M98 95 C105 132 137 161 184 159 S238 144 282 135" stroke={colors.cyan} strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray="7 6" /> : null}
          <Path d="M44 13 L57 39 M122 13 L112 47 M264 157 L250 186 M280 47 L307 69" stroke={colors.mapLine} strokeWidth="1.4" />
          <Path d="M18 70 L44 70 M89 132 L89 164 M216 29 L216 54 M316 89 L332 109" stroke={colors.mapLine} strokeWidth="1.4" />
          <SvgText x="31" y="28" fill={colors.mapLabel} fontSize="8" fontWeight="700">ASU</SvgText>
          <SvgText x="246" y="178" fill={colors.mapLabel} fontSize="8" fontWeight="700">SHAFA BADRAN</SvgText>
          <SvgText x="142" y="26" fill={colors.mapLabelSoft} fontSize="7">CAMPUS NORTH</SvgText>
          <SvgText x="17" y="123" fill={colors.mapLabelSoft} fontSize="7">UNIVERSITY ST.</SvgText>
          <SvgText x="195" y="188" fill={colors.mapLabelSoft} fontSize="7">ELEVATION +32 m</SvgText>

          <G>
            <Circle cx="40" cy="44" r="12" fill={colors.white} stroke={colors.magenta} strokeWidth="3" />
            <Circle cx="40" cy="44" r="3.5" fill={colors.magenta} />
            <SvgText x="20" y="66" fill={colors.mapLabel} fontSize="9" fontWeight="700">{reverse ? (arabic ? 'الوصول' : 'END') : (arabic ? 'البداية' : 'START')}</SvgText>
          </G>
          <G>
            <Circle cx="318" cy="139" r="12" fill={colors.magenta} stroke={colors.white} strokeWidth="3" />
            <Path d="M318 132 L318 145 M312 138.5 L324 138.5" stroke={colors.white} strokeWidth="2" />
            <SvgText x="282" y="161" fill={colors.mapLabel} fontSize="9" fontWeight="700">{reverse ? (arabic ? 'البداية' : 'START') : (arabic ? 'الوصول' : 'END')}</SvgText>
          </G>

          {brokenScooterIds.includes('A') || reservedScooterIds.includes('A') ? null : (
            <G>
              <Circle cx="147" cy="90" r="15" fill={colors.white} stroke={colors.warning} strokeWidth="2" />
              <SvgText x="143.5" y="94" fill={colors.deepPurple} fontSize="10" fontWeight="700">A</SvgText>
              <Circle cx="159" cy="77" r="4" fill={colors.warning} />
            </G>
          )}
          {brokenScooterIds.includes('B') || reservedScooterIds.includes('B') ? null : (
            <G>
              <Circle cx="191" cy="120" r="15" fill={colors.lime} stroke={colors.deepPurple} strokeWidth="2" />
              <SvgText x="187.5" y="124" fill={colors.deepPurple} fontSize="10" fontWeight="700">B</SvgText>
            </G>
          )}
          <G>
            <Circle cx="102" cy="80" r="9" fill={colors.excluded} />
            <SvgText x="99.3" y="83.2" fill={colors.white} fontSize="8" fontWeight="700">!</SvgText>
          </G>
          <G>
            <Circle cx="241" cy="133" r="9" fill={colors.warning} />
            <SvgText x="238" y="136.2" fill={colors.deepPurple} fontSize="8" fontWeight="700">!</SvgText>
          </G>
        </G>
      </Svg>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={arabic ? 'تعيين بوابة ASU كنقطة الانطلاق' : 'Set ASU Gate as pickup'}
        testID="map-pickup-marker"
        style={[styles.mapTouchTarget, markerPosition(40, 44)]}
        onPress={() => onEndpointPress('start')}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={arabic ? 'تعيين شفا بدران كنقطة الانطلاق' : 'Set Shafa Badran as pickup'}
        testID="map-destination-marker"
        style={[styles.mapTouchTarget, markerPosition(318, 139)]}
        onPress={() => onEndpointPress('end')}
      />
      {!brokenScooterIds.includes('A') && !reservedScooterIds.includes('A') ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open scooter A passport"
          testID="map-scooter-a"
          style={[styles.mapTouchTarget, markerPosition(147, 90)]}
          onPress={() => onScooterPress('A')}
        />
      ) : null}
      {!brokenScooterIds.includes('B') && !reservedScooterIds.includes('B') ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open scooter B passport"
          testID="map-scooter-b"
          style={[styles.mapTouchTarget, markerPosition(191, 120)]}
          onPress={() => onScooterPress('B')}
        />
      ) : null}
      <View style={styles.zoomControls}>
        <Pressable accessibilityRole="button" accessibilityLabel="Zoom in map" testID="map-zoom-in" style={[styles.zoomButton, { backgroundColor: colors.white }]} onPress={() => setZoom((value) => Math.min(1.4, Number((value + 0.1).toFixed(1))))}>
          <View style={[styles.zoomSymbol, { borderColor: colors.borderPurple }]}><View style={[styles.plusHorizontal, { backgroundColor: colors.deepPurple }]} /><View style={[styles.plusVertical, { backgroundColor: colors.deepPurple }]} /></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Zoom out map" testID="map-zoom-out" style={[styles.zoomButton, { backgroundColor: colors.white }]} onPress={() => setZoom((value) => Math.max(0.8, Number((value - 0.1).toFixed(1))))}>
          <View style={[styles.zoomSymbol, { borderColor: colors.borderPurple }]}><View style={[styles.plusHorizontal, { backgroundColor: colors.deepPurple }]} /></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Recenter map" testID="map-recenter" style={[styles.recenterButton, { backgroundColor: colors.deepPurple }]} onPress={() => setZoom(1)}>
          <View style={[styles.recenterDot, { borderColor: colors.white }]} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...(Platform.OS === 'web' ? {} : { direction: 'ltr' as const }),
    borderRadius: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  zoomControls: {
    position: 'absolute',
    flexDirection: 'row',
    right: 10,
    top: 10,
    gap: 7,
  },
  mapTouchTarget: {
    position: 'absolute',
    width: 42,
    height: 42,
    marginLeft: -21,
    marginTop: -21,
    borderRadius: 21,
    backgroundColor: 'transparent',
  },
  zoomButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  zoomSymbol: {
    width: 16,
    height: 16,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusHorizontal: {
    position: 'absolute',
    width: 8,
    height: 1.5,
  },
  plusVertical: {
    position: 'absolute',
    height: 8,
    width: 1.5,
  },
  recenterButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recenterDot: {
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

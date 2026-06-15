import React from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Colors from '@/constants/colors';

interface DetectionMapProps {
  latitude: number;
  longitude: number;
  confidence: number;
}

export function DetectionMap({ latitude, longitude }: DetectionMapProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;

  return (
    <View style={[styles.container, { backgroundColor: isDark ? 'rgba(8, 16, 20, 0.6)' : '#EEF3F5' }]}>
      <Ionicons name="map" size={32} color={colors.subtext} />
      <Text style={[styles.coords, { color: colors.text }]}>
        {latitude.toFixed(6)}N, {longitude.toFixed(6)}E
      </Text>
      <Text style={[styles.hint, { color: colors.subtext }]}>Launch External Navigation Maps to pinpoint location</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  coords: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  hint: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    opacity: 0.8,
  },
});

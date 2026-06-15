import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect, useRef, useState } from 'react';
import { useColorScheme, View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { queryClient } from '@/lib/query-client';
import { AlertsProvider, useAlerts, getSeverity } from '@/context/AlertsContext';
import Colors from '@/constants/colors';

SplashScreen.preventAutoHideAsync();

function severityColor(severity: string) {
  if (severity === 'CRITICAL') return Colors.alertRed;
  if (severity === 'WARNING') return Colors.severityWarning;
  return Colors.amber;
}

function hexToRgba(hex: string, alpha: number) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function GlobalAlertBanner() {
  const { latestAlert } = useAlerts();
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(-200)).current;
  const [activeAlert, setActiveAlert] = useState<typeof latestAlert>(null);
  const lastAlertTimestampRef = useRef<string | null>(null);

  const hideBanner = () => {
    Animated.spring(slideAnim, {
      toValue: -200,
      useNativeDriver: true,
    }).start();
  };

  useEffect(() => {
    if (latestAlert && latestAlert.timestamp !== lastAlertTimestampRef.current) {
      lastAlertTimestampRef.current = latestAlert.timestamp;
      setActiveAlert(latestAlert);

      // Slide in
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 50,
        useNativeDriver: true,
      }).start();

      // Auto dismiss after 6s
      const timer = setTimeout(() => {
        hideBanner();
      }, 6000);

      return () => clearTimeout(timer);
    }
  }, [latestAlert, slideAnim]);

  if (!activeAlert) return null;

  const severity = getSeverity(activeAlert.confidence);
  const color = severityColor(severity);
  const bgColor = hexToRgba(color, 0.95);
  const percent = Math.round(activeAlert.confidence * 100);

  return (
    <Animated.View style={[styles.bannerContainer, { transform: [{ translateY: slideAnim }], backgroundColor: bgColor, paddingTop: insets.top + 10 }]}>
      <View style={styles.bannerContent}>
        <View style={[styles.iconCircle, { backgroundColor: color }]}>
          <Text style={{ fontSize: 24 }}>🐘</Text>
        </View>

        <View style={styles.textContent}>
          <Text style={styles.titleText}>ELEPHANT DETECTED</Text>
          <Text style={styles.severityText}>{severity}</Text>
          <Text style={styles.infoText}>Confidence: {percent}% · Count: {activeAlert.count}</Text>
          <Text style={styles.timeText}>{formatTime(activeAlert.timestamp)}</Text>
        </View>

        <View style={[styles.confidenceRing, { borderColor: color }]}>
          <Text style={[styles.confidenceText]}>{percent}%</Text>
        </View>
        
        <Pressable onPress={hideBanner} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color="#FFF" />
        </Pressable>
      </View>
    </Animated.View>
  );
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const bg = isDark ? '#0B1012' : '#EEF3F5';
  const text = isDark ? '#EDF2F4' : '#0B1012';

  return (
    <View style={{ flex: 1 }}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="alert/[id]"
          options={{
            title: 'Alert Detail',
            headerStyle: { backgroundColor: bg },
            headerTintColor: text,
            headerShadowVisible: false,
            headerBackTitle: 'Back',
          }}
        />
      </Stack>
      <GlobalAlertBanner />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AlertsProvider>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <KeyboardProvider>
              <RootLayoutNav />
            </KeyboardProvider>
          </GestureHandlerRootView>
        </AlertsProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  bannerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  textContent: {
    flex: 1,
    gap: 2,
  },
  titleText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: '#FFF',
  },
  severityText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#FFF',
  },
  infoText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: 'rgba(255,255,255,0.9)',
  },
  timeText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
  },
  confidenceRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  confidenceText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: '#FFF',
  },
  closeBtn: {
    position: 'absolute',
    top: -4,
    right: -4,
    padding: 4,
  },
});

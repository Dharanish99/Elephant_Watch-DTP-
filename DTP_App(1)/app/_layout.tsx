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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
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

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function GlobalAlertBanner() {
  const { latestAlert } = useAlerts();
  const insets = useSafeAreaInsets();
  // Slide from offscreen above top safe area down to top + 8
  const slideAnim = useRef(new Animated.Value(-250)).current;
  const [activeAlert, setActiveAlert] = useState<typeof latestAlert>(null);
  const lastAlertTimestampRef = useRef<string | null>(null);

  const hideBanner = React.useCallback(() => {
    Animated.spring(slideAnim, {
      toValue: -250,
      useNativeDriver: true,
    }).start();
  }, [slideAnim]);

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
  }, [latestAlert, slideAnim, hideBanner]);

  if (!activeAlert) return null;

  const severity = getSeverity(activeAlert.confidence);
  const color = severityColor(severity);
  const percent = Math.round(activeAlert.confidence * 100);

  return (
    <Animated.View
      style={[
        styles.bannerContainer,
        {
          transform: [{ translateY: slideAnim }],
          top: insets.top + 8,
          borderLeftColor: color,
        },
      ]}
    >
      <View style={styles.bannerContent}>
        <View style={[styles.iconCircle, { backgroundColor: `${color}15`, borderColor: `${color}30` }]}>
          <MaterialCommunityIcons name="elephant" size={22} color={color} />
        </View>

        <View style={styles.textContent}>
          <View style={styles.titleRow}>
            <Text style={styles.titleText}>ELEPHANT DETECTED</Text>
            <View style={[styles.severityBadge, { backgroundColor: `${color}20` }]}>
              <Text style={[styles.severityText, { color }]}>{severity}</Text>
            </View>
          </View>
          <Text style={styles.infoText}>Count: {activeAlert.count} · {formatTime(activeAlert.timestamp)}</Text>
        </View>

        <View style={[styles.confidenceRing, { borderColor: `${color}50` }]}>
          <Text style={[styles.confidenceText, { color }]}>{percent}%</Text>
        </View>
        
        <Pressable onPress={hideBanner} style={styles.closeBtn}>
          <Ionicons name="close" size={18} color="#A7B5BA" />
        </Pressable>
      </View>
    </Animated.View>
  );
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const bg = isDark ? '#081014' : '#EEF3F5';
  const text = isDark ? '#FFFFFF' : '#0B1012';

  return (
    <View style={{ flex: 1 }}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="alert/[id]"
          options={{
            title: 'Alert Detail',
            headerStyle: { backgroundColor: bg },
            headerTitleStyle: { fontFamily: 'Inter_600SemiBold', fontSize: 16 },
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
    left: 16,
    right: 16,
    zIndex: 9999,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderLeftWidth: 4,
    backgroundColor: 'rgba(23, 37, 43, 0.96)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  textContent: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titleText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: '#FFF',
    letterSpacing: -0.2,
  },
  severityBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  severityText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 0.5,
  },
  infoText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: '#A7B5BA',
  },
  confidenceRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  confidenceText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },
  closeBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    padding: 6,
  },
});

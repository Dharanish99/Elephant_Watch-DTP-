import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  useColorScheme,
  Platform,
  Animated,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import Colors, { tokens } from '@/constants/colors';
import { useAlerts } from '@/context/AlertsContext';
import { normalizePiHost } from '@/src/hooks/useElephantWebSocket';
import { ScreenContainer, GlassCard, StatusChip } from '@/components/VisualComponents';

export default function CameraScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const { settings, wsStatus, latestFrame, latestAlert, reconnectWs } = useAlerts();

  const [isActive, setIsActive] = useState(true);

  const piIp = normalizePiHost(settings.piIpAddress);

  const handleStop = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsActive(false);
  }, []);

  const handleStart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsActive(true);
    reconnectWs();
  }, [reconnectWs]);

  const handleReconnect = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsActive(true);
    reconnectWs();
  }, [reconnectWs]);

  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom;

  // Flash Animation
  const flashAnim = useRef(new Animated.Value(0)).current;
  const [sessionDetections, setSessionDetections] = useState(0);
  const lastCountedTimestampRef = useRef<string | null>(latestAlert?.timestamp ?? null);

  useEffect(() => {
    if (latestAlert && latestAlert.timestamp !== lastCountedTimestampRef.current) {
      lastCountedTimestampRef.current = latestAlert.timestamp;
      setSessionDetections(prev => prev + 1);
      Animated.sequence([
        Animated.timing(flashAnim, { toValue: 1, duration: 100, useNativeDriver: false }),
        Animated.timing(flashAnim, { toValue: 0, duration: 300, useNativeDriver: false })
      ]).start();
    }
  }, [latestAlert, flashAnim]);

  // Frame timing calculation for FPS & Signal Quality
  const [lastFrameTime, setLastFrameTime] = useState(Date.now());
  const [fps, setFps] = useState(0);
  const frameCountRef = useRef(0);
  const lastTimeRef = useRef(Date.now());

  useEffect(() => {
    if (latestFrame) {
      const now = Date.now();
      setLastFrameTime(now);
      frameCountRef.current += 1;
    }
  }, [latestFrame]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      const diff = (now - lastTimeRef.current) / 1000;
      setFps(Math.round(frameCountRef.current / diff));
      frameCountRef.current = 0;
      lastTimeRef.current = now;
      // Also force a re-render to update the connection bars
      setLastFrameTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Derive UI states from shared WebSocket status
  const isConnecting = isActive && (wsStatus === 'connecting' || (wsStatus === 'connected' && !latestFrame));
  const hasError = isActive && (wsStatus === 'error' || wsStatus === 'disconnected') && !latestFrame;
  const isLive = wsStatus === 'connected' && !!latestFrame;

  // Connection Quality Bars
  const timeSinceFrame = Date.now() - lastFrameTime;
  let signalBars = 0;
  if (isLive) {
    if (timeSinceFrame < 1000) signalBars = 3;
    else if (timeSinceFrame < 3000) signalBars = 2;
    else signalBars = 1;
  }

  const signalColor = signalBars === 3 ? Colors.primary : signalBars === 2 ? Colors.accent : Colors.alertRed;

  if (!piIp) {
    return (
      <ScreenContainer style={styles.centerWrapper}>
        <View style={[styles.header, { paddingTop: topPad + 12 }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Live Camera
          </Text>
        </View>
        <View style={styles.centerContent}>
          <GlassCard style={styles.noConfigCard}>
            <View style={styles.noUrlIcon}>
              <Ionicons name="videocam-off" size={40} color={colors.subtext} />
            </View>
            <Text style={[styles.noUrlTitle, { color: colors.text }]}>
              Telemetry Stream Offline
            </Text>
            <Text style={[styles.noUrlSubtitle, { color: colors.subtext }]}>
              Enter your Raspberry Pi IP address in settings to map and connect the live monitoring stream.
            </Text>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/(tabs)/settings');
              }}
              style={({ pressed }) => [
                styles.settingsBtn,
                { opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Ionicons name="settings" size={16} color="#0B1012" />
              <Text style={styles.settingsBtnText}>
                Configure Sensor IP
              </Text>
            </Pressable>
          </GlassCard>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <View style={styles.container}>
      {/* Stream Area */}
      <View style={styles.streamContainer}>
        {isLive && latestFrame ? (
          <Image
            source={{ uri: `data:image/jpeg;base64,${latestFrame}` }}
            style={styles.streamImage}
            contentFit="cover"
            cachePolicy="none"
          />
        ) : null}

        {isConnecting && (
          <View style={styles.overlay}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={[styles.overlayText, { color: colors.subtext }]}>
              Establishing link to camera node...
            </Text>
          </View>
        )}

        {hasError && (
          <View style={styles.overlay}>
            <Ionicons name="wifi-outline" size={48} color={Colors.alertRed} style={{ opacity: 0.8 }} />
            <Text style={[styles.overlayTitle, { color: colors.text }]}>
              Link Disconnected
            </Text>
            <Text style={[styles.overlayText, { color: colors.subtext }]}>
              Cannot connect to telemetry channel. Verify hardware power and network settings.
            </Text>
            <Pressable
              onPress={handleReconnect}
              style={({ pressed }) => [styles.reconnectBtn, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Ionicons name="refresh" size={16} color="#0B1012" />
              <Text style={styles.reconnectText}>
                Retry Link
              </Text>
            </Pressable>
          </View>
        )}

        {/* Flash Overlay Border */}
        <Animated.View style={[styles.flashOverlay, { 
          borderColor: Colors.alertRed, 
          borderWidth: flashAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }),
          opacity: flashAnim
        }]} pointerEvents="none" />

        {/* Session Detection Counter HUD badge */}
        {sessionDetections > 0 && (
          <View style={[styles.counterBadge, { top: topPad + 76 }]}>
            <Text style={styles.counterText}>🐘 SESSION SIGHTINGS: {sessionDetections}</Text>
          </View>
        )}

        {/* Bottom Live Stats HUD Overlay */}
        {isLive && (
          <View style={styles.liveStatsOverlay}>
            <View style={styles.liveStatsLeft}>
              <View style={[styles.liveDotRing, { borderColor: `${Colors.primary}40` }]}>
                <View style={[styles.liveDotInner, { backgroundColor: Colors.primary }]} />
              </View>
              <Text style={styles.liveStatsText}>
                FEED ACTIVE · {fps} FPS
              </Text>
            </View>
            {latestAlert && (
              <View style={styles.liveStatsRight}>
                <Text style={styles.liveStatsConfidenceText}>
                  ACCURACY: {Math.round(latestAlert.confidence * 100)}%
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Header Overlay (HUD Glass style) */}
      <View style={[styles.headerOverlay, { paddingTop: topPad + 12 }]}>
        <Text style={styles.headerOverlayTitle}>Live Feed</Text>
        <StatusChip
          label={isLive ? 'LIVE' : 'LINK DOWN'}
          status={isLive ? 'success' : 'danger'}
        />
      </View>

      {/* Bottom Controls (HUD Floating Glass Panel) */}
      <View style={[styles.bottomBar, { paddingBottom: bottomPad + 80 }]}>
        <View style={styles.networkStatusRow}>
          <View style={styles.networkLabelCol}>
            <Text style={styles.networkTitle}>NODE ADDRESS</Text>
            <Text style={styles.urlText} numberOfLines={1}>
              ws://{piIp}:8765
            </Text>
          </View>
          {/* Signal Indicator */}
          <View style={styles.signalContainer}>
            <Text style={[styles.signalLabel, { color: isLive ? colors.subtext : Colors.alertRed }]}>
              {isLive ? 'SIGNAL' : 'NO LINK'}
            </Text>
            <View style={styles.signalBars}>
              <View style={[styles.signalBar, { height: 6, backgroundColor: signalBars >= 1 ? signalColor : 'rgba(255,255,255,0.1)' }]} />
              <View style={[styles.signalBar, { height: 9, backgroundColor: signalBars >= 2 ? signalColor : 'rgba(255,255,255,0.1)' }]} />
              <View style={[styles.signalBar, { height: 12, backgroundColor: signalBars >= 3 ? signalColor : 'rgba(255,255,255,0.1)' }]} />
            </View>
          </View>
        </View>

        <View style={styles.controlRow}>
          <Pressable
            onPress={isActive ? handleStop : handleStart}
            style={({ pressed }) => [
              styles.controlBtn,
              {
                backgroundColor: isActive ? Colors.alertRed : Colors.primary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons
              name={isActive ? 'stop' : 'play'}
              size={16}
              color="#0B1012"
            />
            <Text style={styles.controlBtnText}>
              {isActive ? 'Disconnect' : 'Connect'}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleReconnect}
            style={({ pressed }) => [
              styles.controlBtnSecondary,
              { borderColor: Colors.primary, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Ionicons name="refresh" size={16} color={Colors.primary} />
            <Text style={[styles.controlBtnSecondaryText, { color: Colors.primary }]}>
              Reset Stream
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#081014' },
  centerWrapper: { flex: 1 },
  streamContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#081014',
  },
  streamImage: { width: '100%', height: '100%' },
  flashOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
  },
  counterBadge: {
    position: 'absolute',
    left: 20,
    backgroundColor: 'rgba(255, 90, 90, 0.15)',
    borderColor: 'rgba(255, 90, 90, 0.3)',
    borderWidth: 1,
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.xs + 2,
    borderRadius: tokens.borderRadius.sm,
    zIndex: 15,
  },
  counterText: {
    color: Colors.alertRed,
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  liveStatsOverlay: {
    position: 'absolute',
    bottom: 210, // Elevate above controls
    left: 20,
    right: 20,
    backgroundColor: 'rgba(18, 29, 34, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: tokens.borderRadius.sm,
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  liveStatsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  liveDotRing: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  liveDotInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveStatsText: { color: '#FFF', fontFamily: 'Inter_600SemiBold', fontSize: 11, letterSpacing: 0.5 },
  liveStatsRight: {},
  liveStatsConfidenceText: { color: Colors.primary, fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 0.5 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#081014',
    gap: 16,
  },
  overlayTitle: { fontSize: 18, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
  overlayText: { fontSize: 12, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingHorizontal: 40, lineHeight: 18, opacity: 0.8 },
  reconnectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: tokens.spacing.xl,
    paddingVertical: tokens.spacing.md,
    borderRadius: tokens.borderRadius.md,
    marginTop: 8,
  },
  reconnectText: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: '#0B1012' },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: 'rgba(8, 16, 20, 0.75)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerTitle: { fontSize: 22, fontFamily: 'Inter_700Bold', letterSpacing: -0.8 },
  headerOverlayTitle: { fontSize: 18, fontFamily: 'Inter_700Bold', color: '#FFF', letterSpacing: -0.5 },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: 'rgba(8, 16, 20, 0.9)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    gap: 16,
  },
  networkStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  networkLabelCol: {
    gap: 2,
    flex: 1,
  },
  networkTitle: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#A7B5BA',
    letterSpacing: 0.5,
  },
  urlText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: '#FFF' },
  signalContainer: {
    alignItems: 'flex-end',
    gap: 4,
  },
  signalLabel: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.5,
  },
  signalBars: { flexDirection: 'row', gap: 3, alignItems: 'flex-end', height: 12 },
  signalBar: { width: 3.5, borderRadius: 2 },
  controlRow: { flexDirection: 'row', gap: 12 },
  controlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: tokens.spacing.md,
    borderRadius: tokens.borderRadius.md,
  },
  controlBtnText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#0B1012' },
  controlBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: tokens.spacing.md,
    borderRadius: tokens.borderRadius.md,
    borderWidth: 1,
  },
  controlBtnSecondaryText: { fontSize: 13, fontFamily: 'Inter_700Bold' },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  noConfigCard: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.spacing.xl * 1.5,
    gap: tokens.spacing.md,
  },
  noUrlIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.03)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noUrlTitle: { fontSize: 16, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
  noUrlSubtitle: { fontSize: 12, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingHorizontal: 20, lineHeight: 18, opacity: 0.7 },
  settingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: tokens.spacing.lg,
    paddingVertical: tokens.spacing.md,
    borderRadius: tokens.borderRadius.md,
    marginTop: 8,
  },
  settingsBtnText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#0B1012' },
});

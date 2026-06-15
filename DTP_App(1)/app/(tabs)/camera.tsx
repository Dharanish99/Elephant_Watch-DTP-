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
import Colors from '@/constants/colors';
import { useAlerts } from '@/context/AlertsContext';

export default function CameraScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const { settings, wsStatus, latestFrame, latestAlert, reconnectWs } = useAlerts();

  const [isActive, setIsActive] = useState(true);

  const piIp = settings.piIpAddress.trim() || null;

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

  useEffect(() => {
    if (latestAlert) {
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

  const signalColor = signalBars === 3 ? Colors.accent : signalBars === 2 ? Colors.amber : Colors.alertRed;

  if (!piIp) {
    return (
      <View style={[styles.container, { backgroundColor: '#0B1012' }]}>
        <View style={[styles.header, { paddingTop: topPad + 12 }]}>
          <Text style={[styles.headerTitle, { fontFamily: 'Inter_700Bold' }]}>
            Live Camera
          </Text>
        </View>
        <View style={styles.centerContent}>
          <View style={styles.noUrlIcon}>
            <Ionicons name="videocam-off" size={48} color="#3D5059" />
          </View>
          <Text style={[styles.noUrlTitle, { fontFamily: 'Inter_600SemiBold' }]}>
            Camera Not Configured
          </Text>
          <Text style={[styles.noUrlSubtitle, { fontFamily: 'Inter_400Regular' }]}>
            Set your Raspberry Pi IP address in Settings to view the live stream
          </Text>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push('/(tabs)/settings');
            }}
            style={({ pressed }) => [
              styles.settingsBtn,
              { opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Ionicons name="settings" size={18} color="#0B1012" />
            <Text style={[styles.settingsBtnText, { fontFamily: 'Inter_600SemiBold' }]}>
              Open Settings
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: '#0B1012' }]}>
      {/* Stream Area */}
      <View style={styles.streamContainer}>
        {isLive && latestFrame ? (
          <Image
            source={{ uri: `data:image/jpeg;base64,${latestFrame}` }}
            style={styles.streamImage}
            contentFit="contain"
            cachePolicy="no-cache"
          />
        ) : null}

        {isConnecting && (
          <View style={styles.overlay}>
            <ActivityIndicator size="large" color={Colors.accent} />
            <Text style={[styles.overlayText, { fontFamily: 'Inter_400Regular' }]}>
              Connecting to camera...
            </Text>
          </View>
        )}

        {hasError && (
          <View style={styles.overlay}>
            <Ionicons name="wifi-outline" size={48} color="#3D5059" />
            <Text style={[styles.overlayTitle, { fontFamily: 'Inter_600SemiBold' }]}>
              Stream Unavailable
            </Text>
            <Text style={[styles.overlayText, { fontFamily: 'Inter_400Regular' }]}>
              Cannot connect to camera
            </Text>
            <Pressable
              onPress={handleReconnect}
              style={({ pressed }) => [styles.reconnectBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Ionicons name="refresh" size={16} color="#0B1012" />
              <Text style={[styles.reconnectText, { fontFamily: 'Inter_600SemiBold' }]}>
                Reconnect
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

        {/* Top-left Detection Counter Badge */}
        {sessionDetections > 0 && (
          <View style={[styles.counterBadge, { top: topPad + 60 }]}>
            <Text style={styles.counterText}>🐘 ×{sessionDetections}</Text>
          </View>
        )}

        {/* Bottom Live Stats Overlay */}
        {isLive && (
          <View style={styles.liveStatsOverlay}>
            <Text style={styles.liveStatsText}>
              <Text style={{color: Colors.accent}}>● </Text>LIVE · {fps} FPS
            </Text>
            {latestAlert && (
              <Text style={styles.liveStatsConfidenceText}>
                Last: {Math.round(latestAlert.confidence * 100)}%
              </Text>
            )}
          </View>
        )}
      </View>

      {/* Header overlay */}
      <View style={[styles.headerOverlay, { paddingTop: topPad + 12 }]}>
        <Text style={[styles.headerTitle, { fontFamily: 'Inter_700Bold' }]}>Live Camera</Text>
        <View style={styles.liveRow}>
          <View
            style={[
              styles.liveDot,
              { backgroundColor: isLive ? Colors.accent : Colors.alertRed },
            ]}
          />
          <Text style={[styles.liveText, { fontFamily: 'Inter_600SemiBold' }]}>
            {isLive ? 'LIVE' : 'OFFLINE'}
          </Text>
        </View>
      </View>

      {/* Bottom Controls */}
      <View style={[styles.bottomBar, { paddingBottom: bottomPad + 60 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.urlText, { fontFamily: 'Inter_400Regular' }]} numberOfLines={1}>
            ws://{piIp}:8765
          </Text>
          {/* Signal Indicator */}
          <View style={{ flexDirection: 'row', gap: 2, alignItems: 'flex-end', height: 12 }}>
            <View style={[styles.signalBar, { height: 6, backgroundColor: signalBars >= 1 ? signalColor : '#3D5059' }]} />
            <View style={[styles.signalBar, { height: 9, backgroundColor: signalBars >= 2 ? signalColor : '#3D5059' }]} />
            <View style={[styles.signalBar, { height: 12, backgroundColor: signalBars >= 3 ? signalColor : '#3D5059' }]} />
          </View>
        </View>

        <View style={styles.controlRow}>
          <Pressable
            onPress={isActive ? handleStop : handleStart}
            style={({ pressed }) => [
              styles.controlBtn,
              {
                backgroundColor: isActive ? Colors.alertRed : Colors.accent,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons
              name={isActive ? 'stop' : 'play'}
              size={18}
              color="#fff"
            />
            <Text style={[styles.controlBtnText, { fontFamily: 'Inter_600SemiBold' }]}>
              {isActive ? 'Stop' : 'Start'}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleReconnect}
            style={({ pressed }) => [
              styles.controlBtnSecondary,
              { opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Ionicons name="refresh" size={18} color={Colors.accent} />
            <Text
              style={[
                styles.controlBtnSecondaryText,
                { fontFamily: 'Inter_600SemiBold', color: Colors.accent },
              ]}
            >
              Reconnect
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B1012' },
  streamContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  streamImage: { width: '100%', height: '100%' },
  flashOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
  },
  counterBadge: {
    position: 'absolute',
    left: 20,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    zIndex: 15,
  },
  counterText: {
    color: '#FFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },
  liveStatsOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  liveStatsText: { color: '#FFF', fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  liveStatsConfidenceText: { color: 'rgba(255,255,255,0.8)', fontFamily: 'Inter_500Medium', fontSize: 13 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0B1012',
    gap: 16,
  },
  overlayTitle: { fontSize: 18, color: '#EDF2F4' },
  overlayText: { fontSize: 14, color: '#6B8088', textAlign: 'center', paddingHorizontal: 40 },
  reconnectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  reconnectText: { fontSize: 15, color: '#0B1012' },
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
    backgroundColor: 'rgba(11,16,18,0.75)',
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerTitle: { fontSize: 22, color: '#EDF2F4' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontSize: 13, color: '#EDF2F4', letterSpacing: 1 },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: 'rgba(11,16,18,0.85)',
    gap: 12,
  },
  urlText: { fontSize: 12, color: '#6B8088' },
  signalBar: { width: 4, borderRadius: 2 },
  controlRow: { flexDirection: 'row', gap: 12 },
  controlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  controlBtnText: { fontSize: 15, color: '#fff' },
  controlBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  controlBtnSecondaryText: { fontSize: 15 },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 40,
  },
  noUrlIcon: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: '#161E21',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noUrlTitle: { fontSize: 20, color: '#EDF2F4', textAlign: 'center' },
  noUrlSubtitle: { fontSize: 14, color: '#6B8088', textAlign: 'center', lineHeight: 22 },
  settingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.accent,
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 8,
  },
  settingsBtnText: { fontSize: 15, color: '#0B1012' },
});

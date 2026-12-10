import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Switch,
  Alert,
  useColorScheme,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Colors, { tokens } from '@/constants/colors';
import { useAlerts } from '@/context/AlertsContext';
import { testVoice, stopSpeaking } from '@/services/ttsService';
import { normalizePiHost, type WsStatus } from '@/src/hooks/useElephantWebSocket';
import {
  ScreenContainer,
  GlassCard,
  StatusChip,
  SectionHeader,
} from '@/components/VisualComponents';

type Language = 'en' | 'hi' | 'ta';

const LANGUAGES: { code: Language; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिंदी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
];

function wsStatusColor(status: WsStatus): string {
  if (status === 'connected') return Colors.primary;
  if (status === 'connecting') return Colors.accent;
  return Colors.alertRed;
}

function wsStatusLabel(status: WsStatus): string {
  if (status === 'connected') return 'Connected';
  if (status === 'connecting') return 'Connecting...';
  if (status === 'error') return 'Link Error';
  return 'Disconnected';
}

function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      <View
        style={[
          styles.sectionContent,
          {
            backgroundColor: isDark ? 'rgba(23, 37, 43, 0.45)' : colors.card,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const {
    settings,
    voiceSettings,
    wsStatus,
    updateSettings,
    updateVoiceSettings,
    clearAlerts,
    isOnline,
    alerts,
  } = useAlerts();

  const [piIpInput, setPiIpInput] = useState(settings.piIpAddress || '');
  const [cameraUrlInput, setCameraUrlInput] = useState(settings.cameraUrl);
  const [isTesting, setIsTesting] = useState(false);

  useEffect(() => {
    setPiIpInput(settings.piIpAddress || '');
  }, [settings.piIpAddress]);

  useEffect(() => {
    setCameraUrlInput(settings.cameraUrl || '');
  }, [settings.cameraUrl]);

  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom;

  const handleSavePiIp = useCallback(() => {
    const normalized = normalizePiHost(piIpInput) ?? '';
    setPiIpInput(normalized);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateSettings({ piIpAddress: normalized });
  }, [piIpInput, updateSettings]);

  const handleSaveCameraUrl = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateSettings({ cameraUrl: cameraUrlInput });
  }, [cameraUrlInput, updateSettings]);

  const handleToggleNotifications = useCallback(
    (value: boolean) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      updateSettings({ notificationsEnabled: value });
    },
    [updateSettings],
  );

  const handleToggleVoice = useCallback(
    (value: boolean) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (!value) stopSpeaking();
      updateVoiceSettings({ enabled: value });
    },
    [updateVoiceSettings],
  );

  const handleSelectLanguage = useCallback(
    (code: Language) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      updateVoiceSettings({ language: code });
    },
    [updateVoiceSettings],
  );

  const handleTestVoice = useCallback(async () => {
    setIsTesting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await testVoice(voiceSettings.language);
    setTimeout(() => setIsTesting(false), 2000);
  }, [voiceSettings.language]);

  const handleClearHistory = useCallback(() => {
    Alert.alert(
      'Clear Alert History',
      `This will permanently delete all ${alerts.length} detection records. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            clearAlerts();
          },
        },
      ],
    );
  }, [alerts.length, clearAlerts]);

  const statusDotColor = wsStatusColor(wsStatus);

  return (
    <ScreenContainer>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + 16, paddingBottom: bottomPad + 110 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: colors.text }]}>
          Settings
        </Text>

        {/* Status Card */}
        <GlassCard style={styles.statusCard}>
          <View style={styles.statusLeft}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOnline ? Colors.primary : Colors.alertRed },
              ]}
            />
            <View>
              <Text style={[styles.statusTitle, { color: colors.text }]}>
                Hardware System {isOnline ? 'Active' : 'Link Offline'}
              </Text>
              <Text style={[styles.statusSub, { color: colors.subtext }]}>
                {isOnline ? `${alerts.length} operational logs synced` : 'Verify network and sensor configurations'}
              </Text>
            </View>
          </View>
          <StatusChip
            label={isOnline ? 'Online' : 'Offline'}
            status={isOnline ? 'success' : 'danger'}
          />
        </GlassCard>

        {/* Raspberry Pi Connection */}
        <SettingsSection title="Pi Telemetry Address">
          <View style={styles.cameraInputContainer}>
            <View style={styles.cameraInputHeader}>
              <View style={[styles.rowIcon, { backgroundColor: 'rgba(36, 195, 106, 0.1)' }]}>
                <Ionicons name="hardware-chip" size={16} color={Colors.primary} />
              </View>
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                Raspberry Pi IP Address
              </Text>
            </View>
            <TextInput
              value={piIpInput}
              onChangeText={setPiIpInput}
              placeholder="Pi IP Address (e.g. 192.168.1.100)"
              placeholderTextColor={colors.subtext}
              style={[
                styles.urlInput,
                {
                  color: colors.text,
                  backgroundColor: isDark ? 'rgba(8, 16, 20, 0.6)' : '#EEF3F5',
                  borderColor: colors.cardBorder,
                },
              ]}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <Pressable
              onPress={handleSavePiIp}
              style={({ pressed }) => [
                styles.saveBtn,
                { backgroundColor: Colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Ionicons name="checkmark" size={16} color="#0B1012" />
              <Text style={styles.saveBtnText}>
                Save Telemetry IP
              </Text>
            </Pressable>

            {/* Live WS status indicator */}
            <View style={styles.wsStatusRow}>
              <View
                style={[styles.wsStatusDot, { backgroundColor: statusDotColor }]}
              />
              <Text
                style={[
                  styles.wsStatusText,
                  { color: statusDotColor, fontFamily: 'Inter_700Bold' },
                ]}
              >
                STATUS: {wsStatusLabel(wsStatus).toUpperCase()}
              </Text>
            </View>
          </View>
        </SettingsSection>

        {/* Camera Configuration */}
        <SettingsSection title="Surveillance Stream">
          <View style={styles.cameraInputContainer}>
            <View style={styles.cameraInputHeader}>
              <View style={[styles.rowIcon, { backgroundColor: 'rgba(36, 195, 106, 0.1)' }]}>
                <Ionicons name="videocam" size={16} color={Colors.primary} />
              </View>
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                Raspberry Pi Camera Stream URL
              </Text>
            </View>
            <TextInput
              value={cameraUrlInput}
              onChangeText={setCameraUrlInput}
              placeholder="http://192.168.1.100:5000"
              placeholderTextColor={colors.subtext}
              style={[
                styles.urlInput,
                {
                  color: colors.text,
                  backgroundColor: isDark ? 'rgba(8, 16, 20, 0.6)' : '#EEF3F5',
                  borderColor: colors.cardBorder,
                },
              ]}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <Pressable
              onPress={handleSaveCameraUrl}
              style={({ pressed }) => [
                styles.saveBtn,
                { backgroundColor: Colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Ionicons name="checkmark" size={16} color="#0B1012" />
              <Text style={styles.saveBtnText}>
                Save Stream URL
              </Text>
            </Pressable>
          </View>
        </SettingsSection>

        {/* Notifications */}
        <SettingsSection title="System Alerts">
          <View style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: 'rgba(247, 181, 56, 0.1)' }]}>
              <Ionicons name="notifications" size={16} color={Colors.accent} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.text, flex: 1 }]}>
              Push Notifications
            </Text>
            <Switch
              value={settings.notificationsEnabled}
              onValueChange={handleToggleNotifications}
              trackColor={{ false: colors.cardBorder, true: Colors.primary }}
              thumbColor="#ffffff"
            />
          </View>
        </SettingsSection>

        {/* Voice Alerts */}
        <SettingsSection title="Synthesized Voice Output">
          {/* Toggle */}
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
            ]}
          >
            <View style={[styles.rowIcon, { backgroundColor: 'rgba(36, 195, 106, 0.1)' }]}>
              <Ionicons name="volume-high" size={16} color={Colors.primary} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.text, flex: 1 }]}>
              Tactical Voice Alerts
            </Text>
            <Switch
              value={voiceSettings.enabled}
              onValueChange={handleToggleVoice}
              trackColor={{ false: colors.cardBorder, true: Colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          {/* Language Selection */}
          <View style={styles.languageContainer}>
            <Text style={[styles.languageTitle, { color: colors.subtext }]}>
              Broadcast Language
            </Text>
            <View style={styles.languageRow}>
              {LANGUAGES.map((lang) => {
                const isSelected = voiceSettings.language === lang.code;
                return (
                  <Pressable
                    key={lang.code}
                    onPress={() => handleSelectLanguage(lang.code)}
                    style={({ pressed }) => [
                      styles.langOption,
                      {
                        backgroundColor: isSelected
                          ? Colors.primary
                          : isDark
                            ? 'rgba(8, 16, 20, 0.4)'
                            : '#EEF3F5',
                        borderColor: isSelected
                          ? Colors.primary
                          : colors.cardBorder,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.langLabel,
                        {
                          color: isSelected ? '#0B1012' : colors.text,
                          fontFamily: isSelected ? 'Inter_700Bold' : 'Inter_500Medium',
                        },
                      ]}
                    >
                      {lang.label}
                    </Text>
                    <Text
                      style={[
                        styles.langNative,
                        {
                          color: isSelected
                            ? 'rgba(11,16,18,0.7)'
                            : colors.subtext,
                        },
                      ]}
                    >
                      {lang.native}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Test Button */}
          <View
            style={[
              styles.testContainer,
              { borderTopWidth: 1, borderTopColor: colors.cardBorder },
            ]}
          >
            <Pressable
              onPress={handleTestVoice}
              disabled={isTesting}
              style={({ pressed }) => [
                styles.testBtn,
                {
                  backgroundColor: isDark ? 'rgba(8, 16, 20, 0.4)' : '#EEF3F5',
                  borderColor: Colors.primary,
                  opacity: isTesting || pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons
                name={isTesting ? 'volume-high' : 'play-circle'}
                size={18}
                color={Colors.primary}
              />
              <Text style={[styles.testBtnText, { color: Colors.primary }]}>
                {isTesting ? 'Synthesizing...' : 'Broadcast Test Speech'}
              </Text>
            </Pressable>
          </View>

          {/* Info note */}
          <View style={[styles.infoNote, { borderTopWidth: 1, borderTopColor: colors.cardBorder }]}>
            <Ionicons name="information-circle-outline" size={14} color={colors.subtext} />
            <Text style={[styles.infoText, { color: colors.subtext }]}>
              Telemetry audio reports are auto-throttled to avoid redundant alerts.
            </Text>
          </View>
        </SettingsSection>

        {/* Data */}
        <SettingsSection title="System Database">
          <View style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: 'rgba(36, 195, 106, 0.1)' }]}>
              <Ionicons name="server" size={16} color={Colors.primary} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.text, flex: 1 }]}>
              Alert Archives
            </Text>
            <Text style={[styles.valueText, { color: colors.subtext, fontFamily: 'Inter_600SemiBold' }]}>
              {alerts.length} records
            </Text>
          </View>
        </SettingsSection>

        {/* Danger Zone */}
        <SettingsSection title="Data Resets">
          <Pressable
            onPress={handleClearHistory}
            style={({ pressed }) => [
              styles.dangerRow,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <View style={[styles.rowIcon, { backgroundColor: 'rgba(255, 90, 90, 0.1)' }]}>
              <Ionicons name="trash" size={16} color={Colors.alertRed} />
            </View>
            <Text style={[styles.dangerLabel, { color: Colors.alertRed }]}>
              Clear Telemetry Archive
            </Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.alertRed} />
          </Pressable>
        </SettingsSection>

        <View style={styles.appInfo}>
          <Text style={[styles.appInfoText, { color: colors.subtext }]}>
            ElephantWatch Command v1.0.0
          </Text>
          <Text style={[styles.appInfoText, { color: colors.subtext }]}>
            Enterprise Sensor Grid Integration
          </Text>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  title: { fontSize: 22, fontFamily: 'Inter_700Bold', letterSpacing: -0.8, marginBottom: 20 },
  statusCard: {
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  statusLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  statusSub: { fontSize: 11, marginTop: 2, fontFamily: 'Inter_400Regular' },
  section: { marginBottom: 24 },
  sectionContent: { borderRadius: tokens.borderRadius.lg, borderWidth: 1, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: tokens.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  valueText: { fontSize: 13 },
  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  dangerLabel: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  cameraInputContainer: { padding: 16, gap: 12 },
  cameraInputHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  urlInput: {
    borderRadius: tokens.borderRadius.sm,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: tokens.borderRadius.sm,
  },
  saveBtnText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#0B1012' },
  wsStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wsStatusDot: { width: 6, height: 6, borderRadius: 3 },
  wsStatusText: { fontSize: 11, letterSpacing: 0.5 },
  languageContainer: { padding: 16, gap: 10 },
  languageTitle: { fontSize: 10, letterSpacing: 0.5, fontFamily: 'Inter_700Bold' },
  languageRow: { flexDirection: 'row', gap: 8 },
  langOption: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: tokens.borderRadius.sm,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  langLabel: { fontSize: 13 },
  langNative: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  testContainer: { padding: 16 },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: tokens.borderRadius.sm,
    borderWidth: 1,
  },
  testBtnText: { fontSize: 13, fontFamily: 'Inter_700Bold' },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  infoText: { fontSize: 11, flex: 1, lineHeight: 16, fontFamily: 'Inter_400Regular' },
  appInfo: { alignItems: 'center', gap: 4, marginTop: 8 },
  appInfoText: { fontSize: 11, fontFamily: 'Inter_400Regular' },
});

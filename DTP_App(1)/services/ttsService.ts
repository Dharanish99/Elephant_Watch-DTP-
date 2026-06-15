import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

export type SeverityType = 'CRITICAL' | 'WARNING' | 'CAUTION';

const MESSAGES: Record<string, (confidence: number, count: number, severity: SeverityType) => string> = {
  en: (confidence, count, severity) => {
    const percent = Math.round(confidence * 100);
    if (severity === 'CRITICAL') {
      return `Critical alert! Elephant detected at ${percent} percent confidence. ${count} elephant spotted.`;
    }
    if (severity === 'WARNING') {
      return `Warning! Elephant detected at ${percent} percent confidence.`;
    }
    return `Caution. Elephant detected at ${percent} percent confidence.`;
  },
  hi: (confidence, count, severity) => {
    const percent = Math.round(confidence * 100);
    if (severity === 'CRITICAL') {
      return `खतरा! हाथी दिखा, ${percent} प्रतिशत निश्चित।`;
    }
    if (severity === 'WARNING') {
      return `चेतावनी! हाथी दिखा, ${percent} प्रतिशत निश्चित।`;
    }
    return `सावधान। हाथी दिखा, ${percent} प्रतिशत निश्चित।`;
  },
  ta: (confidence, count, severity) => {
    const percent = Math.round(confidence * 100);
    if (severity === 'CRITICAL') {
      return `அபாயம்! யானை கண்டறியப்பட்டது, ${percent} சதவீதம்.`;
    }
    if (severity === 'WARNING') {
      return `எச்சரிக்கை! யானை கண்டறியப்பட்டது.`;
    }
    return `கவனம். யானை கண்டறியப்பட்டது.`;
  },
};

const LANG_CODES: Record<string, string> = {
  en: 'en-US',
  hi: 'hi-IN',
  ta: 'ta-IN',
};

export function speakAlert(
  confidence: number,
  count: number,
  severity: SeverityType,
  language: 'en' | 'hi' | 'ta',
): void {
  const messageFn = MESSAGES[language] ?? MESSAGES.en;
  const text = messageFn(confidence, count, severity);
  const langCode = LANG_CODES[language] ?? 'en-US';

  Speech.speak(text, {
    language: langCode,
    rate: Platform.OS === 'android' ? 0.9 : 0.85,
    pitch: 1.0,
    onError: () => {
      // Fallback to English if language not available
      if (language !== 'en') {
        Speech.speak(MESSAGES.en(confidence, count, severity), {
          language: 'en-US',
          rate: 0.85,
        });
      }
    },
  });
}

export async function testVoice(language: 'en' | 'hi' | 'ta'): Promise<void> {
  const TEST_MESSAGES: Record<string, string> = {
    en: 'Voice alert test. English language selected.',
    hi: 'आवाज़ अलर्ट परीक्षण। हिंदी भाषा चुनी गई है।',
    ta: 'குரல் எச்சரிக்கை சோதனை. தமிழ் மொழி தேர்ந்தெடுக்கப்பட்டது.',
  };
  const langCode = LANG_CODES[language] ?? 'en-US';

  Speech.stop();
  Speech.speak(TEST_MESSAGES[language] ?? TEST_MESSAGES.en, {
    language: langCode,
    rate: 0.85,
    onError: () => {
      Speech.speak(TEST_MESSAGES.en, { language: 'en-US', rate: 0.85 });
    },
  });
}

export function stopSpeaking(): void {
  Speech.stop();
}

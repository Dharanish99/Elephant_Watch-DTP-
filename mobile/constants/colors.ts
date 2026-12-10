const primary = '#24C36A'; // Forest Green
const secondary = '#10B981'; // Emerald
const accent = '#F7B538'; // Wildlife Amber
const alertRed = '#FF5A5A'; // Alert Red
const severityWarning = '#FF8A3D'; // Warning Orange

export const tokens = {
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  borderRadius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    round: 9999,
  },
  elevation: {
    low: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
      elevation: 2,
    },
    medium: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 6,
    },
    high: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.4,
      shadowRadius: 20,
      elevation: 12,
    },
  },
  typography: {
    heading: {
      fontSize: 28,
      fontFamily: 'Inter_700Bold',
      letterSpacing: -0.5,
    },
    subheading: {
      fontSize: 18,
      fontFamily: 'Inter_600SemiBold',
      letterSpacing: -0.2,
    },
    body: {
      fontSize: 14,
      fontFamily: 'Inter_400Regular',
      lineHeight: 20,
    },
    caption: {
      fontSize: 12,
      fontFamily: 'Inter_500Medium',
      letterSpacing: 0.5,
    },
  },
};

const darkColors = {
  background: '#081014',
  surface: '#121D22',
  card: '#17252B',
  cardBorder: 'rgba(255, 255, 255, 0.08)',
  text: '#FFFFFF',
  subtext: '#A7B5BA',
  tint: primary,
  tabIconDefault: '#3D5059',
  tabIconSelected: primary,
};

const lightColors = {
  background: '#EEF3F5',
  surface: '#F8FAFB',
  card: '#FFFFFF',
  cardBorder: '#D5E0E4',
  text: '#0B1012',
  subtext: '#4A6068',
  tint: '#1A9B52',
  tabIconDefault: '#8B9BA0',
  tabIconSelected: '#1A9B52',
};

export default {
  primary,
  secondary,
  accent,
  alertRed,
  amber: accent,
  severityWarning,
  tokens,
  dark: darkColors,
  light: lightColors,
};

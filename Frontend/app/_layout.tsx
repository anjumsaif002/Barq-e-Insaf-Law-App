import '../constants/i18n';
import { Platform, View, StyleSheet } from 'react-native';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import AIChatFloatingButton from '../components/AIChatFloatingButton';
import LanguageFloatingButton from '../components/LanguageFloatingButton';
import { ThemeProvider as AppThemeProvider, useAppTheme } from '../context/ThemeContext';
import { AlertProvider } from '../context/AlertContext';
import { LanguageModalProvider } from '../context/LanguageModalContext';

// Ensure global web viewport containment & graceful chunk reload on web
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const viewportMeta = document.querySelector('meta[name="viewport"]');
  if (viewportMeta) {
    viewportMeta.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover'
    );
  }

  const styleId = 'barq-global-web-lock';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `
      html, body {
        width: 100% !important;
        max-width: 100vw !important;
        overflow-x: hidden !important;
        margin: 0 !important;
        padding: 0 !important;
        background-color: #0A0402 !important;
        touch-action: pan-y !important;
      }
      #root {
        width: 100% !important;
        max-width: 100vw !important;
        overflow-x: hidden !important;
        background-color: #0A0402 !important;
      }
    `;
    document.head.appendChild(style);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('error', (event) => {
      if (
        event?.message &&
        (event.message.includes('Loading chunk') ||
          event.message.includes('failed to fetch') ||
          event.message.includes('dynamically imported module'))
      ) {
        window.location.reload();
      }
    });
  }
}

function NavigationRoot() {
  const { isDark } = useAppTheme();

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        {/* Core Startup Screens */}
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="SplashScreen" options={{ headerShown: false }} />
        <Stack.Screen name="StartScreen" options={{ headerShown: false }} />
        <Stack.Screen name="OnboardingScreen" options={{ headerShown: false }} />
        <Stack.Screen name="LandingScreen" options={{ headerShown: false }} />
        <Stack.Screen name="RoleSelectScreen" options={{ headerShown: false }} />
        <Stack.Screen name="LoginScreen" options={{ headerShown: false }} />
        <Stack.Screen name="TermsScreen" options={{ headerShown: false }} />
        
        {/* Route Group Folders */}
        <Stack.Screen name="(Admin)" options={{ headerShown: false }} />
        <Stack.Screen name="(lawyer)" options={{ headerShown: false }} />
        <Stack.Screen name="(citizen)" options={{ headerShown: false }} />
        <Stack.Screen name="(ngo)" options={{ headerShown: false }} />
        <Stack.Screen name="(media)" options={{ headerShown: false }} />
        <Stack.Screen name="KTNNewsInfo" options={{ headerShown: false }} />
        <Stack.Screen name="NCHDInfo" options={{ headerShown: false }} />
      </Stack>

      <StatusBar style={isDark ? 'light' : 'dark'} />
      
      {/* Moveable Draggable AI Chatbot Button on Screens */}
      <AIChatFloatingButton />

      {/* Barq-e-Insaf Floating Language Switcher Pill (English / اردو / سنڌي) */}
      <LanguageFloatingButton />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AlertProvider>
          <LanguageModalProvider>
            <View style={styles.appContainer}>
              <NavigationRoot />
            </View>
          </LanguageModalProvider>
        </AlertProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
  },
});
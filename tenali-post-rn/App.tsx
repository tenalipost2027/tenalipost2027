import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { AppColors, AppFonts } from './src/core/theme';
import { AppProviders } from './src/providers/AppProviders';

import { SplashScreen } from './src/features/splash/SplashScreen';
import { LoginScreen } from './src/features/auth/LoginScreen';
import { ProfileCompletionScreen } from './src/features/profile/ProfileCompletionScreen';
import { MainNavScreen } from './src/features/navigation/MainNavScreen';
import { MaintenanceScreen } from './src/features/maintenance/MaintenanceScreen';
import { PrivacyScreen } from './src/features/profile/PrivacyScreen';
import { DeleteAccountScreen } from './src/features/profile/DeleteAccountScreen';
import { ProfileScreen } from './src/features/profile/ProfileScreen';
import { NotificationsScreen } from './src/features/notifications/NotificationsScreen';
import { ChapterListScreen } from './src/features/mcq/ChapterListScreen';
import { McqPracticeScreen } from './src/features/mcq/McqPracticeScreen';
import { LiveTestRunnerScreen } from './src/features/live_tests/LiveTestRunnerScreen';
import { LiveTestResultScreen } from './src/features/live_tests/LiveTestResultScreen';
import { ProtectedPdfViewerScreen } from './src/features/notes/ProtectedPdfViewerScreen';
import { VideoPlayerScreen } from './src/features/videos/VideoPlayerScreen';

import { withAuthGuard } from './src/shared/AuthGuard';

const GuardedProfileCompletion = withAuthGuard(ProfileCompletionScreen);
const GuardedMainNav = withAuthGuard(MainNavScreen);
const GuardedProfile = withAuthGuard(ProfileScreen);
const GuardedDeleteAccount = withAuthGuard(DeleteAccountScreen);
const GuardedNotifications = withAuthGuard(NotificationsScreen);
const GuardedChapterList = withAuthGuard(ChapterListScreen);
const GuardedMcqPractice = withAuthGuard(McqPracticeScreen);
const GuardedLiveTestRunner = withAuthGuard(LiveTestRunnerScreen);
const GuardedLiveTestResult = withAuthGuard(LiveTestResultScreen);
const GuardedProtectedPdfViewer = withAuthGuard(ProtectedPdfViewerScreen);
const GuardedVideoPlayer = withAuthGuard(VideoPlayerScreen);


const Stack = createNativeStackNavigator();

const AppNavTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: AppColors.bgWarm,
  },
  fonts: {
    regular: { fontFamily: Platform.OS === 'web' ? 'Inter' : AppFonts.regular, fontWeight: '400' as const },
    medium: { fontFamily: Platform.OS === 'web' ? 'Inter' : AppFonts.medium, fontWeight: '500' as const },
    bold: { fontFamily: Platform.OS === 'web' ? 'Inter' : AppFonts.semiBold, fontWeight: '600' as const },
    heavy: { fontFamily: Platform.OS === 'web' ? 'Inter' : AppFonts.semiBold, fontWeight: '600' as const },
  },
};

function applyGlobalFont() {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const styleId = 'tenali-inter-font-face';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        @font-face { font-family: 'Inter'; src: url(${Inter_400Regular}) format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }
        @font-face { font-family: 'Inter'; src: url(${Inter_500Medium}) format('truetype'); font-weight: 500; font-style: normal; font-display: swap; }
        @font-face { font-family: 'Inter'; src: url(${Inter_600SemiBold}) format('truetype'); font-weight: 600; font-style: normal; font-display: swap; }
        @font-face { font-family: 'Inter'; src: url(${Inter_600SemiBold}) format('truetype'); font-weight: 700; font-style: normal; font-display: swap; }
        @font-face { font-family: 'Inter'; src: url(${Inter_600SemiBold}) format('truetype'); font-weight: 800; font-style: normal; font-display: swap; }
        @font-face { font-family: 'Inter'; src: url(${Inter_600SemiBold}) format('truetype'); font-weight: 900; font-style: normal; font-display: swap; }
        body, input, textarea, button {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
          font-synthesis-weight: none;
        }
      `;
      document.head.appendChild(style);
    }
  }

  const defaultFamily =
    Platform.OS === 'web'
      ? "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      : AppFonts.regular;

  const textAny = Text as any;
  if (!textAny.defaultProps?.__tenaliFontApplied) {
    textAny.defaultProps = {
      ...(textAny.defaultProps || {}),
      __tenaliFontApplied: true,
      style: [{ fontFamily: defaultFamily }, textAny.defaultProps?.style],
    };
  }
  const inputAny = TextInput as any;
  if (!inputAny.defaultProps?.__tenaliFontApplied) {
    inputAny.defaultProps = {
      ...(inputAny.defaultProps || {}),
      __tenaliFontApplied: true,
      style: [{ fontFamily: defaultFamily }, inputAny.defaultProps?.style],
    };
  }
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || String(error) };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View
          style={{
            flex: 1,
            backgroundColor: AppColors.bgWarm,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            gap: 10,
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: '700', color: AppColors.primaryNavy }}>
            Something went wrong
          </Text>
          <Text style={{ fontSize: 13, color: AppColors.textSecondary, textAlign: 'center' }}>
            {this.state.message}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      let adminPending = false;
      try {
        const ts = Number(window.localStorage.getItem('tenali_admin_oauth_pending') || '0');
        adminPending = ts > 0 && Date.now() - ts < 3 * 60 * 1000;
      } catch {}
      if (isLocal && window.location.pathname === '/' && hash.includes('id_token=') && (!window.opener || adminPending)) {
        if (!window.opener) {
          window.location.replace('/admin.html' + window.location.search + hash);
          return;
        }
      }
    }
    if (fontsLoaded || fontError) {
      try {
        applyGlobalFont();
      } catch {
        // Ignore font defaultProps warning on newer runtimes
      }
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: AppColors.bgWarm,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator size="large" color={AppColors.primaryNavy} />
      </View>
    );
  }

  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
      <AppProviders>
        <NavigationContainer theme={AppNavTheme}>
          <StatusBar style="dark" />
          <Stack.Navigator
            initialRouteName="Splash"
            screenOptions={{ headerShown: false }}
          >
            <Stack.Screen name="Splash" component={SplashScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="ProfileCompletion" component={GuardedProfileCompletion} />
            <Stack.Screen name="MainNav" component={GuardedMainNav} />
            <Stack.Screen name="Maintenance" component={MaintenanceScreen} />
            <Stack.Screen name="Profile" component={GuardedProfile} />
            <Stack.Screen name="Privacy" component={PrivacyScreen} />
            <Stack.Screen name="DeleteAccount" component={GuardedDeleteAccount} />
            <Stack.Screen name="Notifications" component={GuardedNotifications} />
            <Stack.Screen name="ChapterList" component={GuardedChapterList} />
            <Stack.Screen name="McqPractice" component={GuardedMcqPractice} />
            <Stack.Screen name="LiveTestRunner" component={GuardedLiveTestRunner} />
            <Stack.Screen name="LiveTestResult" component={GuardedLiveTestResult} />
            <Stack.Screen name="ProtectedPdfViewer" component={GuardedProtectedPdfViewer} />
            <Stack.Screen name="VideoPlayer" component={GuardedVideoPlayer} />

          </Stack.Navigator>
        </NavigationContainer>
      </AppProviders>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}

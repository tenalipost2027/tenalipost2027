import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { AppColors } from '../../core/theme';
import { AppConstants } from '../../core/constants';
import { useAuth } from '../../providers/AuthContext';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { SupabaseService } from '../../services/supabaseService';
import { AuthService } from '../../services/authService';
import { isProfileComplete } from '../../models';

const SPLASH_BG = require('../../../assets/images/splash_bg.jpg');
const LOGO_IMG = require('../../../assets/images/tenali_post_logo.png');

// Set to true to re-enable the splash screen
export const ENABLE_SPLASH_SCREEN = false;

const SPLASH_DURATION_MS = 4000;
const PROGRESS_TRACK_WIDTH = 240;

export const SplashScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const { restoreSession, isAuthenticated, needsProfileCompletion } = useAuth();
  const { loadPublicSettings } = useLmsAdmin();

  const introAnim = useRef(new Animated.Value(0)).current;
  const bgScaleAnim = useRef(new Animated.Value(1.04)).current;
  const progressAnim = useRef(new Animated.Value(-PROGRESS_TRACK_WIDTH)).current;

  const isCompact = width < 400;

  useEffect(() => {
    if (!ENABLE_SPLASH_SCREEN) return;
    Animated.parallel([
      Animated.timing(introAnim, {
        toValue: 1,
        duration: 650,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(bgScaleAnim, {
        toValue: 1,
        duration: SPLASH_DURATION_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(progressAnim, {
        toValue: 0,
        duration: SPLASH_DURATION_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ]).start();
  }, [introAnim, bgScaleAnim, progressAnim]);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const minDelay = ENABLE_SPLASH_SCREEN
        ? new Promise<void>((r) => setTimeout(r, SPLASH_DURATION_MS))
        : Promise.resolve();
      const maxWait = new Promise<void>((r) => setTimeout(r, SPLASH_DURATION_MS));
      const initWork = (async () => {
        try {
          await SupabaseService.initialize();
          await Promise.all([restoreSession(), loadPublicSettings()]);
        } catch {
          // Continue after splash timer if offline or slow network
        }
      })();

      await Promise.all([minDelay, Promise.race([initWork, maxWait])]);
      if (!mounted) return;

      const authed = AuthService.isAuthenticated;
      const needsCompletion = authed && !isProfileComplete(AuthService.currentUser);
      if (authed) {
        if (
          Platform.OS === 'web' &&
          typeof window !== 'undefined' &&
          (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
          (AuthService.isAdmin || AuthService.isAuthorizedAdminEmail(AuthService.currentUser?.email))
        ) {
          window.location.replace('/admin.html');
          return;
        }
        if (needsCompletion) {
          navigation.reset({ index: 0, routes: [{ name: 'ProfileCompletion' }] });
        } else {
          navigation.reset({ index: 0, routes: [{ name: 'MainNav' }] });
        }
      } else {
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, []);

  const brandTranslateY = introAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });

  if (!ENABLE_SPLASH_SCREEN) {
    return <View style={{ flex: 1, backgroundColor: AppColors.bgWarm }} />;
  }

  return (
    <View style={styles.root}>
      <Animated.Image
        source={SPLASH_BG}
        resizeMode="cover"
        style={[styles.bgImage, { transform: [{ scale: bgScaleAnim }] }]}
      />

      <LinearGradient
        colors={['rgba(7, 17, 42, 0.08)', 'rgba(7, 17, 42, 0.4)', 'rgba(7, 17, 42, 0.94)']}
        locations={[0, 0.58, 0.88]}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View
        style={[
          styles.bottomOverlay,
          {
            opacity: introAnim,
            transform: [{ translateY: brandTranslateY }],
          },
        ]}
      >
        <View style={styles.brandRow}>
          <View style={[styles.logoBadge, isCompact && styles.logoBadgeCompact]}>
            <Image
              source={LOGO_IMG}
              style={isCompact ? styles.logoImgCompact : styles.logoImg}
              resizeMode="contain"
            />
          </View>
          <View style={styles.brandTextWrap}>
            <Text style={[styles.brandTitle, isCompact && styles.brandTitleCompact]}>
              {AppConstants.appName}
            </Text>
            <Text style={styles.brandSubtitle}>{AppConstants.appSubtext}</Text>
          </View>
        </View>

        <View style={styles.loadingWrap}>
          <View style={styles.progressTrack}>
            <Animated.View
              style={[
                styles.progressFill,
                { transform: [{ translateX: progressAnim }] },
              ]}
            />
          </View>
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={AppColors.goldBorder} />
            <Text style={styles.loadingText}>Loading TENALI POST Portal...</Text>
          </View>
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#07112A',
    justifyContent: 'flex-end',
  },
  bgImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  bottomOverlay: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 34,
    paddingTop: 16,
    gap: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  logoBadge: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: AppColors.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadgeCompact: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  logoImg: {
    width: 42,
    height: 42,
  },
  logoImgCompact: {
    width: 36,
    height: 36,
  },
  brandTextWrap: {
    alignItems: 'flex-start',
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  brandTitleCompact: {
    fontSize: 22,
  },
  brandSubtitle: {
    color: AppColors.goldGradientStart,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  loadingWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  progressTrack: {
    width: PROGRESS_TRACK_WIDTH,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
  },
  progressFill: {
    width: PROGRESS_TRACK_WIDTH,
    height: '100%',
    borderRadius: 2,
    backgroundColor: AppColors.goldBorder,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    color: AppColors.goldGradientStart,
    fontSize: 12,
    fontWeight: '500',
  },
});

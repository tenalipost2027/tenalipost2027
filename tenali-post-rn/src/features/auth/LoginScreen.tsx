import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import * as Crypto from 'expo-crypto';
import * as Google from 'expo-auth-session/providers/google';
import { makeRedirectUri } from 'expo-auth-session';
import { AppColors, AppStyles } from '../../core/theme';
import { AppConstants } from '../../core/constants';
import { LogoHeader } from '../../shared/LogoHeader';
import { useAuth } from '../../providers/AuthContext';
import { isProfileComplete } from '../../models';
import { AuthService } from '../../services/authService';
import { AdminSignInLayout } from './AdminSignInLayout';

WebBrowser.maybeCompleteAuthSession();

export const LoginScreen: React.FC<{ adminPortal?: boolean }> = ({ adminPortal = false }) => {
  const navigation = useNavigation<any>();
  const {
    signInWithPassword,
    signUp,
    completeGoogleSignIn,
    isLoading,
    errorMessage,
    clearError,
  } = useAuth();

  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleDisabled, setGoogleDisabled] = useState(false);

  useEffect(() => {
    const { supabaseUrl, supabaseAnonKey } = AppConstants;
    if (!supabaseUrl || !supabaseAnonKey) return;
    const controller = new AbortController();
    const checkProvider = async () => {
      try {
        const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: supabaseAnonKey },
          signal: controller.signal,
        });
        if (!response.ok) return;
        const settings = await response.json();
        if (!controller.signal.aborted) setGoogleDisabled(settings.external?.google === false);
      } catch {
        // A failed settings request alone should not block sign-in.
      }
    };
    void checkProvider();
    if (Platform.OS === 'web') window.addEventListener('focus', checkProvider);
    return () => {
      controller.abort();
      if (Platform.OS === 'web') window.removeEventListener('focus', checkProvider);
    };
  }, []);

  const hasGoogleConfig =
    Platform.OS === 'android'
      ? Boolean(AppConstants.googleAndroidClientId)
      : Platform.OS === 'ios'
      ? Boolean(AppConstants.googleIosClientId)
      : Boolean(AppConstants.googleWebClientId);

  // Prepare before the tap so the browser can open the popup synchronously.
  const [nonce, setNonce] = useState<{ raw: string; hash: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || !hasGoogleConfig) return;
    let active = true;
    const prepare = async () => {
      const raw = Crypto.randomUUID();
      const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
      if (active) setNonce({ raw, hash });
    };
    prepare().catch(() => {
      if (active) setLocalError('Google sign-in requires a secure browser connection.');
    });
    return () => { active = false; };
  }, [attempt, hasGoogleConfig]);

  const renewNonce = () => {
    if (Platform.OS !== 'web') return;
    setNonce(null);
    setAttempt(previous => previous + 1);
  };

  const [googleRequest, googleResponse, promptGoogleAsync] = Google.useIdTokenAuthRequest({
    redirectUri: Platform.OS === 'web'
      ? (adminPortal ? window.location.origin : undefined)
      : makeRedirectUri({ scheme: 'tenalipost', path: 'oauthredirect' }),
    webClientId: AppConstants.googleWebClientId || 'unconfigured-web-client-id',
    androidClientId: AppConstants.googleAndroidClientId || 'unconfigured-android-client-id',
    iosClientId: AppConstants.googleIosClientId || 'unconfigured-ios-client-id',
    scopes: ['openid', 'profile', 'email'],
    selectAccount: true,
    extraParams: nonce ? { nonce: nonce.hash } : undefined,
  });

  useEffect(() => {
    if (!adminPortal || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const hash = window.location.hash || '';
    if (!hash.includes('id_token=')) return;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const idToken = params.get('id_token');
    if (!idToken) return;
    let storedNonce: string | undefined;
    try {
      storedNonce = window.sessionStorage.getItem('tenali_admin_oauth_nonce') || undefined;
      window.sessionStorage.removeItem('tenali_admin_oauth_nonce');
      window.localStorage.removeItem('tenali_admin_oauth_pending');
    } catch {}
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setGoogleBusy(true);
    completeGoogleSignIn({ idToken, nonce: storedNonce })
      .catch((e: any) => setLocalError(e?.message ?? String(e)))
      .finally(() => setGoogleBusy(false));
  }, [adminPortal]);

  useEffect(() => {
    const finishGoogle = async () => {
      if (googleResponse?.type !== 'success') return;
      const idToken = googleResponse.params?.id_token || googleResponse.authentication?.idToken;
      if (!idToken) {
        renewNonce();
        setLocalError('Google sign-in did not return an identity token.');
        return;
      }
      setGoogleBusy(true);
      setLocalError(null);
      clearError();
      try {
        try {
          window.localStorage.removeItem('tenali_admin_oauth_pending');
          window.sessionStorage.removeItem('tenali_admin_oauth_nonce');
        } catch {}
        const ok = await completeGoogleSignIn({ idToken, nonce: nonce?.raw });
        if (ok) navigateAfterAuth();
      } catch (e: any) {
        setLocalError(e?.message ?? String(e));
      } finally {
        renewNonce();
        setGoogleBusy(false);
      }
    };
    finishGoogle();
  }, [googleResponse]);

  const navigateAfterAuth = () => {
    if (adminPortal) return;
    const current = AuthService.currentUser;
    if (current && !isProfileComplete(current)) {
      navigation.reset({ index: 0, routes: [{ name: 'ProfileCompletion' }] });
    } else {
      navigation.reset({ index: 0, routes: [{ name: 'MainNav' }] });
    }
  };

  const handleSubmit = async () => {
    setLocalError(null);
    clearError();

    if (isSignUp && !fullName.trim()) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (
      adminPortal &&
      email.trim().toLowerCase() !== AppConstants.authorizedAdminEmail.toLowerCase()
    ) {
      setLocalError('This account is not authorised for administration.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    const ok = isSignUp
      ? await signUp(fullName.trim(), email.trim(), password)
      : await signInWithPassword(email.trim(), password);

    if (ok) {
      navigateAfterAuth();
    }
  };

  const handleQuickLogin = async (presetEmail: string, presetPassword: string) => {
    setEmail(presetEmail);
    setPassword(presetPassword);
    setLocalError(null);
    clearError();
    const ok = await signInWithPassword(presetEmail, presetPassword);
    if (ok) navigateAfterAuth();
  };

  const googleUnavailable = adminPortal ? 'Use your administrator email and password.' : 'Google sign-in is unavailable. Use your email and password or register with email.';
  const displayedError = localError || (/provider .*is not enabled/i.test(errorMessage ?? '') ? googleUnavailable : errorMessage);

  const form = (
          <View style={[AppStyles.card, styles.formCard, adminPortal && { padding: 0, borderWidth: 0, shadowOpacity: 0, elevation: 0, backgroundColor: 'transparent' }]}>
            {!adminPortal && <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tabBtn, !isSignUp && styles.tabBtnActive]}
                onPress={() => {
                  setIsSignUp(false);
                  setLocalError(null);
                  clearError();
                }}
              >
                <Text style={[styles.tabText, !isSignUp && styles.tabTextActive]}>
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, isSignUp && styles.tabBtnActive]}
                onPress={() => {
                  setIsSignUp(true);
                  setLocalError(null);
                  clearError();
                }}
              >
                <Text style={[styles.tabText, isSignUp && styles.tabTextActive]}>
                  Register
                </Text>
              </TouchableOpacity>
            </View>}

            {displayedError && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color={AppColors.errorRed} />
                <Text style={styles.errorText}>{displayedError}</Text>
              </View>
            )}

            {isSignUp && (
              <View style={styles.field}>
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                  style={AppStyles.input}
                  placeholder="Enter your full name"
                  placeholderTextColor={AppColors.textMuted}
                  value={fullName}
                  onChangeText={setFullName}
                />
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>
                {adminPortal ? 'Admin email address' : 'Email Address'}
              </Text>
              <TextInput
                style={[
                  AppStyles.input,
                  adminPortal && { backgroundColor: '#FFFFFF' },
                ]}
                placeholder="Enter your email"
                placeholderTextColor={AppColors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete={adminPortal ? 'off' : 'email'}
                textContentType={adminPortal ? 'none' : 'emailAddress'}
                accessibilityLabel={adminPortal ? 'Admin email' : 'Email address'}
                value={email}
                onChangeText={setEmail}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.passwordWrap}>
                <TextInput
                  style={[AppStyles.input, { flex: 1, borderWidth: 0 }]}
                  placeholder="Enter password"
                  placeholderTextColor={AppColors.textMuted}
                  secureTextEntry={!showPassword}
                  autoComplete="current-password"
                  accessibilityLabel="Password"
                  onSubmitEditing={handleSubmit}
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((s) => !s)}
                  style={[styles.eyeBtn, { minWidth: 44, minHeight: 44, justifyContent: 'center' }]}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={AppColors.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[AppStyles.primaryButton, { marginTop: 8 }]}
              onPress={handleSubmit}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color={AppColors.surfaceWhite} />
              ) : (
                <Text style={AppStyles.primaryButtonText}>
                  {isSignUp ? 'Create Candidate Account' : adminPortal ? 'Sign in to administration' : 'Sign In to Portal'}
                </Text>
              )}
            </TouchableOpacity>

            {googleDisabled || !hasGoogleConfig ? (
              <Text style={styles.heroSubtitle}>{googleUnavailable}</Text>
            ) : <>
            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>OR</Text>
              <View style={styles.orLine} />
            </View>

            <TouchableOpacity
              style={[styles.googleBtn, (isLoading || googleBusy) && { opacity: 0.7 }]}
              disabled={isLoading || googleBusy}
              onPress={async () => {
                setLocalError(null);
                clearError();
                if (!googleRequest || (Platform.OS === 'web' && (!nonce || googleRequest.extraParams.nonce !== nonce.hash))) {
                  setLocalError('Google Sign-In is still initializing. Please try again.');
                  return;
                }
                try {
                  if (adminPortal && Platform.OS === 'web' && typeof window !== 'undefined') {
                    try {
                      if (nonce?.raw) window.sessionStorage.setItem('tenali_admin_oauth_nonce', nonce.raw);
                      window.localStorage.setItem('tenali_admin_oauth_pending', String(Date.now()));
                    } catch {}
                  }
                  setGoogleBusy(true);
                  const result = await promptGoogleAsync();
                  if (result.type !== 'success') {
                    try { window.localStorage.removeItem('tenali_admin_oauth_pending'); } catch {}
                    renewNonce();
                    setGoogleBusy(false);
                  }
                  if (result.type === 'error') setLocalError('Google sign-in failed. Please try again.');
                } catch {
                  try { window.localStorage.removeItem('tenali_admin_oauth_pending'); } catch {}
                  renewNonce();
                  setGoogleBusy(false);
                  setLocalError('Could not open Google sign-in. Please try again.');
                }
              }}
            >
              {googleBusy ? (
                <ActivityIndicator size="small" color="#DB4437" />
              ) : (
                <Image
                  source={require('../../../assets/images/google_logo.png')}
                  style={styles.googleLogo}
                  resizeMode="contain"
                />
              )}
              <Text style={styles.googleBtnText}>
                Continue with Google
              </Text>
            </TouchableOpacity>
            </>}
          </View>
  );

  if (adminPortal && Platform.OS === 'web') return <AdminSignInLayout>{form}</AdminSignInLayout>;

  return (
    <SafeAreaView style={AppStyles.screenContainer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={{ flex: 1, minHeight: 0 }}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.heroCard}>
            <LogoHeader size={72} showText darkText />
            <Text style={styles.heroSubtitle}>
              {adminPortal ? 'Administrator sign-in' : 'Free Postal LDCE Preparation App'}
            </Text>
          </View>

          {form}
          <TouchableOpacity accessibilityRole="link" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }} onPress={() => navigation.navigate('Privacy')}><Text style={{ color: AppColors.textSecondary }}>Privacy Policy</Text></TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    padding: 20,
    paddingBottom: 40,
    gap: 18,
  },
  heroCard: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  heroSubtitle: {
    fontSize: 13,
    color: AppColors.textSecondary,
    marginTop: 8,
    textAlign: 'center',
    fontWeight: '600',
  },
  formCard: {
    padding: 18,
    gap: 14,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: AppColors.borderSubtle,
  },
  orText: {
    fontSize: 11,
    fontWeight: '600',
    color: AppColors.textMuted,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
  },
  googleLogo: {
    width: 20,
    height: 20,
  },
  googleBtnText: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    color: AppColors.textPrimary,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: AppColors.surfaceCream,
    borderRadius: 10,
    padding: 4,
  },
  tabBtn: {
    minHeight: 44,
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: AppColors.primaryNavy,
  },
  tabText: {
    fontWeight: '500',
    fontSize: 14,
    color: AppColors.textSecondary,
  },
  tabTextActive: {
    color: AppColors.surfaceWhite,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: AppColors.primaryNavy,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AppColors.surfaceWhite,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    borderRadius: 12,
  },
  eyeBtn: {
    paddingHorizontal: 14,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: AppColors.errorRedBg,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    flex: 1,
    color: AppColors.errorRed,
    fontSize: 12,
    fontWeight: '600',
  },
  demoCard: {
    padding: 16,
    gap: 10,
  },
  demoTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: AppColors.textSecondary,
    textAlign: 'center',
  },
  demoRow: {
    flexDirection: 'row',
    gap: 10,
  },
});

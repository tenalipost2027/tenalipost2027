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
import { useGoogleLogin } from './useGoogleLogin';
import { AppColors, AppStyles } from '../../core/theme';
import { AppConstants } from '../../core/constants';
import { LogoHeader } from '../../shared/LogoHeader';
import { useAuth } from '../../providers/AuthContext';
import { isProfileComplete } from '../../models';
import { AuthService } from '../../services/authService';

export const LoginScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const {
    signInWithPassword,
    signUp,
    resetPasswordForEmail,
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
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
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

  const navigateAfterAuth = () => {
    const current = AuthService.currentUser;
    if (current && !isProfileComplete(current)) {
      navigation.reset({ index: 0, routes: [{ name: 'ProfileCompletion' }] });
    } else {
      navigation.reset({ index: 0, routes: [{ name: 'MainNav' }] });
    }
  };

  const handleSubmit = async () => {
    if (isLoading || googleBusy || resetBusy) return;
    setLocalError(null);
    setResetMessage(null);
    clearError();

    if (isSignUp && !fullName.trim()) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalError('Please enter a valid email address.');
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

  const handleForgotPassword = async () => {
    if (isLoading || googleBusy || resetBusy) return;
    setLocalError(null);
    setResetMessage(null);
    clearError();
    const targetEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setLocalError('Enter your registered email address above, then tap Forgot password.');
      return;
    }
    setResetBusy(true);
    try {
      const ok = await resetPasswordForEmail(targetEmail);
      if (ok) {
        setResetMessage('Password reset email sent. Check your inbox (and spam folder).');
      }
    } finally {
      setResetBusy(false);
    }
  };

  const { googleBusy, hasGoogleConfig, startGoogleLogin } = useGoogleLogin(navigateAfterAuth, setLocalError);

  const canUseGoogle = hasGoogleConfig && !googleDisabled;
  const googleUnavailable = 'Google sign-in is unavailable. Use your email and password or register with email.';
  const displayedError = localError || (/provider .*is not enabled/i.test(errorMessage ?? '') ? googleUnavailable : errorMessage);

  const form = (
          <View style={[AppStyles.card, styles.formCard]}>
            {displayedError && (
              <View style={styles.errorBox} accessibilityRole="alert">
                <Ionicons name="alert-circle" size={18} color={AppColors.errorRed} />
                <Text style={styles.errorText}>{displayedError}</Text>
              </View>
            )}
            {resetMessage && !displayedError && (
              <View style={styles.successBox} accessibilityRole="alert">
                <Ionicons name="checkmark-circle" size={18} color={AppColors.successGreen} />
                <Text style={styles.successText}>{resetMessage}</Text>
              </View>
            )}
            <View style={styles.tabRow}>
              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: !isSignUp }}
                disabled={isLoading || googleBusy}
                style={[styles.tabBtn, !isSignUp && styles.tabBtnActive]}
                onPress={() => {
                  setIsSignUp(false);
                  setPassword('');
                  setShowPassword(false);
                  setLocalError(null);
                  setResetMessage(null);
                  clearError();
                }}
              >
                <Text style={[styles.tabText, !isSignUp && styles.tabTextActive]}>
                  Sign in
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: isSignUp }}
                disabled={isLoading || googleBusy}
                style={[styles.tabBtn, isSignUp && styles.tabBtnActive]}
                onPress={() => {
                  setIsSignUp(true);
                  setPassword('');
                  setShowPassword(false);
                  setLocalError(null);
                  setResetMessage(null);
                  clearError();
                }}
              >
                <Text style={[styles.tabText, isSignUp && styles.tabTextActive]}>
                  Register
                </Text>
              </TouchableOpacity>
            </View>

            {isSignUp && (
              <View style={styles.field}>
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                  style={AppStyles.input}
                  accessibilityLabel="Full name"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  placeholderTextColor={AppColors.textMuted}
                  value={fullName}
                  onChangeText={setFullName}
                />
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>
                Email address
              </Text>
              <TextInput
                style={AppStyles.input}
                placeholder="Enter your email"
                placeholderTextColor={AppColors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                accessibilityLabel="Email address"
                value={email}
                onChangeText={setEmail}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.passwordWrap}>
                <TextInput
                  style={[AppStyles.input, { flex: 1, borderWidth: 0 }]}
                  placeholder={isSignUp ? 'At least 6 characters' : 'Enter password'}
                  placeholderTextColor={AppColors.textMuted}
                  secureTextEntry={!showPassword}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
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
              {!isSignUp && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Forgot password"
                  disabled={isLoading || googleBusy || resetBusy}
                  style={styles.forgotBtn}
                  onPress={handleForgotPassword}
                >
                  <Text style={styles.forgotText}>
                    {resetBusy ? 'Sending reset link…' : 'Forgot password?'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[AppStyles.primaryButton, { marginTop: 8 }]}
              onPress={handleSubmit}
              disabled={isLoading || googleBusy}
            >
              {isLoading ? (
                <ActivityIndicator color={AppColors.surfaceWhite} />
              ) : (
                <Text style={AppStyles.primaryButtonText}>
                  {isSignUp ? 'Create account' : 'Sign in'}
                </Text>
              )}
            </TouchableOpacity>

            {canUseGoogle && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Sign in with Google"
                style={[styles.googleBtn, (isLoading || googleBusy) && { opacity: 0.7 }]}
                disabled={isLoading || googleBusy}
                onPress={startGoogleLogin}
              >
                {googleBusy ? <ActivityIndicator size="small" color="#DB4437" /> :
                  <Image source={require('../../../assets/images/google_logo.png')} style={styles.googleLogo} resizeMode="contain" />}
                <Text style={styles.googleBtnText}>Sign in with Google</Text>
              </TouchableOpacity>
            )}
          </View>
  );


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
              Free Postal LDCE Preparation App
            </Text>
          </View>

          {form}
          <TouchableOpacity accessibilityRole="link" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }} onPress={() => navigation.navigate('Privacy')}><Text style={{ color: AppColors.textSecondary }}>Privacy Policy</Text></TouchableOpacity>
          <Text style={{ fontSize: 11, lineHeight: 16, color: AppColors.textMuted, textAlign: 'center', paddingHorizontal: 12 }}>
            Independent learning app — not official or affiliated with India Post or any government body.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    paddingBottom: 40,
    gap: 12,
  },
  heroCard: {
    alignItems: 'center',
    paddingVertical: 6,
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
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: AppColors.successGreenBg,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  successText: {
    flex: 1,
    color: AppColors.successGreen,
    fontSize: 12,
    fontWeight: '600',
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  forgotText: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.primaryNavy,
  },
});

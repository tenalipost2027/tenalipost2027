import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Crypto from 'expo-crypto';
import * as Google from 'expo-auth-session/providers/google';
import { AppConstants } from '../../core/constants';
import { useAuth } from '../../providers/AuthContext';

WebBrowser.maybeCompleteAuthSession();

// Browser and iOS only. Metro resolves useGoogleLogin.android.ts on Android.
export function useGoogleLogin(navigateAfterAuth: () => void, setLocalError: (error: string | null) => void, adminPortal: boolean) {
  const { completeGoogleSignIn, clearError } = useAuth();
  const [googleBusy, setGoogleBusy] = useState(false);
  const hasGoogleConfig = !adminPortal && Boolean(Platform.OS === 'ios' ? AppConstants.googleIosClientId : AppConstants.googleWebClientId);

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
    webClientId: AppConstants.googleWebClientId || 'unconfigured-web-client-id',
    iosClientId: AppConstants.googleIosClientId || 'unconfigured-ios-client-id',
    scopes: ['openid', 'profile', 'email'],
    selectAccount: true,
    extraParams: nonce ? { nonce: nonce.hash } : undefined,
  });


  useEffect(() => {
    const finishGoogle = async () => {
      if (adminPortal || googleResponse?.type !== 'success') return;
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

  const startGoogleLogin = async () => {
    if (adminPortal) return;
    setLocalError(null);
    clearError();
    if (!googleRequest || (Platform.OS === 'web' && (!nonce || googleRequest.extraParams.nonce !== nonce.hash))) {
      setLocalError('Google Sign-In is still initializing. Please try again.');
      return;
    }
    try {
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
  };

  return { googleBusy, hasGoogleConfig, startGoogleLogin };
}

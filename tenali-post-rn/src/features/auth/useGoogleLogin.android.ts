import { useRef, useState } from 'react';
import { AppConstants } from '../../core/constants';
import { useAuth } from '../../providers/AuthContext';

// Android gets an ID token from Google Play services. Never send an app URI to Google.
export function useGoogleLogin(navigateAfterAuth: () => void, setLocalError: (error: string | null) => void, adminPortal: boolean) {
  const { completeGoogleSignIn, clearError } = useAuth();
  const [googleBusy, setGoogleBusy] = useState(false);
  const inProgress = useRef(false);
  const webClientId = AppConstants.googleWebClientId;
  const hasGoogleConfig = Boolean(webClientId) && !adminPortal;

  const startGoogleLogin = async () => {
    if (!hasGoogleConfig || inProgress.current) return;
    inProgress.current = true;
    setGoogleBusy(true);
    clearError();
    setLocalError(null);
    try {
      const { GoogleSignin, isSuccessResponse } = await import('@react-native-google-signin/google-signin');
      GoogleSignin.configure({ webClientId });
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      if (GoogleSignin.hasPreviousSignIn()) await GoogleSignin.signOut();
      const result = await GoogleSignin.signIn();
      if (!isSuccessResponse(result)) return;
      const { idToken } = result.data;
      if (!idToken) {
        setLocalError('Google did not return an identity token. Please contact support (A2-ID).');
        return;
      }
      if (await completeGoogleSignIn({ idToken })) navigateAfterAuth();
    } catch (error: unknown) {
      const code = String((error as { code?: unknown } | null)?.code ?? '');
      if (code === 'SIGN_IN_CANCELLED' || code === '12501') return;
      if (code === '10' || code === 'DEVELOPER_ERROR') {
        setLocalError('Google could not verify this Android build. Contact support (A2-10).');
      } else if (code === 'PLAY_SERVICES_NOT_AVAILABLE') {
        setLocalError('Update Google Play services and try again (A2-GPS).');
      } else {
        const safeCode = /^[0-9A-Z_]{1,32}$/.test(code) ? code : 'UNKNOWN';
        setLocalError('Android sign-in failed. Please retry or contact support (A2-' + safeCode + ').');
      }
    } finally {
      inProgress.current = false;
      setGoogleBusy(false);
    }
  };

  return { googleBusy, hasGoogleConfig, startGoogleLogin };
}

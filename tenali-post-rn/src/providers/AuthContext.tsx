import React, { createContext, useContext, useState } from 'react';
import { isProfileComplete, isUserAdmin, UserProfile } from '../models';
import { AuthService } from '../services/authService';
import { StreakService } from '../services/streakService';

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  isProfileComplete: boolean;
  needsProfileCompletion: boolean;
  clearError: () => void;
  restoreSession: () => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<boolean>;
  signUp: (fullName: string, email: string, password: string) => Promise<boolean>;
  updateProfile: (fullName: string, phoneNumber: string, location: string) => Promise<boolean>;
  resetPasswordForEmail: (email: string) => Promise<boolean>;
  completeGoogleSignIn: (googleUser: { idToken: string; nonce?: string }) => Promise<boolean>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(AuthService.currentUser);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isAuthenticated = user !== null;
  const isAdmin = AuthService.isAdmin;
  const profileComplete = isProfileComplete(user);
  const needsProfileCompletion = isAuthenticated && !profileComplete;

  const clearError = () => setErrorMessage(null);

  const restoreSession = async () => {
    setIsLoading(true);
    try {
      const restored = await AuthService.restoreSession();
      setUser(restored);
      if (restored) {
        StreakService.recordDailyVisit(restored.id);
      }
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
    } finally {
      setIsLoading(false);
    }
  };

  const signInWithPassword = async (email: string, password: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const loggedIn = await AuthService.signInWithPassword(email, password);
      setUser(loggedIn);
      void StreakService.recordLogin(loggedIn.id).catch(() => console.warn('Login streak update failed.'));
      return true;
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const signUp = async (fullName: string, email: string, password: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const created = await AuthService.signUp(fullName, email, password);
      setUser(created);
      void StreakService.recordLogin(created.id).catch(() => console.warn('Login streak update failed.'));
      return true;
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      if (e?.status === 429 || /rate limit/i.test(msg)) {
        setErrorMessage('Too many attempts. Please wait a few minutes and try again.');
      } else if (e?.code === 'user_already_exists' || /already registered/i.test(msg)) {
        setErrorMessage('This email is already registered. Choose Sign in.');
      } else if (/email_address_not_authorized|email not authorized|error sending/i.test(e?.code + ' ' + msg)) {
        setErrorMessage('Email registration is temporarily unavailable. Please try Google sign-in.');
      } else if (e?.code === 'weak_password' || e?.code === 'email_address_invalid' || msg.startsWith('Account created.')) {
        setErrorMessage(msg);
      } else {
        setErrorMessage('Could not create your account. Check your details and connection, then try again.');
      }
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const updateProfile = async (
    fullName: string,
    phoneNumber: string,
    location: string
  ) => {
    if (!user) {
      setErrorMessage('No authenticated user to update profile for.');
      return false;
    }
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const updated: UserProfile = {
        ...user,
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        location: location.trim(),
        postalCircle: location.trim(),
      };
      const saved = await AuthService.saveProfile(updated);
      setUser(saved);
      return true;
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const resetPasswordForEmail = async (email: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      await AuthService.resetPasswordForEmail(email);
      return true;
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const completeGoogleSignIn = async (googleUser: { idToken: string; nonce?: string }) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const profile = await AuthService.signInWithGoogleProfile(googleUser);
      setUser(profile);
      void StreakService.recordLogin(profile.id).catch(() => console.warn('Login streak update failed.'));
      return true;
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const signOut = async () => {
    setIsLoading(true);
    try {
      await AuthService.signOut();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isAdmin,
        isLoading,
        errorMessage,
        isProfileComplete: profileComplete,
        needsProfileCompletion,
        clearError,
        restoreSession,
        signInWithPassword,
        signUp,
        updateProfile,
        resetPasswordForEmail,
        completeGoogleSignIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};

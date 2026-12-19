import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { AppColors, AppStyles } from '../core/theme';
import { useAuth } from '../providers/AuthContext';
import { AuthService } from '../services/authService';
import { LoginScreen } from '../features/auth/LoginScreen';
import { ProfileCompletionScreen } from '../features/profile/ProfileCompletionScreen';
import { TenaliTopAppBar } from './TenaliTopAppBar';

export function withAuthGuard<P extends object>(
  WrappedComponent: React.ComponentType<P>
): React.FC<P> {
  const Guarded: React.FC<P> = (props) => {
    const { isAuthenticated, needsProfileCompletion } = useAuth();
    if (!isAuthenticated) {
      return <LoginScreen />;
    }
    if (needsProfileCompletion && WrappedComponent !== (ProfileCompletionScreen as any)) {
      return <ProfileCompletionScreen />;
    }
    return <WrappedComponent {...props} />;
  };
  return Guarded;
}

const AccessDeniedView: React.FC = () => {
  const navigation = useNavigation<any>();
  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar title="Access Denied" showBack />
      <View style={styles.center}>
        <Ionicons name="lock-closed" size={52} color={AppColors.errorRed} />
        <Text style={styles.title}>Administrator Access Required</Text>
        <Text style={styles.sub}>
          You must sign in with an authorized administrator account to access this console.
        </Text>
        <TouchableOpacity
          style={AppStyles.primaryButton}
          onPress={() =>
            navigation.reset({ index: 0, routes: [{ name: 'MainNav' }] })
          }
        >
          <Text style={AppStyles.primaryButtonText}>Go to Home</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export function withAdminGuard<P extends object>(
  WrappedComponent: React.ComponentType<P>
): React.FC<P> {
  const AdminGuarded: React.FC<P> = (props) => {
    const { isAuthenticated, isAdmin } = useAuth();
    if (!isAuthenticated) {
      return <LoginScreen />;
    }
    if (!isAdmin || (AuthService.isLocalSession && !AuthService.isGoogleSession)) {
      return <AccessDeniedView />;
    }
    return <WrappedComponent {...props} />;
  };
  return AdminGuarded;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: AppColors.errorRed,
    textAlign: 'center',
  },
  sub: {
    fontSize: 13,
    color: AppColors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
});

import React from 'react';
import { useAuth } from '../providers/AuthContext';
import { LoginScreen } from '../features/auth/LoginScreen';
import { ProfileCompletionScreen } from '../features/profile/ProfileCompletionScreen';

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

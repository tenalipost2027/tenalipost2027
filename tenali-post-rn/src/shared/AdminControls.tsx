import React, { useState } from 'react';
import { Alert as NativeAlert, Platform, Switch as NativeSwitch, TouchableOpacity as NativeTouchable } from 'react-native';

type Notice = { message: string; kind: 'success' | 'error' };
const listeners = new Set<(notice: Notice) => void>();
export const adminNotices = {
  subscribe(listener: (notice: Notice) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  show(message: string, kind: Notice['kind'] = 'success') { listeners.forEach(listener => listener({ message, kind })); },
};
function failure(error: unknown) {
  adminNotices.show(error instanceof Error ? error.message : String((error as any)?.message || error), 'error');
}
export const TouchableOpacity: React.FC<React.ComponentProps<typeof NativeTouchable>> = ({ onPress, disabled, style, ...props }) => {
  const [busy, setBusy] = useState(false);
  return <NativeTouchable accessibilityRole="button" {...props} style={[{ minHeight: 44, minWidth: 44, justifyContent: 'center' }, style]} disabled={disabled || busy} accessibilityState={{ ...props.accessibilityState, busy }}
    onPress={async event => {
      if (busy) return;
      setBusy(true);
      try { await onPress?.(event); } catch (error) { failure(error); }
      finally { setBusy(false); }
    }} />;
};
export const Switch: React.FC<React.ComponentProps<typeof NativeSwitch>> = ({ onValueChange, disabled, ...props }) => {
  const [busy, setBusy] = useState(false);
  return <NativeSwitch {...props} disabled={disabled || busy} onValueChange={async value => {
    setBusy(true);
    try { await onValueChange?.(value); } catch (error) { failure(error); }
    finally { setBusy(false); }
  }} />;
};
export const Alert: typeof NativeAlert = {
  ...NativeAlert,
  alert(title, message, buttons, options) {
    if (Platform.OS !== 'web') { NativeAlert.alert(title, message, buttons, options); return; }
    const proceed = async () => {
      try { await buttons?.find(b => b.style !== 'cancel')?.onPress?.(); } catch (error) { failure(error); }
    };
    if (buttons?.some(b => b.style === 'cancel')) {
      if (window.confirm([title, message].filter(Boolean).join('\n\n'))) void proceed();
    } else {
      adminNotices.show([title, message].filter(Boolean).join(' — '), /error|failed|missing|validation/i.test(title) ? 'error' : 'success');
    }
  },
};


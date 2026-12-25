import React, { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { SupabaseService } from '../../services/supabaseService';
import { useAuth } from '../../providers/AuthContext';
import legal from '../../core/legalContent.json';
export function DeleteAccountScreen() {
  const { user, signOut } = useAuth();
  const navigation = useNavigation<any>();
  const [confirmation,setConfirmation] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const remove = async () => {
    if (confirmation !== 'DELETE' || !user || busy) return;
    setBusy(true); setError('');
    try {
      const client = SupabaseService.client;
      if (!client) throw new Error();
      const { error } = await client.rpc('delete_own_account', { p_confirmation: confirmation });
      if (error) throw error;
      await signOut();
      await AsyncStorage.clear();
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch { setError('Your account could not be deleted. Try again, or contact tenalipost2027@gmail.com for a verified deletion request.'); }
    finally { setBusy(false); }
  };
  return <View style={AppStyles.screenContainer}><TenaliTopAppBar title="Delete account" showBack /><ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 40 }}><Text style={{ fontSize: 22, fontWeight: '700', color: AppColors.errorRed }}>Permanently delete your account?</Text><Text style={{ fontSize: 16, lineHeight: 25 }}>This deletes your TENALI POST account and its learning records. You will lose access and cannot undo this action.</Text><Text style={{ fontSize: 16 }}>Account: {user?.email}</Text>{legal.deletion.sections.slice(2).map(([title,body]) => <View key={title} style={{ gap: 8 }}><Text style={{ fontSize: 17, fontWeight: '700' }}>{title}</Text><Text style={{ fontSize: 16, lineHeight: 25 }}>{body}</Text></View>)}<Text style={{ fontSize: 16 }}>Type DELETE to confirm permanent deletion.</Text><TextInput accessibilityLabel="Type DELETE to confirm" style={AppStyles.input} value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} editable={!busy} placeholder="DELETE" />{error && <Text accessibilityRole="alert" style={{ color: AppColors.errorRed }}>{error}</Text>}<TouchableOpacity accessibilityRole="button" disabled={busy || confirmation !== 'DELETE'} style={[AppStyles.primaryButton,{ opacity: busy || confirmation !== 'DELETE' ? 0.5 : 1 }]} onPress={remove}>{busy ? <ActivityIndicator color="white" /> : <Text style={AppStyles.primaryButtonText}>Permanently delete my account</Text>}</TouchableOpacity><TouchableOpacity style={AppStyles.outlinedButton} disabled={busy} onPress={() => navigation.goBack()}><Text>Cancel — keep my account</Text></TouchableOpacity><TouchableOpacity style={AppStyles.outlinedButton} onPress={() => Linking.openURL('mailto:tenalipost2027@gmail.com?subject=TENALI%20POST%20account%20deletion')}><Text>Contact support about deletion</Text></TouchableOpacity></ScrollView></View>;
}

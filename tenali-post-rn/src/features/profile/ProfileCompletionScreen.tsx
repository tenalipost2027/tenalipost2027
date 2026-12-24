import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { AppColors, AppStyles } from '../../core/theme';
import { useAuth } from '../../providers/AuthContext';

export const ProfileCompletionScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user, updateProfile, isLoading } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber ?? '');
  const [location, setLocation] = useState(user?.location ?? user?.postalCircle ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async () => {
    setErrorMsg(null);
    const trimmedName = fullName.trim();
    const digitsOnly = phoneNumber.replace(/\D/g, '');
    const trimmedLocation = location.trim();
    const activeEmail = (email.trim() || user?.email || '').trim();

    if (!trimmedName) {
      setErrorMsg('Full Name is required.');
      return;
    }
    if (!activeEmail) {
      setErrorMsg('Email Address is required.');
      return;
    }
    if (digitsOnly.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit Mobile Number.');
      return;
    }
    if (!trimmedLocation) {
      setErrorMsg('Postal Circle / Division is required.');
      return;
    }

    const ok = await updateProfile(trimmedName, digitsOnly, trimmedLocation);
    if (ok) {
      navigation.reset({ index: 0, routes: [{ name: 'MainNav' }] });
    } else {
      setErrorMsg('Could not save profile. Please try again.');
    }
  };

  return (
    <SafeAreaView style={AppStyles.screenContainer}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.heading}>Complete Your Candidate Profile</Text>
        <Text style={styles.subtext}>
          Required before accessing MCQ practice, Live Tests, and Merit Rankings.
        </Text>

        <View style={[AppStyles.card, styles.card]}>
          {errorMsg && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={AppColors.errorRed} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>
              Full Name <Text style={styles.req}>*</Text>
            </Text>
            <TextInput
              style={AppStyles.input}
              value={fullName}
              onChangeText={(t) => {
                setFullName(t);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Enter full name"
              placeholderTextColor={AppColors.textMuted}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>
              Email Address <Text style={styles.req}>*</Text>
            </Text>
            <TextInput
              style={[AppStyles.input, !!user?.email && { backgroundColor: AppColors.surfaceCream }]}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (errorMsg) setErrorMsg(null);
              }}
              editable={!user?.email}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="Enter email address"
              placeholderTextColor={AppColors.textMuted}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>
              Mobile Number <Text style={styles.req}>*</Text>
            </Text>
            <TextInput
              style={AppStyles.input}
              value={phoneNumber}
              onChangeText={(t) => {
                setPhoneNumber(t.replace(/\D/g, '').slice(0, 10));
                if (errorMsg) setErrorMsg(null);
              }}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="10-digit mobile number"
              placeholderTextColor={AppColors.textMuted}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>
              Postal Circle / Division <Text style={styles.req}>*</Text>
            </Text>
            <TextInput
              style={AppStyles.input}
              value={location}
              onChangeText={(t) => {
                setLocation(t);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="e.g. AP Circle / Tenali"
              placeholderTextColor={AppColors.textMuted}
            />
          </View>

          <TouchableOpacity
            style={[AppStyles.primaryButton, { marginTop: 8 }]}
            onPress={handleSave}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color={AppColors.surfaceWhite} />
            ) : (
              <Text style={AppStyles.primaryButtonText}>Save & Continue to Portal</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 20, gap: 14 },
  heading: { fontSize: 22, fontWeight: '600', color: AppColors.primaryNavy },
  subtext: { fontSize: 13, color: AppColors.textSecondary },
  card: { padding: 18, gap: 14 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '500', color: AppColors.primaryNavy },
  req: { color: AppColors.errorRed, fontWeight: '700' },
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
    fontSize: 12.5,
    color: AppColors.errorRed,
    fontWeight: '500',
  },
});

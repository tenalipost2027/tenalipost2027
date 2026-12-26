import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { AppColors } from '../../core/theme';

export const MaintenanceScreen: React.FC = () => (
  <View style={styles.root}>
    <Ionicons name="construct-outline" size={64} color={AppColors.secondaryMaroon} />
    <Text style={styles.title}>TENALI POST is temporarily unavailable</Text>
    <Text style={styles.body}>We are making improvements. Please check back shortly.</Text>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14, backgroundColor: AppColors.bgWarm },
  title: { color: AppColors.primaryNavy, fontSize: 21, fontWeight: '700', textAlign: 'center' },
  body: { color: AppColors.textSecondary, fontSize: 16, lineHeight: 23, textAlign: 'center' },
});

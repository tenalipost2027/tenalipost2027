import React from 'react';
import { Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import legal from '../../core/legalContent.json';
export function PrivacyScreen() {
  return <View style={AppStyles.screenContainer}><TenaliTopAppBar title="Privacy Policy" showBack /><ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 40 }}>{legal.privacy.sections.map(([title,body]) => <View key={title} style={{ gap: 8 }}><Text style={{ fontSize: 18, fontWeight: '700', color: AppColors.primaryNavy }}>{title}</Text><Text style={{ fontSize: 16, lineHeight: 25, color: AppColors.textPrimary }}>{body}</Text></View>)}<TouchableOpacity style={AppStyles.outlinedButton} onPress={() => Linking.openURL('mailto:tenalipost2027@gmail.com')}><Text>Contact privacy support</Text></TouchableOpacity></ScrollView></View>;
}

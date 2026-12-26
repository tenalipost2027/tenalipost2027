import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppColors } from '../core/theme';

interface Props {
  visible: boolean;
  title: string;
  subtitle?: string;
  answered: number;
  total: number;
  legend: { color: string; label: string }[];
  onClose: () => void;
  onReview: () => void;
  children: React.ReactNode;
}

export function QuestionPalette({
  visible, title, subtitle, answered, total, legend, onClose, onReview, children,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Android dialogs have their own window and can overlap the navigation bar. */}
      <SafeAreaProvider>
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.backdrop}>
          <SafeAreaView edges={['bottom']} style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text style={styles.title}>
                {title}
                {subtitle && <Text style={styles.subtitle}> {subtitle}</Text>}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close question palette"
                style={styles.close}
                onPress={onClose}
              >
                <Ionicons name="close" size={20} color={AppColors.primaryNavy} />
              </TouchableOpacity>
            </View>
            <View style={styles.legend}>
              {legend.map(({ color, label }) => (
                <View key={label} style={styles.legendItem}>
                  <View style={[styles.dot, { backgroundColor: color }]} />
                  <Text style={styles.legendText}>{label}</Text>
                </View>
              ))}
            </View>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.grid}>
              {children}
            </ScrollView>
            <TouchableOpacity accessibilityRole="button" style={styles.review} onPress={onReview}>
              <Ionicons name="paper-plane-outline" size={16} color="#fff" />
              <Text style={styles.reviewText}>Review & Submit Test ({answered}/{total})</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  sheet: {
    flexShrink: 1,
    backgroundColor: AppColors.surfaceWhite,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    gap: 14,
  },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: AppColors.borderSubtle, alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, fontSize: 16, fontWeight: '600', color: AppColors.primaryNavy },
  subtitle: { fontSize: 13, fontWeight: '400', color: AppColors.textSecondary },
  close: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: AppColors.surfaceCream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, color: AppColors.textSecondary },
  scroll: { flexShrink: 1, flexGrow: 0, maxHeight: 280 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 4 },
  review: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: AppColors.primaryNavy,
    padding: 14,
    minHeight: 48,
    borderRadius: 12,
  },
  reviewText: { flexShrink: 1, textAlign: 'center', color: '#fff', fontSize: 14, fontWeight: '600' },
});

import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity, Alert } from '../../shared/AdminControls';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { useAdmin } from '../../providers/AdminContext';
import { useAuth } from '../../providers/AuthContext';
import { Exam } from '../../models';

export function AdminExamsScreen() {
  const { exams, saveExam, deleteExam, loadDashboardOverview, errorMessage } = useAdmin();
  const { user } = useAuth();
  const [open, setOpen] = useState(false), [editing, setEditing] = useState<Exam | null>(null);
  const [title, setTitle] = useState(''), [code, setCode] = useState('');
  useEffect(() => { void loadDashboardOverview(); }, []);
  const edit = (exam?: Exam) => { setEditing(exam ?? null); setTitle(exam?.title || ''); setCode(exam?.code || ''); setOpen(true); };
  const save = async () => {
    if (!title.trim() || !code.trim()) { Alert.alert('Details needed', 'Enter an exam name and short code.'); return; }
    await saveExam({ id: editing?.id || 'exam-' + Date.now(), title: title.trim(), code: code.trim().toUpperCase(),
      subtitle: editing?.subtitle || '', iconName: 'school', totalChapters: 0, totalQuestions: 0 }, user?.email || '');
    setOpen(false);
    Alert.alert('Saved', 'This category is now available when adding videos.');
  };
  return <View style={AppStyles.screenContainer}>
    <TenaliTopAppBar title="Exam categories" showBack />
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}><View style={{ flex: 1 }}><Text style={styles.title}>Which exam are you teaching?</Text><Text style={styles.hint}>Create the categories students use to find video lessons.</Text></View>
        <TouchableOpacity style={AppStyles.primaryButton} onPress={() => edit()}><Text style={AppStyles.primaryButtonText}>+ Add exam</Text></TouchableOpacity>
      </View>
      {errorMessage && <Text accessibilityRole="alert" style={{ color: AppColors.errorRed }}>{errorMessage}</Text>}
      <View style={styles.grid}>{exams.map(exam => <View key={exam.id} style={[AppStyles.card, styles.card]}>
        <View style={styles.badge}><Ionicons name="school-outline" size={26} color={AppColors.primaryNavy} /></View>
        <Text style={styles.code}>{exam.code}</Text><Text style={styles.name}>{exam.title}</Text>
        <View style={styles.actions}>
          <TouchableOpacity style={AppStyles.outlinedButton} onPress={() => edit(exam)}><Text style={AppStyles.outlinedButtonText}>Edit</Text></TouchableOpacity>
          <TouchableOpacity accessibilityLabel={'Delete ' + exam.title} onPress={() => Alert.alert('Delete this category?', 'A category with content cannot be deleted.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteExam(exam.id, user?.email || '') },
          ])}><Text style={{ color: AppColors.errorRed }}>Delete</Text></TouchableOpacity>
        </View>
      </View>)}</View>
      {!exams.length && <Text>No exam categories yet. Choose Add exam to start.</Text>}
    </ScrollView>
    <Modal visible={open} transparent onRequestClose={() => setOpen(false)} animationType="fade">
      <View style={styles.backdrop}><View style={styles.form}><Text style={styles.title}>{editing ? 'Edit exam category' : 'Add exam category'}</Text>
        <Text style={styles.label}>Exam name</Text><TextInput value={title} onChangeText={setTitle} style={AppStyles.input} placeholder="For example, MTS Examination" placeholderTextColor={AppColors.textMuted} />
        <Text style={styles.label}>Short code</Text><TextInput value={code} onChangeText={setCode} style={AppStyles.input} placeholder="For example, MTS" placeholderTextColor={AppColors.textMuted} autoCapitalize="characters" />
        <View style={styles.actions}><TouchableOpacity style={AppStyles.outlinedButton} onPress={() => setOpen(false)}><Text style={AppStyles.outlinedButtonText}>Cancel</Text></TouchableOpacity><TouchableOpacity style={AppStyles.primaryButton} onPress={save}><Text style={AppStyles.primaryButtonText}>Save category</Text></TouchableOpacity></View>
      </View></View>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
 page: { padding: 24, gap: 22 }, header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20 },
 title: { fontSize: 21, fontWeight: '700', color: AppColors.primaryNavy }, hint: { fontSize: 14, color: AppColors.textSecondary, lineHeight: 22, marginTop: 6 },
 grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 }, card: { flexBasis: 260, flexGrow: 1, maxWidth: 420, padding: 22, gap: 12 },
 badge: { alignSelf: 'flex-start', padding: 12, backgroundColor: '#FFF0E7', borderRadius: 12 }, code: { fontWeight: '700', color: AppColors.primaryNavy, fontSize: 18 },
 name: { fontSize: 15, lineHeight: 22, color: AppColors.textSecondary }, actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20, marginTop: 8 },
 backdrop: { flex: 1, padding: 20, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(20,20,30,.45)' },
 form: { width: '100%', maxWidth: 500, padding: 24, gap: 14, backgroundColor: '#FFFDF8', borderRadius: 18 },
 label: { fontSize: 14, fontWeight: '600', color: AppColors.textPrimary },
});


import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity } from '../../shared/AdminControls';
import { SupabaseService } from '../../services/supabaseService';
import { DataSync } from '../../core/utils/dataSync';

const tasks = [
  { route: 'AdminMcq', title: 'Add practice questions', hint: 'Subjects, chapters and MCQs', icon: 'help-circle-outline', color: '#9E1B20', bg: '#FFF0EF' },
  { route: 'AdminVideos', title: 'Add video lessons', hint: 'YouTube links and playlists', icon: 'play-circle-outline', color: '#2563A0', bg: '#ECF4FF' },
  { route: 'AdminNotes', title: 'Upload study PDFs', hint: 'Notes students can read or download', icon: 'document-text-outline', color: '#8A5A20', bg: '#FFF4DF' },
  { route: 'AdminLiveTests', title: 'Create a live test', hint: 'Questions, publishing and results', icon: 'timer-outline', color: '#237460', bg: '#E9F7F1' },
  { route: 'AdminHomeBanners', title: 'Change home posters', hint: 'Toppers, wishes and announcements', icon: 'images-outline', color: '#9E1B20', bg: '#FFF0EF' },
  { route: 'AdminAnnouncements', title: 'Send a notice', hint: 'A message in student notifications', icon: 'megaphone-outline', color: '#725594', bg: '#F5EFFB' },
] as const;
type Totals = { mcqs: number; videos: number; pdfs: number; tests: number; students: number; published: number; drafts: number };
let overviewRpcAvailable = true;

export function AdminOverview() {
  const nav = useNavigation<any>();
  const [totals, setTotals] = useState<Totals | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState('');
  const lastRefreshAt = useRef(0);
  const refresh = useCallback(async () => {
    const client = SupabaseService.client;
    if (!client) return;
    lastRefreshAt.current = Date.now();
    setLoading(true);
    try {
      let nextTotals: Totals | null = null;
      if (overviewRpcAvailable) {
        const rpc = await client.rpc('get_admin_overview_counts');
        if (rpc.error) {
          const msg = String(rpc.error.message || '').toLowerCase();
          if (rpc.error.code === 'PGRST202' || rpc.error.code === '42883' || msg.includes('could not find the function') || msg.includes('does not exist')) {
            overviewRpcAvailable = false;
          }
        } else if (rpc.data && typeof rpc.data === 'object') {
          const row: any = Array.isArray(rpc.data) ? rpc.data[0] : rpc.data;
          if (row) {
            nextTotals = {
              mcqs: Number(row.mcqs ?? 0),
              videos: Number(row.videos ?? 0),
              pdfs: Number(row.pdfs ?? 0),
              tests: Number(row.tests ?? 0),
              students: Number(row.students ?? 0),
              published: Number(row.published ?? 0),
              drafts: Number(row.drafts ?? 0),
            };
          }
        }
      }
      if (!nextTotals) {
        const queries = [
          client.from('mcq_questions').select('id', { count: 'exact', head: true }),
          client.from('videos').select('id', { count: 'exact', head: true }),
          client.from('pdf_materials').select('id', { count: 'exact', head: true }),
          client.from('lms_live_tests').select('id', { count: 'exact', head: true }),
          client.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student').neq('email', 'tenalipost2027@gmail.com'),
          client.from('mcq_questions').select('id', { count: 'exact', head: true }).eq('status', 'published'),
          client.from('videos').select('id', { count: 'exact', head: true }).eq('is_published', true),
          client.from('pdf_materials').select('id', { count: 'exact', head: true }).eq('is_published', true),
          client.from('lms_live_tests').select('id', { count: 'exact', head: true }).eq('status', 'published'),
          client.from('lms_live_tests').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
        ];
        const result = await Promise.all(queries);
        const failed = result.find(row => row.error);
        if (failed?.error) throw failed.error;
        const n = result.map(row => row.count ?? 0);
        nextTotals = { mcqs: n[0], videos: n[1], pdfs: n[2], tests: n[3], students: n[4],
          published: n[5] + n[6] + n[7] + n[8], drafts: (n[0] - n[5]) + (n[1] - n[6]) + (n[2] - n[7]) + n[9] };
      }
      setTotals(nextTotals);
      setUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      setError('');
    } catch (e: any) { setError(e.message || 'Could not load the dashboard.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    return DataSync.subscribe(() => {
      if (timer) clearTimeout(timer);
      const wait = Math.max(1000, 10_000 - (Date.now() - lastRefreshAt.current));
      timer = setTimeout(() => { void refresh(); }, wait);
    });
  }, [refresh]);
  const bars = totals ? [
    { label: 'MCQ questions', value: totals.mcqs, color: '#A4252B', route: 'AdminMcq' },
    { label: 'Video lessons', value: totals.videos, color: '#417FAD', route: 'AdminVideos' },
    { label: 'Study PDFs', value: totals.pdfs, color: '#C08C37', route: 'AdminNotes' },
    { label: 'Live tests', value: totals.tests, color: '#3B907A', route: 'AdminLiveTests' },
  ] : [];
  const max = Math.max(1, ...bars.map(bar => bar.value));
  return <ScrollView style={{ flex: 1, backgroundColor: '#F7F5F0' }} contentContainerStyle={s.page}>
    <View style={s.head}>
      <View style={{ flex: 1, minWidth: 200 }}><Text style={s.eyebrow}>TENALI POST · ADMINISTRATION</Text><Text style={s.title}>Welcome! What would you like to do?</Text><Text style={s.subtitle}>Manage learning materials for your students in one place.</Text></View>
      <TouchableOpacity style={s.preview} accessibilityRole="link" onPress={() => Linking.openURL(window.location.origin + '/?view=student')}><Ionicons name="phone-portrait-outline" size={20} color="#9E1B20" /><Text style={s.previewText}>View student app</Text><Ionicons name="open-outline" size={16} color="#9E1B20" /></TouchableOpacity>
    </View>

    <View style={s.welcome}>
      <View style={s.step}><View style={s.stepNumber}><Text style={s.stepDigit}>1</Text></View><View style={s.stepCopy}><Text style={s.stepTitle}>Choose a section</Text><Text style={s.stepHint}>Use a card below</Text></View></View>
      <Ionicons name="chevron-forward" size={20} color="#D5B48C" />
      <View style={s.step}><View style={s.stepNumber}><Text style={s.stepDigit}>2</Text></View><View style={s.stepCopy}><Text style={s.stepTitle}>Add your content</Text><Text style={s.stepHint}>Follow the simple steps</Text></View></View>
      <Ionicons name="chevron-forward" size={20} color="#D5B48C" />
      <View style={s.step}><View style={s.stepNumber}><Text style={s.stepDigit}>3</Text></View><View style={s.stepCopy}><Text style={s.stepTitle}>Publish for students</Text><Text style={s.stepHint}>Drafts stay private</Text></View></View>
    </View>

    <Text style={s.section}>Quick actions</Text>
    <View style={s.taskGrid}>{tasks.map(task => <TouchableOpacity key={task.route} accessibilityRole="button" accessibilityLabel={task.title} style={s.task} onPress={() => nav.navigate(task.route)}>
      <View style={[s.icon, { backgroundColor: task.bg }]}><Ionicons name={task.icon} size={28} color={task.color} /></View>
      <View style={{ flex: 1 }}><Text style={s.taskTitle}>{task.title}</Text><Text style={s.taskHint}>{task.hint}</Text></View>
      <Ionicons name="arrow-forward" size={19} color="#8F7468" />
    </TouchableOpacity>)}</View>

    <View style={s.head}><Text style={s.section}>Your app at a glance</Text>
      <TouchableOpacity disabled={loading} style={s.refresh} onPress={refresh}><Ionicons name="refresh" size={17} color="#9E1B20" /><Text style={s.previewText}>{loading ? 'Refreshing…' : 'Refresh numbers'}</Text></TouchableOpacity>
    </View>
    {error && <View accessibilityRole="alert" style={s.warning}><Text>{error}</Text><Text>Use Refresh numbers to try again.</Text></View>}
    {!totals && loading && <ActivityIndicator />}
    {totals && <>
      <View style={s.summary}>
        {[['Students', totals.students, 'people-outline', '#2563A0'], ['Published content', totals.published, 'checkmark-circle-outline', '#237460'], ['Drafts to review', totals.drafts, 'create-outline', '#A46F17']].map(([label,value,icon,color]) =>
          <View style={s.stat} key={String(label)}><Ionicons name={icon as any} size={24} color={String(color)} /><View><Text style={s.statValue}>{value}</Text><Text style={s.statLabel}>{label}</Text></View></View>)}
      </View>
      <View style={s.chart}>
        <Text style={s.taskTitle}>Content saved in your app</Text>
        <Text style={s.taskHint}>Includes published items and drafts. Select a row to manage it.</Text>
        {bars.map(bar => <TouchableOpacity key={bar.label} style={s.barRow} onPress={() => nav.navigate(bar.route)} accessibilityLabel={bar.label + ', ' + bar.value}>
          <Text style={s.barLabel}>{bar.label}</Text><View style={s.track}><View style={{ height: 16, borderRadius: 8, width: ((bar.value / max) * 100) + '%' as any, backgroundColor: bar.color }} /></View><Text style={s.barValue}>{bar.value}</Text>
        </TouchableOpacity>)}
        {bars.every(bar => bar.value === 0) && <Text style={s.empty}>Your library is ready for its first lesson. Start with a quick action above.</Text>}
        <Text style={s.updated}>Updated {updated} · Numbers come from the shared database</Text>
      </View>
    </>}
  </ScrollView>;
}

const s = StyleSheet.create({
 page: { padding: 28, gap: 20, paddingBottom: 50, maxWidth: 1500, width: '100%', alignSelf: 'center' },
 head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 18 },
 eyebrow: { color: '#A87A37', fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 9 },
 title: { fontSize: 26, lineHeight: 34, fontWeight: '700', color: '#56272B' },
 subtitle: { fontSize: 15, lineHeight: 22, color: '#6B737E', marginTop: 7 },
 preview: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: '#E8C9BD', backgroundColor: '#FFFDF9', padding: 14, borderRadius: 10 },
 previewText: { fontSize: 14, color: '#9E1B20', fontWeight: '600' },
 welcome: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 15, backgroundColor: '#FFF4DF', borderWidth: 1, borderColor: '#EDDBB7', borderRadius: 16, padding: 20 },
 step: { flexDirection: 'row', alignItems: 'center', gap: 10, flexGrow: 1 },
 stepNumber: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFDF8', borderWidth: 1, borderColor: '#E6C58E', justifyContent: 'center', alignItems: 'center' },
 stepDigit: { fontSize: 16, fontWeight: '700', color: '#9E1B20' }, stepCopy: { gap: 3 },
 stepTitle: { fontSize: 14, fontWeight: '600', color: '#633D2C' }, stepHint: { fontSize: 12, color: '#8A7364' },
 section: { fontSize: 19, fontWeight: '700', color: '#423238' },
 taskGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
 task: { flexDirection: 'row', alignItems: 'center', gap: 14, flexGrow: 1, flexBasis: 300, borderRadius: 14, padding: 20, backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#E8E0D6', minHeight: 105 },
 icon: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
 taskTitle: { fontSize: 16, fontWeight: '600', color: '#463438', lineHeight: 22 },
 taskHint: { fontSize: 13, color: '#76747A', lineHeight: 20, marginTop: 4 },
 refresh: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44 },
 summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
 stat: { flex: 1, minWidth: 180, backgroundColor: '#FFFDF9', borderRadius: 12, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 16, borderWidth: 1, borderColor: '#E8E0D6' },
 statValue: { fontSize: 27, fontWeight: '700', color: '#453338' }, statLabel: { fontSize: 13, color: '#6F737B', marginTop: 5 },
 chart: { backgroundColor: '#FFFDF9', borderRadius: 16, padding: 24, borderWidth: 1, borderColor: '#E8E0D6', gap: 6 },
 barRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48 }, barLabel: { width: 108, fontSize: 13, color: '#5B5360' },
 track: { flex: 1, height: 16, borderRadius: 8, backgroundColor: '#F0ECE8', overflow: 'hidden' }, barValue: { width: 40, textAlign: 'right', color: '#493C42', fontWeight: '700' },
 updated: { fontSize: 11, color: '#8A8490', marginTop: 12 }, empty: { fontSize: 13, color: '#8A6A39', padding: 12, backgroundColor: '#FFF5DF', borderRadius: 8 },
 warning: { backgroundColor: '#FFF0EF', padding: 14, gap: 8, borderRadius: 10 },
});


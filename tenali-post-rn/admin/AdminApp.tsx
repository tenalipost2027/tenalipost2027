import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { AppProviders } from '../src/providers/AppProviders';
import { AdminProvider } from '../src/providers/AdminContext';
import { useAuth } from '../src/providers/AuthContext';
import { SupabaseService } from '../src/services/supabaseService';
import { DesktopAdminContext } from '../src/shared/TenaliTopAppBar';
import { AdminSignInLayout } from '../src/features/auth/AdminSignInLayout';
import { AdminLogin } from './AdminLogin';
import { AppConstants } from '../src/core/constants';
import { adminNotices } from '../src/shared/AdminControls';
import { VideoPlayerScreen } from '../src/features/videos/VideoPlayerScreen';
import { AdminDashboardScreen } from '../src/features/admin/AdminDashboardScreen';
import { AdminMcqScreen } from '../src/features/admin/AdminMcqScreen';
import { AdminLiveTestsScreen } from '../src/features/admin/AdminLiveTestsScreen';
import { AdminNotesScreen } from '../src/features/admin/AdminNotesScreen';
import { AdminVideosScreen } from '../src/features/admin/AdminVideosScreen';
import { AdminExamsScreen as AdminContentScreen } from '../src/features/admin/AdminExamsScreen';
import { AdminHomeBannersScreen } from '../src/features/admin/AdminHomeBannersScreen';
import { AdminAnnouncementsScreen } from '../src/features/admin/AdminAnnouncementsScreen';
import { AdminStudentsScreen } from '../src/features/admin/AdminStudentsScreen';
import { AdminSuggestionsScreen } from '../src/features/admin/AdminSuggestionsScreen';
import { AdminAuditLogScreen } from '../src/features/admin/AdminAuditLogScreen';
import { AdminSettingsScreen } from '../src/features/admin/AdminSettingsScreen';

const pages = [
  ['AdminDashboard', 'Overview', 'grid-outline', AdminDashboardScreen],
  ['AdminMcq', 'MCQ practice', 'layers-outline', AdminMcqScreen],
  ['AdminLiveTests', 'Live tests', 'timer-outline', AdminLiveTestsScreen],
  ['AdminNotes', 'Study materials', 'book-outline', AdminNotesScreen],
  ['AdminVideos', 'Videos', 'videocam-outline', AdminVideosScreen],
  ['AdminContent', 'Exam categories', 'folder-outline', AdminContentScreen],
  ['AdminHomeBanners', 'Home banners', 'images-outline', AdminHomeBannersScreen],
  ['AdminAnnouncements', 'Announcements', 'megaphone-outline', AdminAnnouncementsScreen],
  ['AdminStudents', 'Students', 'people-outline', AdminStudentsScreen],
  ['AdminSuggestions', 'Suggestions', 'chatbubbles-outline', AdminSuggestionsScreen],
  ['AdminAuditLog', 'Change history', 'list-outline', AdminAuditLogScreen],
  ['AdminSettings', 'App settings', 'settings-outline', AdminSettingsScreen],
] as const;

const Stack = createNativeStackNavigator();


function Workspace() {
  const { signOut } = useAuth();
  const nav = useNavigationContainerRef<any>();
  const [active, setActive] = useState<string>('AdminDashboard');
  const compact = useWindowDimensions().width < 660;
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState<{ message: string; kind: 'success' | 'error' } | null>(null);
  useEffect(() => adminNotices.subscribe(setNotice), []);
  useEffect(() => {
    const handle = (event: PromiseRejectionEvent) => {
      event.preventDefault();
      adminNotices.show(event.reason?.message || 'This action could not be completed. Please try again.', 'error');
    };
    window.addEventListener('unhandledrejection', handle);
    return () => window.removeEventListener('unhandledrejection', handle);
  }, []);
  const guidance: Record<string, string> = {
    AdminMcq: '1. Create a subject folder    2. Add a chapter and language    3. Add questions, then publish',
    AdminLiveTests: '1. Create a test    2. Add questions    3. Publish when ready    4. Close the test and release results',
    AdminNotes: '1. Create a folder    2. Upload a PDF    3. Choose whether students can download it    4. Publish',
    AdminVideos: '1. Choose an exam    2. Create a folder    3. Add a YouTube link or playlist',
    AdminHomeBanners: 'Upload a wide poster. Published posters appear below Mission 2027 on the student home screen.',
    AdminAnnouncements: 'Write a short notice and publish it. Students see it in their notifications.',
    AdminStudents: 'View registered students. Suspending an account blocks access to learning content.',
    AdminSettings: 'Change these settings, then choose Save. They apply to the student app.',
    AdminContent: 'Create the exam categories used to organise videos.',
  };
  const collapsed = compact && !expanded;
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={[styles.rail, { width: collapsed ? 64 : 226 }]}>
        <TouchableOpacity style={styles.brand} disabled={!compact} accessibilityLabel="Toggle menu"
          onPress={() => setExpanded(!expanded)}>
          {compact ? <Ionicons name="menu" size={24} color="white" /> :
            <Image source={require('../assets/images/tenali_post_logo.png')} style={{ width: 38, height: 38, borderRadius: 19 }} />}
          {!collapsed && <View><Text style={styles.name}>TENALI POST</Text><Text style={styles.caption}>Administration</Text></View>}
        </TouchableOpacity>
        <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 1, paddingVertical: 6 }}>
          {pages.map(([route, label, icon], i) => (
            <React.Fragment key={route}>
              {!collapsed && [1,6,10].includes(i) && <Text style={styles.section}>{i === 1 ? 'LEARNING' : i === 6 ? 'COMMUNITY' : 'SYSTEM'}</Text>}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
                accessibilityState={{ selected: active === route }}
                style={[styles.link, active === route && styles.selected]}
                onPress={() => {
                  setExpanded(false);
                  setNotice(null);
                  if (active !== route) nav.resetRoot({ index: route === 'AdminDashboard' ? 0 : 1,
                    routes: route === 'AdminDashboard' ? [{ name: route }] : [{ name: 'AdminDashboard' }, { name: route }] });
                }}>
                <Ionicons name={icon} size={20} color={active === route ? '#ffda82' : '#d3dfed'} />
                {!collapsed && <Text style={styles.label}>{label}</Text>}
              </TouchableOpacity>
            </React.Fragment>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.link} onPress={signOut} accessibilityLabel="Sign out" accessibilityRole="button">
          <Ionicons name="log-out-outline" size={20} color="white" />
          {!collapsed && <Text style={styles.label}>Sign out</Text>}
        </TouchableOpacity>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {notice && <View accessibilityRole="alert" style={{ padding: 14, backgroundColor: notice.kind === 'error' ? '#FEE2E2' : '#DCFCE7', flexDirection: 'row', gap: 12 }}>
          <Text style={{ flex: 1, fontSize: 15, color: '#172034' }}>{notice.message}</Text>
          <TouchableOpacity accessibilityLabel="Dismiss message" onPress={() => setNotice(null)}><Text>✕</Text></TouchableOpacity>
        </View>}
        {guidance[active] && <View style={{ paddingHorizontal: 20, paddingVertical: 12, backgroundColor: '#FFF5DB', borderBottomWidth: 1, borderBottomColor: '#EDD8A8' }}>
          <Text style={{ fontSize: 14, lineHeight: 22, color: '#5B431B' }}>{guidance[active]}</Text>
        </View>}
        <DesktopAdminContext.Provider value>
          <NavigationContainer ref={nav} onStateChange={() => setActive(nav.getCurrentRoute()?.name || '')}>
            <Stack.Navigator screenOptions={{ headerShown: false, animation: 'none' }}>
              {pages.map(([name,,, component]) => <Stack.Screen key={name} name={name} component={component} />)}
              <Stack.Screen name="VideoPlayer" component={VideoPlayerScreen} />
            </Stack.Navigator>
          </NavigationContainer>
        </DesktopAdminContext.Provider>
      </View>
    </View>
  );
}

function Gate() {
  const { user, restoreSession, signOut } = useAuth();
  const [ready, setReady] = useState(false);
  const [verified, setVerified] = useState('');
  const currentId = React.useRef<string | undefined>(undefined);
  currentId.current = user?.id;
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    let unsubscribe: (() => void) | undefined;
    async function start() {
      await SupabaseService.initialize(undefined, undefined, 'admin');
      const client = SupabaseService.client;
      if (!client) throw new Error();
      if (!live) return;
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && session && currentId.current && session.user.id !== currentId.current)) {
          setVerified('');
          window.location.reload();
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
      await restoreSession();
      if (live) setReady(true);
    }
    const deadline = setTimeout(() => { if (live) setError('Authentication is taking too long. Check your connection and retry.'); }, 20000);
    start().catch(() => { if (live) setError('Unable to connect to authentication.'); }).finally(() => clearTimeout(deadline));
    return () => { live = false; clearTimeout(deadline); unsubscribe?.(); };
  }, []);

  useEffect(() => {
    const client = SupabaseService.client;
    if (!ready || !user || !client) return;
    let live = true;
    let confirmed = false;
    const denyError = (msg: string) => Object.assign(new Error(msg), { authDenied: true });
    const check = async () => {
      const { data, error: authError } = await client.auth.getUser();
      if (authError) {
        if ((authError as any).status === 401 || (authError as any).status === 403) {
          throw denyError('Administrator session expired.');
        }
        throw authError;
      }
      if (data.user?.id !== user.id ||
          data.user.email?.toLowerCase() !== AppConstants.authorizedAdminEmail.toLowerCase()) {
        throw denyError('Unauthorized account.');
      }
      const { data: verifiedToken, error: tokenError } = await client.auth.getClaims();
      const claims = verifiedToken?.claims;
      if (tokenError) {
        if ((tokenError as any).status === 401 || (tokenError as any).status === 403) {
          throw denyError('Administrator session expired.');
        }
        throw tokenError;
      }
      if (claims?.sub !== user.id ||
          !claims.amr?.some(entry => (typeof entry === 'string' ? entry : entry.method) === 'password')) {
        throw denyError('Password sign-in required');
      }
      const { data: allowed, error: roleError } = await client.rpc('is_admin');
      if (roleError) {
        if ((roleError as any).status === 401 || (roleError as any).status === 403 || roleError.code === '42501') {
          throw denyError('Administrator access denied.');
        }
        throw roleError;
      }
      if (allowed !== true) throw denyError('denied');
      confirmed = true;
      if (live) { setError(''); setVerified(user.id); }
    };
    const verify = () => check().catch((err: any) => {
      if (!live) return;
      // Only lock out an already-verified admin on explicit auth denial, not transient network hiccups.
      if (!confirmed || err?.authDenied) {
        setVerified('');
        setError('Administrator access could not be verified. Sign in with an authorised account or retry.');
      }
    });
    void verify();
    const interval = setInterval(verify, 300_000);
    return () => { live = false; clearInterval(interval); };
  }, [ready, user?.id]);

  if (error) return <View style={styles.center}>
    <Text style={{ fontSize: 18, fontWeight: '600', textAlign: 'center', maxWidth: 420 }}>{error}</Text>
    <TouchableOpacity style={styles.action} onPress={() => window.location.reload()}><Text style={styles.label}>Retry</Text></TouchableOpacity>
    {user && <TouchableOpacity style={styles.action} onPress={signOut}><Text style={styles.label}>Sign out</Text></TouchableOpacity>}
  </View>;
  if (ready && !user) return <AdminLogin />;
  if (!user || verified !== user.id) return <AdminSignInLayout title="Opening administration" description="Checking your session and administrator access."><p role="status">Connecting securely…</p></AdminSignInLayout>;
  return <AdminProvider><Workspace /></AdminProvider>;
}

export default function AdminApp() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  if (!fontsLoaded && !fontError) return <AdminSignInLayout title="Opening administration" description="Preparing your workspace."><p role="status">Loading…</p></AdminSignInLayout>;
  return <SafeAreaProvider><AppProviders adminMode><Gate /></AppProviders></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: '#faf7ee' },
  rail: { backgroundColor: '#13243a', paddingHorizontal: 9, paddingBottom: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 11, height: 66, borderBottomColor: '#34465c', borderBottomWidth: 1 },
  name: { fontSize: 16, fontWeight: '800', letterSpacing: 0.7, color: 'white' },
  caption: { fontSize: 12, marginTop: 3, color: '#c0cede' },
  section: { color: '#9caec4', fontSize: 10, fontWeight: '700', letterSpacing: 1.4, marginTop: 10, marginBottom: 3, marginLeft: 13 },
  link: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12, paddingHorizontal: 13, borderRadius: 8 },
  selected: { backgroundColor: '#304965' },
  label: { fontSize: 14, fontWeight: '500', color: 'white' },
  action: { backgroundColor: '#13243a', padding: 14, borderRadius: 8 },
});

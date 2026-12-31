import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { AppColors, AppStyles } from '../../core/theme';
import { DataSync } from '../../core/utils/dataSync';
import { useAuth } from '../../providers/AuthContext';
import { useLiveTest } from '../../providers/LiveTestContext';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { useNotifications } from '../../providers/NotificationContext';
import { isLiveTestOngoing } from '../../models';
import { WordmarkFooter } from '../../shared/WordmarkFooter';
import { TestimonialMarquee } from '../../shared/TestimonialMarquee';
import {
  getLocalDateKey,
  StreakService,
  UserStreakStats,
} from '../../services/streakService';
import {
  HomeBanner,
  HomeBannerCategory,
  HomeBannerService,
} from '../../services/homeBannerService';

const BANNER_CATEGORY_LABELS: Record<HomeBannerCategory, string> = {
  topper: '🏆 1st Ranker',
  festival: '🎉 Wishes',
  announcement: '📢 Notice',
};

interface Props {
  onSelectTab: (tab: string) => void;
}

export const HomeScreen: React.FC<Props> = ({ onSelectTab }) => {
  const navigation = useNavigation<any>();
  const { user, isAdmin } = useAuth();
  const { liveTests, loadLiveTests } = useLiveTest();
  const { settings, liveTests: lmsLiveTests, loadPublicSettings, loadLiveTestCatalog } = useLmsAdmin();
  const { loadAnnouncements } = useNotifications();
  const [streakStats, setStreakStats] = useState<UserStreakStats>({
    loginCount: 0,
    practiceCount: 0,
    currentStreak: 0,
    bestStreak: 0,
    lastActiveDate: null,
    lastPracticeDate: null,
  });
  const [bannerWidth, setBannerWidth] = useState(0);
  const [activeSlide, setActiveSlide] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const bannerScrollRef = useRef<ScrollView>(null);
  const activeSlideRef = useRef(0);
  const [heroWidth, setHeroWidth] = useState(0);
  const [heroSlide, setHeroSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [customBanners, setCustomBanners] = useState<HomeBanner[]>([]);
  const heroScrollRef = useRef<ScrollView>(null);
  const livePulse = useRef(new Animated.Value(1)).current;

  const refreshHome = useCallback(async () => {
    loadPublicSettings();
    loadLiveTestCatalog();
    loadLiveTests();
    loadAnnouncements(user?.id, isAdmin);
    HomeBannerService.fetchActiveBanners()
      .then((list) => setCustomBanners(list))
      .catch(() => {});
    if (user?.id) {
      const stats = await StreakService.recordDailyVisit(user.id);
      setStreakStats(stats);
    } else {
      const stats = await StreakService.getStats(null);
      setStreakStats(stats);
    }
  }, [user?.id, isAdmin]);

  useEffect(() => {
    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(livePulse, {
          toValue: 0.35,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(livePulse, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    pulseAnim.start();
    return () => pulseAnim.stop();
  }, [livePulse]);

  useEffect(() => {
    refreshHome();
    return DataSync.subscribe((topic) => {
      if (
        topic === 'all' ||
        topic === 'settings' ||
        topic === 'announcements'
      ) {
        refreshHome();
      }
    });
  }, [refreshHome]);

  useFocusEffect(
    useCallback(() => {
      refreshHome();
    }, [refreshHome])
  );

  useEffect(() => {
    if (bannerWidth <= 0 || bannerPaused) return;
    const timer = setInterval(() => {
      const next = (activeSlideRef.current + 1) % 2;
      activeSlideRef.current = next;
      setActiveSlide(next);
      bannerScrollRef.current?.scrollTo({ x: next * bannerWidth, animated: true });
    }, 3500);
    return () => clearInterval(timer);
  }, [bannerWidth, bannerPaused]);

  useEffect(() => {
    if (!bannerPaused) return;
    const resumeTimer = setTimeout(() => setBannerPaused(false), 3000);
    return () => clearTimeout(resumeTimer);
  }, [bannerPaused]);

  const handleBannerScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setBannerPaused(false);
    if (bannerWidth <= 0) return;
    const idx = Math.round(e.nativeEvent.contentOffset.x / bannerWidth);
    if (idx >= 0 && idx < 2) {
      activeSlideRef.current = idx;
      if (idx !== activeSlide) setActiveSlide(idx);
    }
  };

  const goToSlide = (index: number) => {
    setActiveSlide(index);
    if (bannerWidth > 0) {
      bannerScrollRef.current?.scrollTo({ x: index * bannerWidth, animated: true });
    }
  };

  const hasActiveLiveTest =
    settings.liveTestEnabled &&
    (liveTests.some((t) => isLiveTestOngoing(t)) ||
      lmsLiveTests.some((t) => t.status === 'live'));

  const defaultHeroSlides = [
    ...(settings.liveTestEnabled
      ? [
          {
            colors: ['#0F172A', '#1E3A8A'] as [string, string],
            pillBg: 'rgba(255, 255, 255, 0.15)',
            pillBorder: 'rgba(255, 255, 255, 0.25)',
            pillTextColor: '#FFFFFF',
            pillLabel: 'LIVE MOCK TESTS',
            showPulseDot: hasActiveLiveTest,
            title: 'TENALI POST Free Mock Test',
            subtitle: 'Attempt timed & untimed tests and check your All-India Merit Rank.',
            subtitleColor: '#CBD5E1',
            arrowBg: '#FFFFFF',
            arrowColor: '#0F172A',
            targetTab: 'LiveTestsTab',
          },
        ]
      : []),
    ...(settings.notesEnabled ? [{
      colors: ['#7F1D1D', '#B91C1C'] as [string, string],
      pillBg: '#FEF08A',
      pillBorder: 'transparent',
      pillTextColor: '#7F1D1D',
      pillLabel: 'FREE PDF NOTES',
      showPulseDot: false,
      title: 'Complete Postal Exam Notes',
      subtitle: 'Download chapter-wise PDFs for GDS, MTS, Postman & PA/SA exams.',
      subtitleColor: '#FEE2E2',
      arrowBg: '#FEF08A',
      arrowColor: '#7F1D1D',
      targetTab: 'NotesTab',
    }] : []),
    ...(settings.videosEnabled ? [{
      colors: ['#064E3B', '#047857'] as [string, string],
      pillBg: '#FEF08A',
      pillBorder: 'transparent',
      pillTextColor: '#064E3B',
      pillLabel: 'VIDEO CLASSES',
      showPulseDot: false,
      title: 'Free Concept & PYQ Videos',
      subtitle: 'Watch topic-wise lectures and previous year paper solutions.',
      subtitleColor: '#D1FAE5',
      arrowBg: '#FEF08A',
      arrowColor: '#064E3B',
      targetTab: 'VideosTab',
    }] : []),
  ];

  const totalHeroSlides = customBanners.length + defaultHeroSlides.length;

  useEffect(() => {
    if (heroSlide >= totalHeroSlides && totalHeroSlides > 0) {
      setHeroSlide(0);
      heroScrollRef.current?.scrollTo({ x: 0, animated: false });
    }
  }, [totalHeroSlides, heroSlide]);

  useEffect(() => {
    if (heroWidth <= 0 || heroPaused || totalHeroSlides <= 1) return;
    const timer = setInterval(() => {
      setHeroSlide((prev) => {
        const next = (prev + 1) % totalHeroSlides;
        heroScrollRef.current?.scrollTo({ x: next * heroWidth, animated: true });
        return next;
      });
    }, 4200);
    return () => clearInterval(timer);
  }, [heroWidth, heroPaused, totalHeroSlides]);

  const handleHeroScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setHeroPaused(false);
    if (heroWidth <= 0) return;
    const idx = Math.round(e.nativeEvent.contentOffset.x / heroWidth);
    if (idx !== heroSlide && idx >= 0 && idx < totalHeroSlides) {
      setHeroSlide(idx);
    }
  };

  const goToHeroSlide = (index: number) => {
    setHeroSlide(index);
    if (heroWidth > 0) {
      heroScrollRef.current?.scrollTo({ x: index * heroWidth, animated: true });
    }
  };

  const handleCustomBannerPress = (banner: HomeBanner) => {
    if (banner.actionType === 'url' && banner.actionTarget) {
      Linking.openURL(banner.actionTarget).catch(() => {});
      return;
    }
    if (banner.actionType === 'screen' && banner.actionTarget) {
      const target = banner.actionTarget.trim();
      const tabMap: Record<string, string> = {
        LiveTests: 'LiveTestsTab',
        LiveTestsTab: 'LiveTestsTab',
        Notes: 'NotesTab',
        NotesTab: 'NotesTab',
        Videos: 'VideosTab',
        VideosTab: 'VideosTab',
        Mcq: 'McqTab',
        McqTab: 'McqTab',
        Home: 'HomeTab',
        HomeTab: 'HomeTab',
      };
      if (tabMap[target]) {
        const tab = tabMap[target];
        const enabled =
          tab === 'McqTab' ? settings.mcqEnabled :
          tab === 'LiveTestsTab' ? settings.liveTestEnabled :
          tab === 'NotesTab' ? settings.notesEnabled :
          tab === 'VideosTab' ? settings.videosEnabled : true;
        if (enabled) onSelectTab(tab);
      } else {
        navigation.navigate(target);
      }
    }
  };

  const practisedToday = streakStats.lastPracticeDate === getLocalDateKey();

  if (settings.maintenanceMode && !isAdmin) {
    return (
      <View style={[AppStyles.screenContainer, styles.maintenance]}>
        <Ionicons name="construct-outline" size={56} color={AppColors.secondaryMaroon} />
        <Text style={styles.maintTitle}>Portal Under Maintenance</Text>
        <Text style={styles.maintSub}>
          We are upgrading TENALI POST with new departmental exam materials. Please check back shortly.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={AppStyles.screenContainer}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scroll}
    >
      {/* Live Notification Ticker */}
      {settings.liveNotificationEnabled && settings.liveNotificationText.trim().length > 0 && (
        <TouchableOpacity
          style={styles.ticker}
          onPress={() => {
            if (settings.liveNotificationLink) {
              Linking.openURL(settings.liveNotificationLink).catch(() => {});
            }
          }}
        >
          <Ionicons name="megaphone" size={16} color={AppColors.surfaceWhite} />
          <Text style={styles.tickerText} numberOfLines={2}>
            {settings.liveNotificationText}
          </Text>
        </TouchableOpacity>
      )}

      {/* Top 4-Slide Banner Carousel (Full-Bleed Image + Welcome + Streak + Practice) */}
      <View
        style={styles.topBannerCard}
        onLayout={(e) => {
          const w = Math.floor(e.nativeEvent.layout.width);
          if (w > 0 && w !== bannerWidth) setBannerWidth(w);
        }}
      >
        <ScrollView
          ref={bannerScrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onTouchStart={() => setBannerPaused(true)}
          onTouchEnd={() => setBannerPaused(false)}
          onScrollBeginDrag={() => setBannerPaused(true)}
          onMomentumScrollEnd={handleBannerScroll}
          onScrollEndDrag={handleBannerScroll}
          scrollEventThrottle={16}
        >
          {/* Slide 1: Full-Bleed TENALI POST Mission Promotion 2027 Banner */}
          <View style={[styles.topImageSlide, bannerWidth > 0 && { width: bannerWidth }]}>
            <Image
              source={require('../../../assets/images/hero_slide_1.jpg')}
              style={styles.welcomeBannerImage}
              resizeMode="cover"
            />
          </View>

          {/* Slide 2: personalized promotion banner */}
          <LinearGradient
            colors={['#610C18', AppColors.primaryNavy, '#B92026']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={[styles.welcomeSlide, { width: bannerWidth }]}
          >
            <View pointerEvents="none" style={styles.halo} />
            <View pointerEvents="none" style={[styles.halo, styles.innerHalo]} />
            <View style={styles.welcomeCopy}>
              <View style={styles.missionRow}>
                <Ionicons name="school" color="#FFDA8A" size={16} />
                <Text style={styles.missionLabel}>MISSION 2027</Text>
              </View>
              <Text style={styles.welcomeHello}>Welcome back,</Text>
              <Text style={styles.welcomeName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {user?.fullName?.trim().split(/\s+/)[0] || 'Aspirant'}!
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.studyAction}
                onPress={() => onSelectTab(
                  settings.mcqEnabled ? 'McqTab' : settings.notesEnabled ? 'NotesTab' : settings.videosEnabled ? 'VideosTab' : 'HomeTab'
                )}
              >
                <Text style={styles.studyLabel}>
                  {settings.mcqEnabled ? (practisedToday ? 'Practice again' : 'Practice MCQs') : settings.notesEnabled ? 'Study materials' : 'Video classes'}
                </Text>
                <Ionicons name="arrow-forward" size={16} color="#FFE5A9" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Daily streak: ${streakStats.currentStreak} days. Open profile`}
              style={styles.award}
              onPress={() => navigation.navigate('Profile')}
            >
              <View style={[styles.ribbon, { left: 26, transform: [{ rotate: '18deg' }] }]} />
              <View style={[styles.ribbon, { right: 26, transform: [{ rotate: '-18deg' }] }]} />
              <LinearGradient colors={['#FFE7A3', '#D8972F', '#FFE8AB']} style={styles.medal}>
                <View style={styles.medalFace}>
                  <View style={styles.medalStars}>
                    <Ionicons name="star" size={9} color="#BC7D20" />
                    <Ionicons name="flame" size={19} color={AppColors.secondaryMaroon} />
                    <Ionicons name="star" size={9} color="#BC7D20" />
                  </View>
                  <Text style={styles.streakNumber} numberOfLines={1} adjustsFontSizeToFit>{streakStats.currentStreak}</Text>
                  <Text style={styles.streakCaption}>DAY STREAK</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </LinearGradient>
        </ScrollView>
      </View>

      {/* Unified Hero Carousel (Custom Image Banners + Default Feature Slides) */}
      {totalHeroSlides > 0 && (
        <View
          onLayout={(e) => {
            const w = Math.floor(e.nativeEvent.layout.width);
            if (w > 0 && w !== heroWidth) setHeroWidth(w);
          }}
        >
          <ScrollView
            ref={heroScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onTouchStart={() => setHeroPaused(true)}
            onTouchEnd={() => setHeroPaused(false)}
            onScrollBeginDrag={() => setHeroPaused(true)}
            onMomentumScrollEnd={handleHeroScroll}
            onScrollEndDrag={handleHeroScroll}
            scrollEventThrottle={16}
          >
            {customBanners.map((banner) => (
              <TouchableOpacity
                key={`custom-${banner.id}`}
                activeOpacity={banner.actionType === 'none' ? 1 : 0.9}
                style={heroWidth > 0 ? { width: heroWidth } : undefined}
                onPress={() => handleCustomBannerPress(banner)}
              >
                <View style={styles.customBannerCard}>
                  <Image
                    source={{ uri: banner.imageUrl }}
                    style={styles.customBannerImage}
                    resizeMode="cover"
                  />
                  <View style={styles.customBannerBadge}>
                    <Text style={styles.customBannerBadgeText}>
                      {BANNER_CATEGORY_LABELS[banner.category] || '📢 Notice'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}

            {defaultHeroSlides.map((slide) => (
              <TouchableOpacity
                key={slide.pillLabel}
                activeOpacity={0.9}
                style={heroWidth > 0 ? { width: heroWidth } : undefined}
                onPress={() => onSelectTab(slide.targetTab)}
              >
                <LinearGradient
                  colors={slide.colors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.liveBanner}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <View
                      style={[
                        styles.livePill,
                        {
                          backgroundColor: slide.pillBg,
                          borderWidth: slide.pillBorder !== 'transparent' ? 1 : 0,
                          borderColor: slide.pillBorder,
                        },
                      ]}
                    >
                      {slide.showPulseDot && (
                        <Animated.View style={[styles.liveDot, { opacity: livePulse }]} />
                      )}
                      <Text style={[styles.livePillText, { color: slide.pillTextColor }]}>
                        {slide.pillLabel}
                      </Text>
                    </View>
                    <Text style={styles.liveTitle}>{slide.title}</Text>
                    <Text style={[styles.liveSub, { color: slide.subtitleColor }]}>
                      {slide.subtitle}
                    </Text>
                  </View>
                  <View style={[styles.liveArrowBtn, { backgroundColor: slide.arrowBg }]}>
                    <Ionicons name="arrow-forward" size={18} color={slide.arrowColor} />
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.heroDotsRow}>
            {Array.from({ length: totalHeroSlides }).map((_, idx) => (
              <TouchableOpacity
                key={idx}
                onPress={() => goToHeroSlide(idx)}
                hitSlop={8}
                style={[styles.heroDot, heroSlide === idx && styles.heroDotActive]}
              />
            ))}
          </View>
        </View>
      )}

      {/* Quick Action Grid */}
      <Text style={styles.sectionHeading}>Study Modules</Text>
      <View style={styles.grid}>
        {settings.mcqEnabled && (
          <QuickModuleCard
            icon="checkmark-done"
            title={'MCQ\nPractice'}
            colors={['#E4405F', '#D92B4E']}
            accentColor="#D92B4E"
            onPress={() => onSelectTab('McqTab')}
          />
        )}
        {settings.notesEnabled && <QuickModuleCard
          icon="book"
          title={'Study\nMaterials'}
          colors={['#6E4F32', '#523820']}
          accentColor="#523820"
          onPress={() => onSelectTab('NotesTab')}
        />}
        {settings.videosEnabled && <QuickModuleCard
          icon="play"
          title={'Video\nClasses'}
          colors={['#2563EB', '#1D4ED8']}
          accentColor="#1D4ED8"
          onPress={() => onSelectTab('VideosTab')}
        />}
        <QuickModuleCard
          icon="notifications"
          title={'Exam\nUpdates'}
          colors={['#32B768', '#1F9650']}
          accentColor="#1F9650"
          onPress={() => navigation.navigate('Notifications')}
        />
      </View>

      <TestimonialMarquee />

      <WordmarkFooter
        year={2027}
        description="Free Coaching & Test Series For Postal LDCE Exams — GDS, MTS, Postman & PA/SA."
        socials={[
          {
            id: 'whatsapp',
            label: 'WhatsApp',
            url: 'https://whatsapp.com/channel/0029Va5gy9Z96H4IdxcRLF2L',
          },
          {
            id: 'telegram',
            label: 'Telegram',
            url: 'https://t.me/+M-7UtBXDJmozMmQ1',
          },
          {
            id: 'youtube',
            label: 'YouTube',
            url: 'https://www.youtube.com/@tenalipost',
          },
          {
            id: 'facebook',
            label: 'Facebook',
            url: 'https://www.facebook.com/share/1FdwbMP8Qu/',
          },
          {
            id: 'instagram',
            label: 'Instagram',
            url: 'https://www.instagram.com/tenalipostalacademy?hvrq=MWV1eDFwbml0am53cA==',
          },
        ]}
      />
    </ScrollView>
  );
};

const QuickModuleCard: React.FC<{
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  colors: [string, string];
  accentColor: string;
  onPress: () => void;
}> = ({ icon, title, colors, accentColor, onPress }) => (
  <TouchableOpacity style={styles.moduleTouch} activeOpacity={0.88} onPress={onPress}>
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.moduleCard}
    >
      <Text style={styles.moduleTitle} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
        {title}
      </Text>
      <View style={styles.moduleFooter}>
        <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
        <View style={styles.moduleBadgeWrap}>
          <View style={styles.moduleCircleDecor} />
          <View style={styles.moduleIconBadge}>
            <Ionicons name={icon} size={20} color={accentColor} />
          </View>
        </View>
      </View>
    </LinearGradient>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 16, paddingBottom: 48, minWidth: 0 },
  maintenance: { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  maintTitle: { fontSize: 20, fontWeight: '600', color: AppColors.primaryNavy },
  maintSub: { fontSize: 14, color: AppColors.textSecondary, textAlign: 'center' },
  ticker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: AppColors.primaryNavy,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tickerText: { flex: 1, color: AppColors.goldGradientStart, fontSize: 12, fontWeight: '500' },
  topBannerCard: {
    width: '100%',
    height: 142,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  topImageSlide: {
    width: '100%',
    height: 142,
  },
  welcomeBannerImage: { width: '100%', height: '100%' },
  welcomeSlide: {
    height: 142, flexDirection: 'row', alignItems: 'center', overflow: 'hidden',
    paddingLeft: 18, paddingRight: 14, gap: 6,
  },
  halo: {
    position: 'absolute', right: -71, top: -65, width: 272, height: 272,
    borderRadius: 136, borderWidth: 1, borderColor: 'rgba(255,216,135,0.28)',
    backgroundColor: 'rgba(84,0,11,0.18)',
  },
  innerHalo: { right: -36, top: -30, width: 202, height: 202, borderRadius: 101 },
  welcomeCopy: { flex: 1, minWidth: 0, paddingTop: 9 },
  missionRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 5 },
  missionLabel: { fontSize: 11, letterSpacing: 1.5, color: '#FFDA8A', fontWeight: '700' },
  welcomeHello: { fontSize: 19, lineHeight: 24, color: AppColors.surfaceWhite, fontWeight: '600' },
  welcomeName: { fontSize: 25, lineHeight: 30, color: '#FFF2CE', fontWeight: '800' },
  studyAction: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  studyLabel: { fontSize: 13, fontWeight: '600', color: '#FFE5A9' },
  award: { width: 102, height: 114, alignItems: 'center', paddingTop: 3 },
  ribbon: {
    position: 'absolute', bottom: 4, width: 25, height: 42,
    backgroundColor: '#E23932', borderColor: '#FFC357', borderLeftWidth: 3, borderRightWidth: 3,
  },
  medal: {
    width: 92, height: 92, padding: 5, borderRadius: 46,
    borderColor: '#FFE7AD', borderWidth: 1, elevation: 4,
  },
  medalFace: {
    flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 42,
    backgroundColor: '#FFF5DA', borderWidth: 1, borderColor: '#AD6C18', paddingBottom: 4,
  },
  medalStars: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  streakNumber: { fontSize: 28, lineHeight: 31, fontWeight: '800', color: AppColors.primaryDark },
  streakCaption: { fontSize: 9, letterSpacing: 0.5, fontWeight: '800', color: AppColors.primaryNavy },
  liveBanner: {
    borderRadius: 18,
    padding: 16,
    minHeight: 120,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  customBannerCard: {
    borderRadius: 18,
    height: 120,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: AppColors.primaryDark,
  },
  customBannerImage: {
    width: '100%',
    height: '100%',
  },
  customBannerBadge: {
    position: 'absolute',
    top: 10,
    left: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  customBannerBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  heroDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  heroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
  heroDotActive: {
    width: 18,
    backgroundColor: '#8B1515',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#EF4444' },
  livePillText: { color: '#0F172A', fontSize: 10, fontWeight: '700' },
  liveTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  liveSub: { color: '#CBD5E1', fontSize: 12 },
  liveArrowBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeading: { fontSize: 16, fontWeight: '600', color: AppColors.primaryNavy },
  grid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  moduleTouch: {
    width: '48%',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  moduleCard: {
    width: '100%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 130,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  moduleTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: AppColors.surfaceWhite,
    flexShrink: 0,
    paddingBottom: 3,
  },
  moduleFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  moduleBadgeWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleCircleDecor: {
    position: 'absolute',
    top: -8,
    right: -6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  moduleIconBadge: {
    width: 40,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

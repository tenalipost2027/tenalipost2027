import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppColors, AppStyles } from '../core/theme';
import { useAuth } from '../providers/AuthContext';
import { SuggestionService } from '../services/suggestionService';

const socialColors = {
  whatsapp: '#25D366',
  telegram: '#0088CC',
  youtube: '#FF0000',
  facebook: '#1877F2',
  instagram: '#D62976',
};

export interface SocialLinkItem {
  id: keyof typeof socialColors;
  label: string;
  url: string;
}

interface Props {
  year?: number;
  description?: string;
  socials?: SocialLinkItem[];
}

const WHATSAPP_NUMBER = '919121478544';

function showAlert(title: string, message: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

export const WordmarkFooter: React.FC<Props> = ({
  year = 2027,
  description,
  socials = [],
}) => {
  const { user } = useAuth();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const [suggestionText, setSuggestionText] = useState('');
  const sending = useRef(false);
  const [submitting, setSubmitting] = useState(false);

  const renderSocialIcon = (id: SocialLinkItem['id']) => {
    if (id === 'whatsapp') {
      return <Ionicons name="logo-whatsapp" size={21} color="#FFFFFF" />;
    }
    if (id === 'telegram') {
      return (
        <FontAwesome5
          name="telegram-plane"
          size={19}
          color="#FFFFFF"
          style={{ marginRight: 2 }}
        />
      );
    }
    if (id === 'facebook') {
      return <FontAwesome5 name="facebook-f" size={21} color="#FFFFFF" />;
    }
    if (id === 'instagram') {
      return (
        <LinearGradient
          colors={['#FCAF45', '#E1306C', '#833AB4']}
          start={{ x: 0, y: 1 }}
          end={{ x: 1, y: 0 }}
          style={styles.instagram}
        >
          <Ionicons name="logo-instagram" size={24} color="#FFFFFF" />
        </LinearGradient>
      );
    }
    return <Ionicons name="logo-youtube" size={21} color="#FFFFFF" />;
  };

  const handleSubmitSuggestion = async () => {
    if (!suggestionText.trim()) {
      showAlert('Suggestion Required', 'Please write your suggestion before submitting.');
      return;
    }
    if (sending.current) return;
    sending.current = true;
    setSubmitting(true);
    try {
      await SuggestionService.submitSuggestion(user, suggestionText);
      setSuggestionText('');
      setSuggestionOpen(false);
      showAlert('Thank You!', 'Your suggestion has been sent to the TENALI POST team.');
    } catch (e: any) {
      showAlert('Error', e?.message ?? String(e));
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Description */}
      {description ? <Text style={styles.description}>{description}</Text> : null}

      {/* Quick Action Links: About Us (modal), Suggestions (modal), Contact Us (WhatsApp) */}
      <View style={styles.actionsRow}>
        <TouchableOpacity activeOpacity={0.75} onPress={() => setAboutOpen(true)}>
          <Text style={styles.actionText}>About Us</Text>
        </TouchableOpacity>
        <Text style={styles.actionDivider}>•</Text>
        <TouchableOpacity activeOpacity={0.75} onPress={() => setSuggestionOpen(true)}>
          <Text style={styles.actionText}>Suggestions</Text>
        </TouchableOpacity>
        <Text style={styles.actionDivider}>•</Text>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => Linking.openURL(`https://wa.me/${WHATSAPP_NUMBER}`).catch(() => {})}
        >
          <Text style={styles.actionText}>Contact Us</Text>
        </TouchableOpacity>
      </View>

      {/* Social links */}
      {socials.length > 0 && (
        <View style={styles.socialRow}>
          {socials.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.85}
              accessibilityRole="link"
              accessibilityLabel={item.label}
              style={[styles.socialBtn, { backgroundColor: socialColors[item.id] }]}
              onPress={() => Linking.openURL(item.url).catch(() =>
                showAlert('Unable to open ' + item.label, 'Please try again in your browser.')
              )}
            >
              {renderSocialIcon(item.id)}
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Copyright */}
      <View style={styles.metaRow}>
        <Text style={styles.metaText}>© {year} TENALI POST</Text>
      </View>

      {/* Large Fading Background Wordmark */}
      <View style={styles.giantWrap} pointerEvents="none">
        <Text style={styles.giantWordmark} numberOfLines={1} adjustsFontSizeToFit>
          <Text style={styles.giantBig}>T</Text>
          <Text style={styles.giantRest}>ENALI </Text>
          <Text style={styles.giantBig}>P</Text>
          <Text style={styles.giantRest}>OST</Text>
        </Text>
        <LinearGradient
          colors={['rgba(250, 247, 238, 0)', 'rgba(250, 247, 238, 0.92)']}
          style={styles.giantFade}
        />
      </View>

      {/* About Us Modal */}
      <Modal visible={aboutOpen} transparent animationType="fade" onRequestClose={() => setAboutOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.aboutBrandRow}>
                <View style={styles.aboutLogoWrap}>
                  <Image
                    source={require('../../assets/images/tenali_post_logo.png')}
                    style={styles.aboutLogo}
                    resizeMode="cover"
                  />
                </View>
                <Text style={styles.modalTitle}>About TENALI POST</Text>
              </View>
              <TouchableOpacity onPress={() => setAboutOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={AppColors.primaryNavy} />
              </TouchableOpacity>
            </View>
            <Text style={styles.aboutBody}>
              TENALI POST is a dedicated{' '}
              <Text style={styles.freeHighlight}>FREE</Text> coaching and exam preparation platform built for India Post departmental aspirants preparing for GDS, MTS, Postman & Mail Guard, PA/SA, LGO, and Inspector Posts (LDCE) examinations.
            </Text>
            <View style={styles.aboutPoints}>
              <Text style={styles.aboutPoint}>• Chapter-wise MCQ practice in multiple languages</Text>
              <Text style={styles.aboutPoint}>• Timed Live Mock Tests with All-India Merit Rank</Text>
              <Text style={styles.aboutPoint}>• Structured Study Materials & PDF Notes</Text>
              <Text style={styles.aboutPoint}>• Concept & Previous Year Question Video Classes</Text>
            </View>
            <Text style={styles.aboutMotto}>Learn • Prepare • Succeed</Text>
            <Text style={{ fontSize: 12, lineHeight: 17, color: AppColors.textMuted, textAlign: 'center' }}>
              Disclaimer: TENALI POST is an independent exam-preparation platform and is not affiliated with, endorsed by, or an official app of India Post or the Government of India.
            </Text>
            <TouchableOpacity style={AppStyles.primaryButton} onPress={() => setAboutOpen(false)}>
              <Text style={AppStyles.primaryButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Suggestions Modal */}
      <Modal visible={suggestionOpen} transparent animationType="fade" onRequestClose={() => { if (!sending.current) setSuggestionOpen(false); }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Send a Suggestion</Text>
              <TouchableOpacity disabled={submitting} onPress={() => setSuggestionOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={AppColors.primaryNavy} />
              </TouchableOpacity>
            </View>
            <Text style={styles.suggestSub}>
              Submitting as {user?.fullName || 'Aspirant'}
              {user?.email ? ` (${user.email})` : ''}
            </Text>
            <TextInput
              style={[AppStyles.input, styles.suggestInput]}
              placeholder="Share your feedback, topic request, or improvement idea..."
              editable={!submitting}
              value={suggestionText}
              onChangeText={setSuggestionText}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={[AppStyles.outlinedButton, { flex: 1 }]}
                onPress={() => setSuggestionOpen(false)}
                disabled={submitting}
              >
                <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[AppStyles.primaryButton, { flex: 1 }, submitting && { opacity: 0.7 }]}
                onPress={handleSubmitSuggestion}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={AppStyles.primaryButtonText}>Submit</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
    paddingTop: 20,
    paddingHorizontal: 14,
    paddingBottom: 4,
    borderTopWidth: 1,
    borderTopColor: AppColors.borderWarmSubtle,
    backgroundColor: AppColors.bgWarm,
    overflow: 'hidden',
  },
  description: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
    color: '#1E293B',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  actionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: AppColors.primaryNavy,
  },
  actionDivider: {
    fontSize: 12,
    color: AppColors.textMuted,
  },
  socialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    width: '100%',
    maxWidth: 292,
  },
  instagram: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  socialBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
  metaRow: {
    marginTop: 16,
    alignItems: 'center',
  },
  metaText: {
    fontSize: 11,
    fontWeight: '600',
    color: AppColors.textMuted,
    letterSpacing: 0.6,
  },
  giantWrap: {
    marginTop: 10,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giantWordmark: {
    textAlign: 'center',
    color: 'rgba(239, 68, 68, 0.28)',
    letterSpacing: 1,
  },
  giantBig: {
    fontSize: 52,
    fontWeight: '800',
  },
  giantRest: {
    fontSize: 40,
    fontWeight: '700',
  },
  giantFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '65%',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: AppColors.primaryNavy,
  },
  aboutBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aboutLogoWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    backgroundColor: AppColors.surfaceWhite,
  },
  aboutLogo: {
    width: '100%',
    height: '100%',
  },
  aboutBody: {
    fontSize: 13,
    lineHeight: 19,
    color: AppColors.textPrimary,
  },
  freeHighlight: {
    fontWeight: '800',
    color: '#DC2626',
    backgroundColor: '#FEF08A',
  },
  aboutPoints: {
    backgroundColor: AppColors.surfaceCream,
    borderRadius: 12,
    padding: 12,
    gap: 5,
  },
  aboutPoint: {
    fontSize: 12.5,
    color: AppColors.textSecondary,
  },
  aboutMotto: {
    fontSize: 12,
    fontWeight: '700',
    color: AppColors.primaryNavy,
    textAlign: 'center',
    letterSpacing: 0.6,
  },
  suggestSub: {
    fontSize: 12,
    color: AppColors.textSecondary,
  },
  suggestInput: {
    minHeight: 100,
    paddingTop: 12,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: 10,
  },
});

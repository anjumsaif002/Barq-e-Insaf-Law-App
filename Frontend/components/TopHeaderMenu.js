import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  TouchableWithoutFeedback,
  Platform,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../context/ThemeContext';
import { useLanguageModal } from '../context/LanguageModalContext';
import { useAppTranslation } from '../utils/translationHelper';

export default function TopHeaderMenu({ role = 'citizen', avatarText = 'BI' }) {
  const router = useRouter();
  const { theme, isDarkMode, toggleTheme } = useAppTheme();
  const { i18n } = useTranslation();
  const { t } = useAppTranslation();
  const { openLanguageModal } = useLanguageModal();
  const [menuVisible, setMenuVisible] = useState(false);

  const currentCode = i18n?.language || 'en';
  const currentLangLabel = currentCode === 'ur' ? 'اردو (Urdu)' : currentCode === 'sd' ? 'سنڌي (Sindhi)' : 'English';
  const currentLangBadge = currentCode === 'ur' ? 'UR' : currentCode === 'sd' ? 'SD' : 'EN';

  const handleOpenLanguageModal = () => {
    setMenuVisible(false);
    if (openLanguageModal) {
      openLanguageModal();
    }
  };

  const handleProfile = () => {
    setMenuVisible(false);
    if (role === 'lawyer') {
      router.push('/(lawyer)/LawyerProfile');
    } else {
      router.push('/(citizen)/Profile');
    }
  };

  const handleToggleTheme = () => {
    setMenuVisible(false);
    toggleTheme();
  };

  const handleSignOut = () => {
    setMenuVisible(false);
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out of Barq-e-Insaf?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            // Accurately sign out and navigate back to role selection
            router.replace('/RoleSelectScreen');
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      {/* Menu Trigger Button */}
      <TouchableOpacity
        style={styles.triggerBtn}
        onPress={() => setMenuVisible(true)}
        activeOpacity={0.8}
        accessibilityLabel="Menu Options"
      >
        <LinearGradient
          colors={
            isDarkMode
              ? ['rgba(255, 149, 0, 0.25)', 'rgba(38, 20, 10, 0.85)']
              : ['#FFF7ED', '#FED7AA']
          }
          style={[
            styles.triggerGradient,
            {
              borderColor: isDarkMode ? 'rgba(255, 160, 40, 0.40)' : 'rgba(217, 119, 6, 0.50)',
              borderWidth: 1.2,
            },
          ]}
        >
          {/* Menu icon - 3 dots */}
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M12 13a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm0-7a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm0 14a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"
              fill={isDarkMode ? '#FFA726' : '#9A3412'}
              stroke={isDarkMode ? '#FFA726' : '#9A3412'}
              strokeWidth={1}
            />
          </Svg>
        </LinearGradient>
      </TouchableOpacity>

      {/* Modal Dropdown */}
      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setMenuVisible(false)}>
          <View style={styles.backdrop}>
            <TouchableWithoutFeedback>
              <View style={[styles.dropdownContainer, !isDarkMode && { borderColor: 'rgba(234, 88, 12, 0.35)', shadowColor: '#EA580C' }]}>
                <BlurView
                  intensity={Platform.OS === 'ios' ? 50 : 75}
                  tint={isDarkMode ? 'dark' : 'light'}
                  style={styles.dropdownBlur}
                >
                  <LinearGradient
                    colors={
                      isDarkMode
                        ? [
                            'rgba(28, 14, 5, 0.95)',
                            'rgba(18, 8, 3, 0.98)',
                            'rgba(10, 4, 2, 0.99)',
                          ]
                        : [
                            'rgba(255, 255, 255, 0.98)',
                            'rgba(254, 245, 235, 0.98)',
                            'rgba(250, 235, 220, 0.99)',
                          ]
                    }
                    style={styles.dropdownContent}
                  >
                    {/* Role header chip inside menu */}
                    <View style={styles.menuHeader}>
                      <View style={[styles.menuAvatar, !isDarkMode && { backgroundColor: 'rgba(234, 88, 12, 0.12)', borderColor: 'rgba(234, 88, 12, 0.35)' }]}>
                        <Text style={[styles.menuAvatarText, !isDarkMode && { color: '#C2410C' }]}>{avatarText}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.menuRoleLabel,
                            { color: isDarkMode ? '#FFFFFF' : '#1F1005' },
                          ]}
                          numberOfLines={1}
                        >
                          {t(`${role.toUpperCase()} PORTAL`)}
                        </Text>
                        <Text style={[styles.menuRoleSub, !isDarkMode && { color: '#C2410C' }]}>{t('Barq-e-Insaf Active')}</Text>
                      </View>
                    </View>

                    <View style={[styles.divider, !isDarkMode && { backgroundColor: 'rgba(234, 88, 12, 0.16)' }]} />

                    {/* Profile Option */}
                    <TouchableOpacity
                      style={styles.menuItem}
                      onPress={handleProfile}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.itemIconCircle, !isDarkMode && { backgroundColor: 'rgba(234, 88, 12, 0.12)', borderColor: 'rgba(234, 88, 12, 0.30)' }]}>
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                          <Path
                            d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z"
                            stroke={isDarkMode ? '#FF9500' : '#C2410C'}
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                      </View>
                      <Text
                        style={[
                          styles.menuItemText,
                          { color: isDarkMode ? '#FFFFFF' : '#1A0C04' },
                        ]}
                      >
                        {t('Profile')}
                      </Text>
                    </TouchableOpacity>

                    {/* Dark Mode / Light Mode Toggle */}
                    <TouchableOpacity
                      style={styles.menuItem}
                      onPress={handleToggleTheme}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.itemIconCircle, !isDarkMode && { backgroundColor: 'rgba(234, 88, 12, 0.12)', borderColor: 'rgba(234, 88, 12, 0.30)' }]}>
                        {isDarkMode ? (
                          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                            {/* Sun icon for switching to light mode */}
                            <Path
                              d="M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72l1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"
                              stroke="#FFA726"
                              strokeWidth={2}
                              strokeLinecap="round"
                            />
                          </Svg>
                        ) : (
                          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                            {/* Moon icon for switching to dark mode */}
                            <Path
                              d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"
                              stroke="#C2410C"
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </Svg>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.menuItemText,
                            { color: isDarkMode ? '#FFFFFF' : '#1A0C04' },
                          ]}
                        >
                          {t(isDarkMode ? 'Light Mode' : 'Dark Mode')}
                        </Text>
                        <Text style={[styles.modeSubText, !isDarkMode && { color: '#78716C' }]}>
                          Current: {isDarkMode ? 'Dark' : 'Light'}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.modePill,
                          {
                            backgroundColor: isDarkMode
                              ? 'rgba(255, 149, 0, 0.2)'
                              : 'rgba(234, 88, 12, 0.15)',
                            borderColor: isDarkMode
                              ? 'rgba(255, 170, 60, 0.35)'
                              : 'rgba(234, 88, 12, 0.35)',
                            borderWidth: 1,
                          },
                        ]}
                      >
                        <Text style={[styles.modePillText, { fontSize: 9, fontWeight: '800', color: isDarkMode ? '#FFA726' : '#C2410C' }]}>
                          {isDarkMode ? 'DARK' : 'LIGHT'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {/* Language Translation Option */}
                    <TouchableOpacity
                      style={styles.menuItem}
                      onPress={handleOpenLanguageModal}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.itemIconCircle, !isDarkMode && { backgroundColor: 'rgba(234, 88, 12, 0.12)', borderColor: 'rgba(234, 88, 12, 0.30)' }]}>
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                          <Path
                            d="M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"
                            stroke={isDarkMode ? '#FF9500' : '#C2410C'}
                            strokeWidth={1.8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.menuItemText,
                            { color: isDarkMode ? '#FFFFFF' : '#1A0C04' },
                          ]}
                        >
                          {t('Language / Translation')}
                        </Text>
                        <Text style={[styles.modeSubText, !isDarkMode && { color: '#78716C' }]}>
                          Current: {currentLangLabel}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.modePill,
                          {
                            backgroundColor: isDarkMode ? 'rgba(255, 149, 0, 0.22)' : 'rgba(234, 88, 12, 0.15)',
                            borderColor: isDarkMode ? 'rgba(255, 170, 60, 0.4)' : 'rgba(234, 88, 12, 0.35)',
                            borderWidth: 1,
                          },
                        ]}
                      >
                        <Text style={[styles.modePillText, { fontSize: 10, fontWeight: '800', color: isDarkMode ? '#FFB74D' : '#C2410C' }]}>
                          {currentLangBadge}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <View style={[styles.divider, !isDarkMode && { backgroundColor: 'rgba(234, 88, 12, 0.16)' }]} />

                    {/* Sign Out */}
                    <TouchableOpacity
                      style={[styles.menuItem, styles.signOutItem]}
                      onPress={handleSignOut}
                      activeOpacity={0.75}
                    >
                      <View
                        style={[
                          styles.itemIconCircle,
                          {
                            backgroundColor: 'rgba(239, 68, 68, 0.18)',
                            borderColor: 'rgba(239, 68, 68, 0.35)',
                          },
                        ]}
                      >
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                          <Path
                            d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"
                            stroke="#EF4444"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                      </View>
                      <Text style={styles.signOutText}>{t('Sign Out')}</Text>
                    </TouchableOpacity>
                  </LinearGradient>
                </BlurView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    zIndex: 99,
  },
  triggerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 149, 0, 0.40)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  triggerGradient: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  dropdownContainer: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 56 : 48,
    right: 18,
    width: 230,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: 'rgba(255, 149, 0, 0.45)',
    shadowColor: '#FF9500',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 12,
  },
  dropdownBlur: {
    width: '100%',
  },
  dropdownContent: {
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
  },
  menuAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 149, 0, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 149, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuAvatarText: {
    color: '#FFB74D',
    fontSize: 12,
    fontWeight: '800',
  },
  menuRoleLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  menuRoleSub: {
    fontSize: 10,
    color: 'rgba(255, 149, 0, 0.75)',
    fontWeight: '600',
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 149, 0, 0.16)',
    marginVertical: 8,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  itemIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 149, 0, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 149, 0, 0.30)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuItemText: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  modeSubText: {
    fontSize: 9.5,
    color: 'rgba(255, 220, 180, 0.55)',
    marginTop: 1,
  },
  modePill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  modePillText: {
    fontSize: 12,
  },
  signOutItem: {
    marginTop: 2,
  },
  signOutText: {
    color: '#EF4444',
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});

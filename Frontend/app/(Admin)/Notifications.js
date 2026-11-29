import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useAppNavigation } from '../../hooks/useAppNavigation';
import { useAppTheme } from '../../context/ThemeContext';
import LanguagePeekingTab from '../../components/LanguagePeekingTab';
import api from '../../constants/api';

const { width } = Dimensions.get('window');

const AVATAR_COLORS = {
  lawyer: '#FF9500',
  citizen: '#38BDF8',
  ngo: '#A855F7',
  media: '#0EA5E9',
  case: '#10B981',
  system: '#F59E0B',
};

const DESTINATION_TAGS = {
  lawyer: 'Advocate Profile',
  citizen: 'Citizen Dossier',
  case: 'Case Matters',
  ngo: 'NGO Directory',
  media: 'Media Registry',
  system: 'System Overview',
};

function getInitials(title = '', entityType = '') {
  // If title has a colon e.g. "New Citizen Registered: Zainab Bibi"
  if (title.includes(':')) {
    const afterColon = title.split(':')[1].trim();
    const clean = afterColon.replace(/^(Advocate|Adv\.|Mr\.|Mrs\.|Ms\.)\s+/i, '').trim();
    const parts = clean.split(' ').filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase();
  }

  // Fallback by entity type
  switch ((entityType || '').toLowerCase()) {
    case 'lawyer': return 'TH';
    case 'citizen': return 'ZB';
    case 'ngo': return 'NC';
    case 'media': return 'KT';
    case 'case': return 'CS';
    default: return 'AD';
  }
}

function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now - d;
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} minutes ago`;
  if (diffHours < 24 && d.getDate() === now.getDate()) {
    return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  }
  if (diffDays === 1 || (diffHours < 48 && d.getDate() === now.getDate() - 1)) {
    return `Yesterday at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }
  return (
    d.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
    ` at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  );
}

export default function AdminNotifications() {
  const router = useRouter();
  const { theme, isDark } = useAppTheme();
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Hardware back returns to Admin Overview
  useAppNavigation({ isHome: false, homeRoute: '/(Admin)' });

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/admin/notifications?limit=50');
      const list = res.data?.notifications || [];

      // Group into Today, Yesterday, Earlier
      const now = new Date();
      const todayList = [];
      const yesterdayList = [];
      const earlierList = [];

      list.forEach((item) => {
        const itemDate = new Date(item.created_at);
        const diffMs = now - itemDate;
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        const entity = (item.entity_type || 'system').toLowerCase();
        const color = AVATAR_COLORS[entity] || '#FF9500';
        const initials = getInitials(item.title, entity);
        const targetLabel = DESTINATION_TAGS[entity] || 'View Section';

        const cardData = {
          id: item.id,
          title: item.title,
          message: item.message,
          entity_type: item.entity_type,
          entity_id: item.entity_id,
          type: item.type,
          initials,
          time: formatRelativeTime(item.created_at),
          avatarColor: color,
          targetLabel,
          isRead: item.is_read,
        };

        if (diffDays === 0 && itemDate.getDate() === now.getDate()) {
          todayList.push(cardData);
        } else if (diffDays <= 1 || itemDate.getDate() === now.getDate() - 1) {
          yesterdayList.push(cardData);
        } else {
          earlierList.push(cardData);
        }
      });

      const grouped = [];
      if (todayList.length > 0) grouped.push({ section: 'Today', data: todayList });
      if (yesterdayList.length > 0) grouped.push({ section: 'Yesterday', data: yesterdayList });
      if (earlierList.length > 0) grouped.push({ section: 'Earlier', data: earlierList });

      setSections(grouped);

      // Automatically mark all as read in PostgreSQL database
      api.put('/admin/notifications/mark-all-read').catch(() => {});
    } catch (err) {
      console.warn('Failed to fetch admin notifications:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchNotifications();
  }, [fetchNotifications]);

  const handleBack = () => {
    router.replace('/(Admin)');
  };

  // Deep-link navigation when clicking on a notification
  const handleNotificationPress = (item) => {
    const entityType = (item.entity_type || '').toLowerCase();
    const entityId = item.entity_id;

    if (entityType === 'lawyer') {
      if (entityId) {
        router.push({
          pathname: '/(Admin)/LawyerDetail',
          params: { id: entityId },
        });
      } else {
        router.push('/(Admin)/LawyerManagement');
      }
    } else if (entityType === 'citizen') {
      if (entityId) {
        router.push({
          pathname: '/(Admin)/CitizenManagement',
          params: { openId: entityId },
        });
      } else {
        router.push('/(Admin)/CitizenManagement');
      }
    } else if (entityType === 'case') {
      // Directs to Admin Overview where active cases are shown
      router.push('/(Admin)');
    } else if (entityType === 'ngo') {
      router.push('/(Admin)/NGOManagement');
    } else if (entityType === 'media') {
      router.push('/(Admin)/MediaManagement');
    } else {
      router.push('/(Admin)');
    }
  };

  const bg = theme.bg;
  const textPrimary = theme.textPrimary;
  const textSecondary = theme.textSecondary;
  const textMuted = theme.textMuted;
  const dividerColor = theme.divider;
  const sectionHeaderColor = isDark ? '#FFA726' : '#1A0F07';
  const headerBg = theme.headerBg;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
      <StatusBar
        barStyle={theme.statusBarStyle}
        translucent
        backgroundColor={theme.statusBarBg}
      />

      {/* Top Header */}
      <View style={[styles.header, { backgroundColor: headerBg }]}>
        <TouchableOpacity
          style={styles.backCircleBtn}
          onPress={handleBack}
          activeOpacity={0.7}
          accessibilityLabel="Back to Admin Dashboard"
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M19 12H5M12 19l-7-7 7-7"
              stroke="#FFA726"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: textPrimary }]}>Activity Notifications</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#FF9500" />
          <Text style={[styles.loadingTxt, { color: textSecondary }]}>
            Loading notifications...
          </Text>
        </View>
      ) : sections.length === 0 ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.emptyContainer}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FF9500" />
          }
        >
          <Text style={[styles.emptyTitle, { color: textPrimary }]}>No notifications yet</Text>
          <Text style={[styles.emptySubtitle, { color: textMuted }]}>
            All citizen registrations, lawyer enrollments, and cases will appear here.
          </Text>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FF9500" />
          }
        >
          {sections.map((sec, sIdx) => (
            <View key={sIdx} style={styles.sectionWrap}>
              <Text style={[styles.sectionTitle, { color: sectionHeaderColor }]}>
                {sec.section}
              </Text>
              {sec.data.map((item, idx) => (
                <TouchableOpacity
                  key={item.id || idx}
                  style={[
                    styles.notifRow,
                    idx < sec.data.length - 1 && {
                      borderBottomColor: dividerColor,
                      borderBottomWidth: 1,
                    },
                  ]}
                  onPress={() => handleNotificationPress(item)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.avatar,
                      {
                        backgroundColor: item.avatarColor + '22',
                        borderColor: item.avatarColor,
                      },
                    ]}
                  >
                    <Text style={[styles.avatarText, { color: item.avatarColor }]}>
                      {item.initials}
                    </Text>
                  </View>

                  <View style={styles.contentWrap}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.nameBold, { color: textPrimary }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                    </View>

                    <Text style={[styles.messageText, { color: textSecondary }]}>
                      {item.message}
                    </Text>

                    <View style={styles.footerRow}>
                      <Text style={[styles.timeText, { color: textMuted }]}>{item.time}</Text>

                      {/* Deep-link Action Pill */}
                      <View
                        style={[
                          styles.actionPill,
                          {
                            backgroundColor: item.avatarColor + '18',
                            borderColor: item.avatarColor + '55',
                          },
                        ]}
                      >
                        <Text style={[styles.actionPillText, { color: item.avatarColor }]}>
                          {item.targetLabel}
                        </Text>
                        <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                          <Path
                            d="M9 18l6-6-6-6"
                            stroke={item.avatarColor}
                            strokeWidth={2.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Floating Language Peeking Pill */}
      <LanguagePeekingTab />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 149, 0, 0.12)',
  },
  backCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 149, 0, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 90,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingTxt: {
    marginTop: 12,
    fontSize: 13,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 260,
  },
  sectionWrap: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 12,
    letterSpacing: 0.2,
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    marginTop: 2,
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  contentWrap: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  nameBold: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  messageText: {
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 6,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '500',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  actionPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});

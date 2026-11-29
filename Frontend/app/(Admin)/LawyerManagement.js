import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StatusBar,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import AppHeader from '../../components/AppHeader';
import BottomNavBar from '../../components/BottomNavBar';
import { useAppNavigation } from '../../hooks/useAppNavigation';
import { useAppTheme } from '../../context/ThemeContext';
import api from '../../constants/api';
import { showConfirm, showMessage } from '../../constants/dialog';

const { width } = Dimensions.get('window');

const STATUSES = ['All', 'Active', 'Suspended'];

export default function LawyerManagement() {
  const router = useRouter();
  const { theme, isDark } = useAppTheme();
  const { bg, cardBg, cardBorder, textPrimary, textSecondary, inputBg, inputBorder } = theme;

  const [lawyers, setLawyers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [actionLoading, setActionLoading] = useState(false);

  // Hardware back returns to Admin Overview
  useAppNavigation({ isHome: false, homeRoute: '/(Admin)' });

  const fetchLawyers = useCallback(async () => {
    try {
      const statusParam = selectedStatus === 'All' ? 'all' : selectedStatus.toLowerCase();
      const res = await api.get(
        `/admin/lawyers?search=${encodeURIComponent(search)}&status=${statusParam}&limit=50`
      );
      if (res.data?.lawyers) {
        setLawyers(res.data.lawyers);
      }
    } catch (err) {
      console.warn('Failed to fetch lawyers:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, selectedStatus]);

  useEffect(() => {
    fetchLawyers();
  }, [fetchLawyers]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLawyers();
  }, [fetchLawyers]);

  // Navigate to LawyerDetail screen
  const handleOpenDetail = (lawyer) => {
    router.push({
      pathname: '/(Admin)/LawyerDetail',
      params: { id: lawyer.id, data: JSON.stringify(lawyer) },
    });
  };

  // Update Advocate Status (Suspend or Activate)
  const handleUpdateStatus = (lawyerId, lawyerName, newStatus) => {
    const isSuspending = newStatus === 'suspended';
    showConfirm(
      `${isSuspending ? 'Suspend' : 'Activate'} Advocate Account`,
      `Are you sure you want to ${isSuspending ? 'suspend' : 'activate'} Advocate ${lawyerName} on the Sindh Bar Council roster?`,
      async () => {
        try {
          setActionLoading(true);
          const res = await api.put(`/admin/lawyers/${lawyerId}/status`, {
            status: newStatus,
            reason: `Administrative oversight: advocate status set to ${newStatus}`,
          });
          showMessage('Status Updated', res.data?.message || 'Advocate status updated successfully.');
          fetchLawyers();
        } catch (err) {
          showMessage('Error', err.response?.data?.message || err.message);
        } finally {
          setActionLoading(false);
        }
      },
      { confirmText: isSuspending ? 'Suspend' : 'Activate', destructive: isSuspending }
    );
  };

  // Remove Advocate
  const handleRemove = (lawyerId, lawyerName) => {
    showConfirm(
      'Remove Advocate',
      `Are you sure you want to remove Advocate ${lawyerName} from the Sindh Bar Council roster? This action is logged.`,
      async () => {
        try {
          setActionLoading(true);
          const res = await api.delete(`/admin/lawyers/${lawyerId}`, {
            data: { reason: 'Advocate removed by Sindh Bar Council administrator' },
          });
          showMessage('Advocate Removed', res.data?.message || 'Advocate successfully removed.');
          fetchLawyers();
        } catch (err) {
          showMessage('Error', err.response?.data?.message || err.message);
        } finally {
          setActionLoading(false);
        }
      },
      { confirmText: 'Remove', destructive: true }
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
      <StatusBar
        barStyle={theme.statusBarStyle}
        translucent
        backgroundColor={theme.statusBarBg}
      />

      <AppHeader
        title="Lawyer Registry"
        showBack={true}
        onBackPress={() => router.replace('/(Admin)')}
        homeRoute="/(Admin)"
        role="admin"
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#FF9500"
            colors={['#FF9500']}
          />
        }
      >
        {/* Search */}
        <View style={[styles.searchBox, { backgroundColor: inputBg, borderColor: inputBorder }]}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <Path
              d="M21 21l-4.35-4.35M19 11a8 8 0 11-16 0 8 8 0 0116 0z"
              stroke="#FF9500"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <TextInput
            style={[styles.searchInput, { color: textPrimary }]}
            placeholder="Search by advocate name, SBC license, district..."
            placeholderTextColor={isDark ? 'rgba(255, 220, 180, 0.35)' : '#9C8E84'}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {STATUSES.map((st) => (
            <TouchableOpacity
              key={st}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    selectedStatus === st
                      ? '#FF9500'
                      : isDark
                      ? 'rgba(25, 12, 5, 0.72)'
                      : '#F0E8DD',
                  borderColor:
                    selectedStatus === st
                      ? '#FFA726'
                      : isDark
                      ? 'rgba(255, 160, 40, 0.22)'
                      : 'rgba(255, 149, 0, 0.20)',
                },
              ]}
              onPress={() => setSelectedStatus(st)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.chipTxt,
                  {
                    color:
                      selectedStatus === st
                        ? '#0A0301'
                        : isDark
                        ? 'rgba(255, 220, 180, 0.65)'
                        : '#6B5442',
                  },
                  selectedStatus === st && styles.chipTxtActive,
                ]}
              >
                {st}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Lawyer Cards */}
        {loading ? (
          <View style={{ paddingTop: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#FF9500" />
            <Text style={{ marginTop: 10, color: textSecondary, fontSize: 13 }}>
              Loading advocates...
            </Text>
          </View>
        ) : lawyers.length === 0 ? (
          <Text style={[styles.emptyTxt, { color: textSecondary }]}>
            No advocates found matching criteria.
          </Text>
        ) : (
          lawyers.map((l) => {
            const isSuspended = (l.status || '').toLowerCase() === 'suspended';
            const badgeColor = isSuspended ? '#ef4444' : '#4ade80';

            return (
              <View
                key={l.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: cardBg,
                    borderColor: cardBorder,
                    shadowColor: theme.cardShadow,
                    elevation: 3,
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.cardTop}
                  onPress={() => handleOpenDetail(l)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.avatar,
                      !isDark && {
                        backgroundColor: 'rgba(234, 88, 12, 0.12)',
                        borderColor: 'rgba(234, 88, 12, 0.4)',
                      },
                    ]}
                  >
                    <Text style={[styles.avatarTxt, !isDark && { color: theme.accent }]}>
                      {(l.name || 'Advocate').slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardName, { color: textPrimary }]}>{l.name}</Text>
                    <Text style={[styles.cardSub, !isDark && { color: theme.sectionHeader }]}>
                      {l.sbc_number || 'SBC-Advocate'} · {l.specialty || 'General Practice'}
                    </Text>
                    <Text style={[styles.cardDistrict, { color: textSecondary }]}>
                      {l.district || l.city || 'Sindh'} ·{' '}
                      {l.experience_years ? `${l.experience_years} yrs exp` : 'Verified Advocate'}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: '#FF9500', marginTop: 3, fontWeight: '700' }}>
                      {l.cases_count ?? 0} Cases Assigned · SBC Verified Advocate
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      { borderColor: badgeColor, backgroundColor: badgeColor + '22' },
                    ]}
                  >
                    <Text style={[styles.statusTxt, { color: badgeColor }]}>
                      {isSuspended ? 'Suspended' : 'Active'}
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Account Actions: View Profile + Suspend / Activate + Remove */}
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[
                      styles.viewBtn,
                      !isDark && {
                        backgroundColor: 'rgba(234, 88, 12, 0.10)',
                        borderColor: 'rgba(234, 88, 12, 0.35)',
                      },
                    ]}
                    onPress={() => handleOpenDetail(l)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.viewBtnTxt, !isDark && { color: theme.sectionHeader }]}>
                      View Profile
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.statusBtn,
                      isSuspended
                        ? {
                            borderColor: 'rgba(74, 222, 128, 0.4)',
                            backgroundColor: 'rgba(74, 222, 128, 0.15)',
                          }
                        : {
                            borderColor: 'rgba(245, 158, 11, 0.4)',
                            backgroundColor: 'rgba(245, 158, 11, 0.15)',
                          },
                    ]}
                    onPress={() =>
                      handleUpdateStatus(l.id, l.name, isSuspended ? 'active' : 'suspended')
                    }
                    activeOpacity={0.8}
                    disabled={actionLoading}
                  >
                    <Text
                      style={[
                        styles.statusBtnTxt,
                        { color: isSuspended ? '#4ade80' : '#f59e0b' },
                      ]}
                    >
                      {isSuspended ? 'Activate' : 'Suspend'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() => handleRemove(l.id, l.name)}
                    activeOpacity={0.8}
                    disabled={actionLoading}
                  >
                    <Text style={styles.removeBtnTxt}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        <View style={{ height: 80 }} />
      </ScrollView>

      {/* Consistent Bottom Nav */}
      <BottomNavBar role="admin" activeTab="lawyers" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 110 },
  searchBox: {
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginBottom: 12,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 12,
    marginLeft: 8,
  },
  filterRow: { marginBottom: 14 },
  chip: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginRight: 8,
    borderWidth: 1,
  },
  chipTxt: { fontSize: 11, fontWeight: '700' },
  chipTxtActive: { fontWeight: '900' },
  card: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.2,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 149, 0, 0.15)',
    borderWidth: 1.5,
    borderColor: '#FF9500',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarTxt: {
    color: '#FF9500',
    fontSize: 15,
    fontWeight: '800',
  },
  cardName: {
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  cardSub: {
    fontSize: 11.5,
    color: '#FF9500',
    marginBottom: 2,
    fontWeight: '700',
  },
  cardDistrict: {
    fontSize: 11,
  },
  statusBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
  },
  statusTxt: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  emptyTxt: {
    textAlign: 'center',
    marginTop: 40,
    fontSize: 13,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 149, 0, 0.12)',
  },
  viewBtn: {
    flex: 1.2,
    backgroundColor: 'rgba(255, 149, 0, 0.15)',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.4)',
  },
  viewBtnTxt: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFB74D',
  },
  statusBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
  },
  statusBtnTxt: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  removeBtn: {
    flex: 0.9,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
  },
  removeBtnTxt: {
    fontSize: 11.5,
    color: '#ef4444',
    fontWeight: '700',
  },
});

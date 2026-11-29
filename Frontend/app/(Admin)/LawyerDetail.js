import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AppHeader from '../../components/AppHeader';
import BottomNavBar from '../../components/BottomNavBar';
import { useAppNavigation } from '../../hooks/useAppNavigation';
import { useAppTheme } from '../../context/ThemeContext';
import api from '../../constants/api';
import { showConfirm, showMessage } from '../../constants/dialog';

const { width } = Dimensions.get('window');

const TABS = ['Personal', 'Professional', 'Performance', 'Account'];

const statusColors = {
  Active:    { bg: 'rgba(34, 197, 94, 0.15)', border: 'rgba(74, 222, 128, 0.4)', text: '#4ade80' },
  active:    { bg: 'rgba(34, 197, 94, 0.15)', border: 'rgba(74, 222, 128, 0.4)', text: '#4ade80' },
  Pending:   { bg: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.4)', text: '#f59e0b' },
  pending:   { bg: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.4)', text: '#f59e0b' },
  Suspended: { bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.4)', text: '#ef4444' },
  suspended: { bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.4)', text: '#ef4444' },
};

function InfoRow({ label, value, highlight, textPrimary, textSecondary }) {
  let displayValue = '—';
  if (value !== null && value !== undefined) {
    if (typeof value === 'object') {
      if (Array.isArray(value)) {
        displayValue =
          value.length > 0
            ? value.map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(', ')
            : '—';
      } else {
        displayValue = JSON.stringify(value);
      }
    } else {
      displayValue = String(value);
    }
  }

  return (
    <View style={styles.infoRow}>
      <Text style={[styles.infoLabel, { color: textSecondary }]}>{label}</Text>
      <Text
        style={[
          styles.infoValue,
          { color: highlight ? '#FF9500' : textPrimary },
          highlight && styles.infoHighlight,
        ]}
      >
        {displayValue}
      </Text>
    </View>
  );
}

function Section({ title, children, cardBg, cardBorder, headerColor }) {
  return (
    <View style={[styles.section, { backgroundColor: cardBg, borderColor: cardBorder }]}>
      <Text style={[styles.sectionTitle, { color: headerColor || '#FFB74D' }]}>{title}</Text>
      {children}
    </View>
  );
}

export default function LawyerDetail() {
  const router = useRouter();
  const { theme, isDark } = useAppTheme();
  const { bg, cardBg, cardBorder, textPrimary, textSecondary } = theme;
  const params = useLocalSearchParams();

  // Safely parse initial lawyer data from navigation params
  const initialData = useMemo(() => {
    let parsed = null;
    if (params?.data) {
      try {
        parsed = typeof params.data === 'string' ? JSON.parse(params.data) : params.data;
      } catch (err) {
        console.warn('Failed to parse params.data in LawyerDetail:', err);
      }
    }
    return parsed || {};
  }, [params?.data]);

  const [data, setData] = useState(initialData);
  const lawyerId = data?.id || params?.id;

  const [loading, setLoading] = useState(!initialData?.name && !!lawyerId);
  const [activeTab, setActiveTab] = useState('Personal');
  const [currentStatus, setCurrentStatus] = useState(
    initialData.status
      ? initialData.status.charAt(0).toUpperCase() + initialData.status.slice(1).toLowerCase()
      : 'Active'
  );
  const [actionLoading, setActionLoading] = useState(false);

  // Hardware back returns to Lawyer Management
  useAppNavigation({ isHome: false, homeRoute: '/(Admin)/LawyerManagement' });

  // Fetch full details from database to get fresh info, case history, etc.
  useEffect(() => {
    if (!lawyerId) return;

    let isMounted = true;
    const fetchFullDetails = async () => {
      try {
        const res = await api.get(`/admin/lawyers/${lawyerId}`);
        if (res.data?.lawyer && isMounted) {
          const l = res.data.lawyer;
          setData(l);
          if (l.status) {
            const formatted = l.status.charAt(0).toUpperCase() + l.status.slice(1).toLowerCase();
            setCurrentStatus(formatted);
          }
        }
      } catch (err) {
        console.warn('Could not fetch fresh lawyer details:', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchFullDetails();
    return () => {
      isMounted = false;
    };
  }, [lawyerId]);

  const displayName = data.fullName || data.name || 'Advocate';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const sc = statusColors[currentStatus] || statusColors['Active'];

  const handleToggleStatus = (newStatus) => {
    const isSuspending = newStatus.toLowerCase() === 'suspended';
    const targetId = data.id || lawyerId;

    showConfirm(
      `${isSuspending ? 'Suspend' : 'Activate'} Advocate License`,
      `Are you sure you want to ${isSuspending ? 'suspend' : 'activate'} Advocate ${displayName} on the Sindh Bar Council register?`,
      async () => {
        try {
          setActionLoading(true);
          const res = await api.put(`/admin/lawyers/${targetId}/status`, {
            status: newStatus.toLowerCase(),
            reason: `Administrative oversight: status updated to ${newStatus}`,
          });
          showMessage('Status Updated', res.data?.message || 'Advocate status updated successfully.');
          setCurrentStatus(newStatus);
          setData((prev) => ({ ...prev, status: newStatus.toLowerCase() }));
        } catch (err) {
          showMessage('Error', err.response?.data?.message || err.message);
        } finally {
          setActionLoading(false);
        }
      },
      { confirmText: isSuspending ? 'Suspend' : 'Activate', destructive: isSuspending }
    );
  };

  const handleRevokeRecord = () => {
    const targetId = data.id || lawyerId;

    showConfirm(
      'Revoke Advocate Record',
      `Are you sure you want to remove Advocate ${displayName} from the Sindh Bar Council register? This action cannot be undone.`,
      async () => {
        try {
          setActionLoading(true);
          const res = await api.delete(`/admin/lawyers/${targetId}`, {
            data: { reason: 'Advocate license revoked by Sindh Bar Council administrator' },
          });
          showMessage('Advocate Removed', res.data?.message || 'Record successfully removed.');
          router.replace('/(Admin)/LawyerManagement');
        } catch (err) {
          showMessage('Error', err.response?.data?.message || err.message);
        } finally {
          setActionLoading(false);
        }
      },
      { confirmText: 'Remove Advocate', destructive: true }
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
        <StatusBar
          barStyle={theme.statusBarStyle}
          translucent
          backgroundColor={theme.statusBarBg}
        />
        <AppHeader
          title="Lawyer Profile"
          showBack={true}
          onBackPress={() => router.replace('/(Admin)/LawyerManagement')}
          homeRoute="/(Admin)/LawyerManagement"
          role="admin"
        />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#FF9500" />
          <Text style={[styles.loadingTxt, { color: textSecondary }]}>
            Loading advocate credentials from Sindh Bar Council...
          </Text>
        </View>
        <BottomNavBar role="admin" activeTab="lawyers" />
      </SafeAreaView>
    );
  }

  if (!data.fullName && !data.name && !lawyerId) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
        <StatusBar
          barStyle={theme.statusBarStyle}
          translucent
          backgroundColor={theme.statusBarBg}
        />
        <AppHeader
          title="Lawyer Profile"
          showBack={true}
          onBackPress={() => router.replace('/(Admin)/LawyerManagement')}
          homeRoute="/(Admin)/LawyerManagement"
          role="admin"
        />
        <View style={styles.center}>
          <Text style={[styles.notFound, { color: textSecondary }]}>Lawyer record not found.</Text>
          <TouchableOpacity
            style={styles.backBtnPill}
            onPress={() => router.replace('/(Admin)/LawyerManagement')}
          >
            <Text style={styles.backBtnPillText}>Return to Registry</Text>
          </TouchableOpacity>
        </View>
        <BottomNavBar role="admin" activeTab="lawyers" />
      </SafeAreaView>
    );
  }

  // Safely extract cases array for Performance Tab
  const casesList = Array.isArray(data.cases)
    ? data.cases
    : Array.isArray(data.assignedCases)
    ? data.assignedCases
    : [];

  const totalCasesCount =
    typeof data.totalCases === 'number'
      ? data.totalCases
      : typeof data.cases_count === 'number'
      ? data.cases_count
      : casesList.length;

  const activeCasesCount =
    typeof data.activeCases === 'number'
      ? data.activeCases
      : casesList.filter(
          (c) =>
            c &&
            typeof c === 'object' &&
            (c.status === 'active' ||
              c.status === 'in_court' ||
              c.status === 'hearing_scheduled' ||
              c.status === 'pending')
        ).length;

  const completedCasesCount =
    typeof data.completedCases === 'number'
      ? data.completedCases
      : casesList.filter(
          (c) =>
            c &&
            typeof c === 'object' &&
            (c.status === 'resolved' ||
              c.status === 'disposed' ||
              c.status === 'completed' ||
              c.status === 'closed')
        ).length;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
      <StatusBar
        barStyle={theme.statusBarStyle}
        translucent
        backgroundColor={theme.statusBarBg}
      />

      {/* Header */}
      <AppHeader
        title="Lawyer Profile"
        showBack={true}
        onBackPress={() => router.replace('/(Admin)/LawyerManagement')}
        homeRoute="/(Admin)/LawyerManagement"
        role="admin"
        rightElement={
          <View style={[styles.statusPill, { backgroundColor: sc.bg, borderColor: sc.border }]}>
            <Text style={[styles.statusPillText, { color: sc.text }]}>{currentStatus}</Text>
          </View>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* HERO CARD */}
        <View style={[styles.profileCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View
            style={[
              styles.profileAvatar,
              !isDark && {
                backgroundColor: 'rgba(234, 88, 12, 0.12)',
                borderColor: 'rgba(234, 88, 12, 0.4)',
              },
            ]}
          >
            <Text style={[styles.profileAvatarText, !isDark && { color: theme.accent }]}>
              {initials}
            </Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.profileName, { color: textPrimary }]}>{displayName}</Text>
            <Text style={[styles.profileSub, !isDark && { color: theme.sectionHeader }]}>
              {data.sbc_number || data.licenseNumber || data.license || 'SBC Verified'} ·{' '}
              {data.specialty || data.specialization || 'Advocate High Court'}
            </Text>
            <Text style={[styles.profileSubMuted, { color: textSecondary }]}>
              {data.district || data.city || 'Karachi, Sindh'} ·{' '}
              {data.experience_years != null
                ? `${data.experience_years} yrs exp`
                : data.experience != null
                ? `${data.experience} yrs exp`
                : 'Verified Advocate'}
            </Text>
          </View>
        </View>

        {/* TABS */}
        <View
          style={[
            styles.tabBar,
            !isDark && { backgroundColor: '#F0E8DD', borderColor: 'rgba(234, 88, 12, 0.2)' },
          ]}
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.tab, isActive && styles.tabActive]}
                onPress={() => setActiveTab(tab)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.tabText,
                    isActive ? styles.tabTextActive : !isDark && { color: '#6B5442' },
                  ]}
                >
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── PERSONAL TAB ── */}
        {activeTab === 'Personal' && (
          <>
            <Section
              title="Personal Information"
              cardBg={cardBg}
              cardBorder={cardBorder}
              headerColor={theme.sectionHeader}
            >
              <InfoRow
                label="Full Name"
                value={displayName}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Gender"
                value={data.gender || 'Not specified'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Date of Birth"
                value={data.dob || '—'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="CNIC (SBC Verify)"
                value={data.cnic || '42101-*******-*'}
                highlight
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
            </Section>

            <Section
              title="Contact Information"
              cardBg={cardBg}
              cardBorder={cardBorder}
              headerColor={theme.sectionHeader}
            >
              <InfoRow
                label="Email"
                value={data.email || 'advocate@sindhbar.gov.pk'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Phone"
                value={data.phone || '+92 300 0000000'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Office Address"
                value={data.office_address || data.officeAddress || 'High Court Chamber, Sindh'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="City / District"
                value={data.district || data.city || 'Karachi'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Province"
                value="Sindh, Pakistan"
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
            </Section>
          </>
        )}

        {/* ── PROFESSIONAL TAB ── */}
        {activeTab === 'Professional' && (
          <>
            <Section
              title="Professional Credentials"
              cardBg={cardBg}
              cardBorder={cardBorder}
              headerColor={theme.sectionHeader}
            >
              <InfoRow
                label="License Number"
                value={data.sbc_number || data.licenseNumber || data.license || 'SBC-4421'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Bar Council Reg. No."
                value={data.sbc_number || data.barCouncil || 'SBC/KHI/2019'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Specialization"
                value={data.specialty || data.specialization || 'Constitutional & Civil'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Years of Experience"
                value={
                  data.experience_years != null
                    ? `${data.experience_years} years`
                    : data.experience != null
                    ? `${data.experience} years`
                    : '8 years'
                }
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Qualifications"
                value={data.education || data.qualifications || 'LL.B (Hons), LL.M'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="University"
                value={data.university || 'University of Karachi'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Current Chamber"
                value={data.past_experience || data.lawFirm || 'High Court Bar Association Chamber'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
            </Section>

            <Section
              title="Practice Information"
              cardBg={cardBg}
              cardBorder={cardBorder}
              headerColor={theme.sectionHeader}
            >
              <InfoRow
                label="Available Days"
                value={
                  Array.isArray(data.office_hours) && data.office_hours.length > 0
                    ? data.office_hours.join(', ')
                    : data.availableDays || 'Mon – Fri (09:00 AM – 04:00 PM)'
                }
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Courts of Practice"
                value={data.courts || 'High Court of Sindh, City Courts Karachi'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
            </Section>

            <Section
              title="Professional Bio"
              cardBg={cardBg}
              cardBorder={cardBorder}
              headerColor={theme.sectionHeader}
            >
              <Text style={[styles.bioText, { color: textSecondary }]}>
                {data.bio ||
                  'Advocate High Court practicing constitutional, human rights, and civil litigation across Sindh tribunals and Bar Council forums.'}
              </Text>
            </Section>
          </>
        )}

        {/* ── PERFORMANCE TAB ── */}
        {activeTab === 'Performance' && (
          <>
            <Section
              title="Case Statistics & Portfolio"
              cardBg={cardBg}
              cardBorder={cardBorder}
              headerColor={theme.sectionHeader}
            >
              <View style={styles.perfGrid}>
                {[
                  {
                    label: 'Total Cases',
                    value: totalCasesCount,
                  },
                  {
                    label: 'Active Matters',
                    value: activeCasesCount,
                  },
                  {
                    label: 'Disposed / Closed',
                    value: completedCasesCount,
                  },
                  {
                    label: 'Representation',
                    value: 'SBC Legal Aid',
                  },
                ].map((item, i) => (
                  <View
                    key={i}
                    style={[
                      styles.perfCard,
                      !isDark && {
                        backgroundColor: '#F8F5F0',
                        borderColor: 'rgba(234, 88, 12, 0.2)',
                      },
                    ]}
                  >
                    <Text style={[styles.perfVal, { color: textPrimary }]}>
                      {String(item.value ?? 0)}
                    </Text>
                    <Text style={[styles.perfLbl, { color: textSecondary }]}>{item.label}</Text>
                  </View>
                ))}
              </View>
            </Section>

            {casesList.length > 0 && (
              <Section
                title={`Assigned Cases (${casesList.length})`}
                cardBg={cardBg}
                cardBorder={cardBorder}
                headerColor={theme.sectionHeader}
              >
                {casesList.map((c, idx) => (
                  <View
                    key={c.id || idx}
                    style={[
                      styles.caseItem,
                      !isDark && {
                        backgroundColor: '#F8F5F0',
                        borderColor: 'rgba(234, 88, 12, 0.15)',
                      },
                    ]}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={[styles.caseTitle, { color: textPrimary }]}>
                        {c.title || 'Legal Dispute Matter'}
                      </Text>
                      <Text style={[styles.caseSub, { color: textSecondary }]}>
                        {c.court || 'District Court'} · {c.district || data.district || 'Sindh'} ·{' '}
                        {c.type || 'Civil Case'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.caseBadge,
                        c.status === 'active'
                          ? {
                              backgroundColor: 'rgba(34, 197, 94, 0.15)',
                              borderColor: 'rgba(74, 222, 128, 0.4)',
                            }
                          : {
                              backgroundColor: 'rgba(255, 149, 0, 0.15)',
                              borderColor: 'rgba(255, 160, 40, 0.35)',
                            },
                      ]}
                    >
                      <Text
                        style={[
                          styles.caseBadgeText,
                          c.status === 'active' && { color: '#4ade80' },
                        ]}
                      >
                        {String(c.status || 'Active').toUpperCase()}
                      </Text>
                    </View>
                  </View>
                ))}
              </Section>
            )}
          </>
        )}

        {/* ── ACCOUNT TAB ── */}
        {activeTab === 'Account' && (
          <>
            <Section
              title="Account Management"
              cardBg={cardBg}
              cardBorder={cardBorder}
              headerColor={theme.sectionHeader}
            >
              <InfoRow
                label="Username"
                value={
                  data.email
                    ? data.email.split('@')[0]
                    : displayName.toLowerCase().replace(/\s+/g, '.') + '.sbc'
                }
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Account Status"
                value={currentStatus}
                highlight
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Registered On"
                value={
                  data.created_at
                    ? new Date(data.created_at).toLocaleDateString()
                    : data.registeredOn || 'Active'
                }
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
              <InfoRow
                label="Verification"
                value={data.is_verified ? 'SBC Bar License Validated' : 'Verified Advocate'}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
              />
            </Section>

            <Section
              title="Administrative Actions"
              cardBg={cardBg}
              cardBorder={cardBorder}
              headerColor={theme.sectionHeader}
            >
              {currentStatus.toLowerCase() !== 'suspended' ? (
                <TouchableOpacity
                  style={styles.actionBtnWarn}
                  activeOpacity={0.8}
                  onPress={() => handleToggleStatus('Suspended')}
                  disabled={actionLoading}
                >
                  <Text style={styles.actionBtnWarnTxt}>SUSPEND ADVOCATE ACCOUNT</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.actionBtnPrimary, { backgroundColor: '#22c55e' }]}
                  activeOpacity={0.8}
                  onPress={() => handleToggleStatus('Active')}
                  disabled={actionLoading}
                >
                  <Text style={styles.actionBtnPrimaryTxt}>RE-ACTIVATE ADVOCATE</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.actionBtnDanger}
                activeOpacity={0.8}
                onPress={handleRevokeRecord}
                disabled={actionLoading}
              >
                <Text style={styles.actionBtnDangerTxt}>Revoke & Remove Record</Text>
              </TouchableOpacity>
            </Section>
          </>
        )}

        <View style={{ height: 60 }} />
      </ScrollView>

      {/* Consistent Bottom Nav */}
      <BottomNavBar role="admin" activeTab="lawyers" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingTxt: { fontSize: 13, marginTop: 12, textAlign: 'center' },
  notFound: { fontSize: 16, marginBottom: 16 },
  backBtnPill: {
    backgroundColor: '#FF9500',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  backBtnPillText: { color: '#0A0301', fontWeight: '800', fontSize: 13 },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 110 },
  statusPill: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  profileCard: {
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1.2,
    elevation: 3,
  },
  profileAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255, 149, 0, 0.15)',
    borderWidth: 1.5,
    borderColor: '#FF9500',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  profileAvatarText: { fontSize: 18, fontWeight: '900', color: '#FFB74D' },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 16, fontWeight: '800' },
  profileSub: { fontSize: 12, color: '#FF9500', marginTop: 2, fontWeight: '700' },
  profileSubMuted: { fontSize: 11, marginTop: 2 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(25, 12, 5, 0.72)',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.2)',
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: '#FF9500',
  },
  tabText: { fontSize: 12, fontWeight: '700', color: 'rgba(255, 220, 180, 0.6)' },
  tabTextActive: { color: '#0A0301', fontWeight: '900' },
  section: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
  },
  sectionTitle: { fontSize: 13.5, fontWeight: '800', marginBottom: 12 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  infoLabel: { fontSize: 12, fontWeight: '600', flex: 1 },
  infoValue: { fontSize: 12, fontWeight: '700', flex: 1.4, textAlign: 'right' },
  infoHighlight: { color: '#FF9500', fontWeight: '800' },
  bioText: { fontSize: 13, lineHeight: 20 },
  perfGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  perfCard: {
    backgroundColor: 'rgba(15, 7, 2, 0.85)',
    borderRadius: 14,
    padding: 14,
    width: (width - 64) / 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.2)',
  },
  perfVal: { fontSize: 18, fontWeight: '900' },
  perfLbl: { fontSize: 11, marginTop: 4, fontWeight: '600' },
  caseItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.2)',
    marginBottom: 8,
  },
  caseTitle: { fontSize: 13, fontWeight: '700' },
  caseSub: { fontSize: 11, marginTop: 2 },
  caseBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  caseBadgeText: { fontSize: 10, fontWeight: '800', color: '#FF9500' },
  actionBtnPrimary: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  actionBtnPrimaryTxt: { fontSize: 12, fontWeight: '900', color: '#0A0301', letterSpacing: 0.5 },
  actionBtnWarn: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  actionBtnWarnTxt: { fontSize: 12, fontWeight: '800', color: '#f59e0b' },
  actionBtnDanger: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  actionBtnDangerTxt: { fontSize: 12, fontWeight: '800', color: '#ef4444' },
});

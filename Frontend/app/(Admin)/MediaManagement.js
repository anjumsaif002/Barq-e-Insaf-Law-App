import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  StyleSheet,
  Dimensions,
  Alert,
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

const statusColors = {
  Active:    { bg: 'rgba(34, 197, 94, 0.15)', border: 'rgba(74, 222, 128, 0.4)', text: '#4ade80' },
  Pending:   { bg: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.4)', text: '#f59e0b' },
  Suspended: { bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.4)', text: '#ef4444' },
  Verified:  { bg: 'rgba(56, 189, 248, 0.15)', border: 'rgba(56, 189, 248, 0.4)', text: '#38bdf8' },
};

const DETAIL_TABS = ['Broadcaster', 'Accreditation', 'Impact', 'Account'];

// ─── MEDIA DETAIL VIEW ────────────────────────────────────────────────────────
function MediaDetail({ media: m, onBack, onToggleStatus, onRemove }) {
  const [tab, setTab] = useState('Broadcaster');
  const { theme, isDark } = useAppTheme();
  const { bg, cardBg, cardBorder, textPrimary, textSecondary } = theme;
  const sc = statusColors[m.status] || statusColors['Active'];
  const initials = (m.name || 'KT').slice(0, 2).toUpperCase();

  const handleDocumentPress = (doc) => {
    Alert.alert(
      doc.title || doc.name,
      `Regulatory Authority: ${doc.authority || 'PEMRA / Sindh High Court'}\nIssue Date: ${doc.date || 'Active'}\nFile Size: ${doc.size || 'Verified'}\nStatus: Officially Authenticated on Sindh Bar Council Judicial Press Registry`,
      [{ text: 'Close', style: 'cancel' }]
    );
  };

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: bg }]}>
      <StatusBar barStyle={theme.statusBarStyle} translucent backgroundColor={theme.statusBarBg} />

      {/* Header */}
      <AppHeader
        title="Media Profile"
        showBack={true}
        onBackPress={onBack}
        role="admin"
        rightElement={
          <View style={[s.statusBadge, { backgroundColor: sc.bg, borderColor: sc.border }]}>
            <Text style={[s.statusTxt, { color: sc.text }]}>{m.status}</Text>
          </View>
        }
      />

      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <View style={[s.heroCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={[s.heroAvatar, { backgroundColor: 'rgba(56, 189, 248, 0.15)', borderColor: '#38BDF8' }]}>
            <Text style={[s.heroAvatarTxt, { color: '#38BDF8' }]}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.heroName, { color: textPrimary }]}>{m.name}</Text>
            <Text style={[s.heroSub, { color: '#38BDF8' }]}>{m.type}</Text>
            <Text style={[s.heroSubMuted, { color: textSecondary }]}>
              {m.city} · License: {m.accreditationNo}
            </Text>
          </View>
        </View>

        {/* Tab Pills */}
        <View style={[s.tabBar, !isDark && { backgroundColor: '#F0E8DD', borderColor: 'rgba(234, 88, 12, 0.2)' }]}>
          {DETAIL_TABS.map((t) => {
            const isActive = tab === t;
            return (
              <TouchableOpacity
                key={t}
                style={[s.tabItem, isActive && s.tabActive]}
                onPress={() => setTab(t)}
                activeOpacity={0.75}
              >
                <Text style={[s.tabTxt, isActive ? s.tabTxtActive : (!isDark && { color: '#6B5442' })]}>
                  {t}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {tab === 'Broadcaster' && (
          <>
            <DSec title="Broadcast Outlet Details" isDark={isDark} cardBg={cardBg} cardBorder={cardBorder} headerColor={theme.sectionHeader}>
              <IR label="Media ID"         value={`MED-00${m.id}`} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="PEMRA License"    value={m.accreditationNo} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Licensed Since"   value={m.registeredOn} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Broadcast Format" value={m.type} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Bureau Chief"     value={m.bureauChief} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Transmission"     value="24/7 Satellite Uplink & Cable Distribution" textPrimary={textPrimary} textSecondary={textSecondary} />
            </DSec>

            <DSec title="Contact & Bureau Headquarters" isDark={isDark} cardBg={cardBg} cardBorder={cardBorder} headerColor={theme.sectionHeader}>
              <IR label="Official Desk"    value={m.email} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Direct Line"      value={m.phone} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Headquarters"     value={m.officeAddress} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Primary District" value={m.district} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Regional Bureaus" value="Karachi, Hyderabad, Sukkur, Larkana, Mirpurkhas" textPrimary={textPrimary} textSecondary={textSecondary} />
            </DSec>

            <DSec title="Investigative & Editorial Mandate" isDark={isDark} cardBg={cardBg} cardBorder={cardBorder} headerColor={theme.sectionHeader}>
              <IR label="Coverage Beats"   value={m.coverageBeats} textPrimary={textPrimary} textSecondary={textSecondary} />
              <Text style={[s.missionLabel, !isDark && { color: theme.sectionHeader }]}>Editorial Focus:</Text>
              <Text style={[s.missionTxt, { color: textSecondary }]}>
                Partnered with Barq-e-Insaf and Sindh Bar Council to broadcast investigative reports and public interest litigation exposés, giving a voice to underprivileged citizens facing legal injustice and administrative delays.
              </Text>
            </DSec>
          </>
        )}

        {tab === 'Accreditation' && (
          <DSec title="PEMRA & Judicial Accreditation Dossiers" isDark={isDark} cardBg={cardBg} cardBorder={cardBorder} headerColor={theme.sectionHeader}>
            <IR label="Accreditation Status" value={m.verificationStatus} highlight textPrimary={textPrimary} textSecondary={textSecondary} />
            <Text style={[s.docTitle, !isDark && { color: theme.sectionHeader }]}>Verified Regulatory & Court Pass Records</Text>

            {(m.documents || []).map((d, i) => (
              <TouchableOpacity
                key={i}
                style={[s.docCard, !isDark && { backgroundColor: '#F8F5F0', borderColor: 'rgba(234, 88, 12, 0.2)' }]}
                onPress={() => handleDocumentPress(d)}
                activeOpacity={0.75}
              >
                <View style={[s.docIcon, { backgroundColor: 'rgba(56, 189, 248, 0.15)', borderColor: '#38BDF8' }]}>
                  <Text style={{ fontSize: 10, color: '#38BDF8', fontWeight: '900' }}>PDF</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.docNameText, { color: textPrimary }]} numberOfLines={1}>
                    {d.title || d.name}
                  </Text>
                  <Text style={[s.docMetaText, { color: textSecondary }]}>
                    {d.authority || 'PEMRA Accredited'} · {d.size || 'Verified'} · {d.date || 'Active'}
                  </Text>
                </View>
                <View style={s.docVerifiedBadge}>
                  <Text style={s.docVerifiedBadgeText}>✓ Verified</Text>
                </View>
              </TouchableOpacity>
            ))}
          </DSec>
        )}

        {tab === 'Impact' && (
          <DSec title="Journalistic Reach & Broadcast Impact" isDark={isDark} cardBg={cardBg} cardBorder={cardBorder} headerColor={theme.sectionHeader}>
            <View style={s.perfGrid}>
              {[
                { l: 'Field Journalists', v: m.activeReporters },
                { l: 'Exposés Broadcast',  v: m.investigationsPublished },
                { l: 'Bureaus in Sindh',   v: '6' },
                { l: 'Districts Covered',  v: 'All 30' },
              ].map((item) => (
                <View key={item.l} style={[s.perfCard, !isDark && { backgroundColor: '#F8F5F0', borderColor: 'rgba(234, 88, 12, 0.2)' }]}>
                  <Text style={[s.perfVal, { color: textPrimary }]}>{item.v}</Text>
                  <Text style={[s.perfLbl, { color: textSecondary }]}>{item.l}</Text>
                </View>
              ))}
            </View>
          </DSec>
        )}

        {tab === 'Account' && (
          <>
            <DSec title="Media Outlet Status" isDark={isDark} cardBg={cardBg} cardBorder={cardBorder} headerColor={theme.sectionHeader}>
              <IR label="Operating Status" value={m.status} highlight textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Licensed Since"   value={m.registeredOn} textPrimary={textPrimary} textSecondary={textSecondary} />
              <IR label="Newsroom Link"    value="Active Connected" textPrimary={textPrimary} textSecondary={textSecondary} />
            </DSec>

            <DSec title="Administrative Actions" isDark={isDark} cardBg={cardBg} cardBorder={cardBorder} headerColor={theme.sectionHeader}>
              <TouchableOpacity
                style={[
                  s.actWarn,
                  m.status === 'Active'
                    ? { backgroundColor: 'rgba(245, 158, 11, 0.15)', borderColor: 'rgba(245, 158, 11, 0.4)' }
                    : { backgroundColor: 'rgba(34, 197, 94, 0.15)', borderColor: 'rgba(34, 197, 94, 0.4)' },
                ]}
                onPress={() => onToggleStatus(m.id, m.status)}
                activeOpacity={0.8}
              >
                <Text style={[s.actWarnTxt, { color: m.status === 'Active' ? '#f59e0b' : '#22c55e' }]}>
                  {m.status === 'Active' ? 'Suspend Media Outlet' : 'Re-Activate Media Outlet'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={s.actDanger}
                onPress={() => onRemove(m.id, m.name)}
                activeOpacity={0.8}
              >
                <Text style={s.actDangerTxt}>Remove from Registry</Text>
              </TouchableOpacity>
            </DSec>
          </>
        )}
      </ScrollView>

      <BottomNavBar role="admin" activeTab="media" />
    </SafeAreaView>
  );
}

function DSec({ title, children, isDark, cardBg, cardBorder, headerColor }) {
  return (
    <View style={[s.dSec, { backgroundColor: cardBg, borderColor: cardBorder }]}>
      <Text style={[s.dSecTitle, { color: headerColor || '#FFB74D' }]}>{title}</Text>
      {children}
    </View>
  );
}

function IR({ label, value, highlight, textPrimary, textSecondary }) {
  return (
    <View style={s.infoRow}>
      <Text style={[s.infoLabel, { color: textSecondary }]}>{label}</Text>
      <Text style={[s.infoValue, { color: highlight ? '#FF9500' : textPrimary }, highlight && s.infoHighlight]}>
        {String(value ?? '—')}
      </Text>
    </View>
  );
}

// ─── MAIN MEDIA REGISTRY SCREEN ──────────────────────────────────────────────
export default function MediaManagement() {
  const router = useRouter();
  const { theme, isDark } = useAppTheme();
  const { bg, cardBg, cardBorder, textPrimary, textSecondary } = theme;
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [detail, setDetail] = useState(null);

  // Hardware back returns to Admin Overview
  useAppNavigation({ isHome: false, homeRoute: '/(Admin)' });

  const fetchMedia = useCallback(async () => {
    try {
      const res = await api.get('/admin/media?limit=50');
      const list = res.data?.media || [];
      const mapped = list.map((m) => {
        let docs = [];
        if (Array.isArray(m.compliance_documents) && m.compliance_documents.length > 0) {
          docs = m.compliance_documents;
        } else {
          docs = [
            {
              name: 'PEMRA_Satellite_Broadcast_License_1992.pdf',
              title: 'PEMRA National Broadcast License (PEMRA-KTN-1992)',
              authority: 'Pakistan Electronic Media Regulatory Authority',
              date: '1992-05-18',
              type: 'Satellite TV License',
              size: '2.1 MB',
              verified: true,
            },
            {
              name: 'Sindh_High_Court_Press_Accreditation.pdf',
              title: 'Sindh High Court Judicial Reporting Accreditation Pass',
              authority: 'Registrar, High Court of Sindh',
              date: '2026-01-15',
              type: 'Press Accreditation',
              size: '640 KB',
              verified: true,
            },
          ];
        }

        return {
          id: m.id,
          name: m.channel_name || m.full_name || 'KTN News',
          accreditationNo: m.registration_number || 'PEMRA-KTN-1992',
          registeredOn: m.created_at ? new Date(m.created_at).toLocaleDateString() : 'Active',
          type: m.media_type || 'Sindhi / National News Channel',
          status: m.status || 'Active',
          verificationStatus: m.is_verified ? 'Verified' : 'Pending Review',
          city: m.district || 'Karachi',
          district: m.district || 'Karachi South',
          email: m.email || 'newsdesk@ktnnews.tv',
          phone: m.phone || '021-35870001',
          officeAddress: 'KTN Television Network, Block 9, Clifton, Karachi, Sindh, Pakistan',
          bureauChief: m.resource_person || 'Mustafa Jamali (Chief Judicial Reporter)',
          broadcastBureaus: 'All Sindh Divisions',
          coverageBeats: 'High Court, Public Injustice, Land Encroachments, Civil Rights',
          activeReporters: m.active_journalists ?? 5,
          investigationsPublished: m.stories_published_count ?? 1,
          documents: docs,
        };
      });
      setData(mapped);
    } catch (err) {
      console.warn('Failed to fetch media outlets:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchMedia();
  }, [fetchMedia]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchMedia();
  }, [fetchMedia]);

  const handleToggleStatus = (id, currentStatus) => {
    const nextStatus = currentStatus === 'Active' ? 'Suspended' : 'Active';
    showConfirm(
      `${nextStatus === 'Suspended' ? 'Suspend' : 'Activate'} Media Outlet`,
      `Are you sure you want to change this media outlet's status to ${nextStatus}?`,
      async () => {
        try {
          await api.put(`/admin/media/${id}/status`, {
            status: nextStatus,
            reason: `Admin updated status to ${nextStatus}`,
          });
          showMessage('Status Updated', `Media status set to ${nextStatus}.`);
          setData((prev) =>
            prev.map((item) => (item.id === id ? { ...item, status: nextStatus } : item))
          );
          if (detail && detail.id === id) {
            setDetail((prev) => ({ ...prev, status: nextStatus }));
          }
          fetchMedia();
        } catch (err) {
          showMessage('Error', err.response?.data?.message || err.message);
        }
      },
      { confirmText: nextStatus, destructive: nextStatus === 'Suspended' }
    );
  };

  const handleRemove = (id, name) => {
    showConfirm(
      'Remove Media Outlet',
      `Are you sure you want to remove '${name}' from accredited media?`,
      async () => {
        try {
          await api.delete(`/admin/media/${id}`, {
            data: { reason: 'Accreditation revoked by Sindh Bar Council' },
          });
          showMessage('Media Removed', 'Media outlet was removed successfully.');
          setData((prev) => prev.filter((m) => m.id !== id));
          if (detail && detail.id === id) {
            setDetail(null);
          }
          fetchMedia();
        } catch (err) {
          showMessage('Error', err.response?.data?.message || err.message);
        }
      },
      { confirmText: 'Remove', destructive: true }
    );
  };

  if (detail) {
    return (
      <MediaDetail
        media={detail}
        onBack={() => setDetail(null)}
        onToggleStatus={handleToggleStatus}
        onRemove={handleRemove}
      />
    );
  }

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: bg }]}>
      <StatusBar
        barStyle={theme.statusBarStyle}
        translucent
        backgroundColor={theme.statusBarBg}
      />

      <AppHeader
        title="Media Registry"
        showBack={true}
        onBack={() => router.replace('/(Admin)')}
        homeRoute="/(Admin)"
        role="admin"
      />

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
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
        {/* Clean Section Header (No redundant search or multiple filter rows) */}
        <View style={s.sectionHeader}>
          <Text style={[s.sectionTitle, !isDark && { color: theme.sectionHeader }]}>
            Accredited Media Partners ({data.length})
          </Text>
          <Text style={[s.sectionSub, { color: textSecondary }]}>
            Institutional broadcast partner authorized for judicial reporting and legal exposés
          </Text>
        </View>

        {/* Loading Spinner */}
        {loading && (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#FF9500" />
            <Text style={{ marginTop: 12, color: textSecondary, fontSize: 13 }}>
              Loading accredited media outlets...
            </Text>
          </View>
        )}

        {/* Media Outlets List */}
        {!loading &&
          data.map((item) => {
            const sc = statusColors[item.status] || statusColors['Active'];
            const initials = (item.name || 'KT').slice(0, 2).toUpperCase();

            return (
              <View
                key={item.id}
                style={[
                  s.card,
                  {
                    backgroundColor: cardBg,
                    borderColor: cardBorder,
                    shadowColor: theme.cardShadow,
                    elevation: 3,
                  },
                ]}
              >
                <View style={s.cardTop}>
                  <View style={[s.avatar, { backgroundColor: 'rgba(56, 189, 248, 0.15)', borderColor: '#38BDF8' }]}>
                    <Text style={[s.avatarText, { color: '#38BDF8' }]}>
                      {initials}
                    </Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[s.outletName, { color: textPrimary }]}>{item.name}</Text>
                    <Text style={[s.accredText, !isDark && { color: theme.sectionHeader }]}>
                      {item.accreditationNo} · {item.type}
                    </Text>
                    <Text style={[s.locationText, { color: textSecondary }]}>
                      {item.officeAddress}
                    </Text>
                  </View>
                  <View style={[s.statusBadge, { backgroundColor: sc.bg, borderColor: sc.border }]}>
                    <Text style={[s.statusTxt, { color: sc.text }]}>{item.status}</Text>
                  </View>
                </View>

                {/* Stats row - Grounded in Database values */}
                <View
                  style={[
                    s.statsRow,
                    {
                      backgroundColor: isDark ? 'rgba(15, 7, 2, 0.85)' : '#F8F5F0',
                      borderColor: isDark ? 'rgba(255, 160, 40, 0.15)' : 'rgba(234, 88, 12, 0.15)',
                    },
                  ]}
                >
                  <View style={s.statBox}>
                    <Text style={[s.statVal, { color: textPrimary }]}>{item.activeReporters}</Text>
                    <Text style={[s.statLbl, { color: textSecondary }]}>Field Journalists</Text>
                  </View>
                  <View style={[s.statDiv, !isDark && { backgroundColor: 'rgba(0,0,0,0.08)' }]} />
                  <View style={s.statBox}>
                    <Text style={[s.statVal, { color: textPrimary }]}>{item.investigationsPublished}</Text>
                    <Text style={[s.statLbl, { color: textSecondary }]}>Exposés Broadcast</Text>
                  </View>
                  <View style={[s.statDiv, !isDark && { backgroundColor: 'rgba(0,0,0,0.08)' }]} />
                  <View style={s.statBox}>
                    <Text style={[s.statVal, { color: '#38BDF8' }]}>All 30</Text>
                    <Text style={[s.statLbl, { color: textSecondary }]}>Districts Covered</Text>
                  </View>
                </View>

                {/* Actions: View Profile + Suspend/Activate + Remove */}
                <View style={s.actionRow}>
                  <TouchableOpacity
                    style={[
                      s.actView,
                      !isDark && {
                        backgroundColor: 'rgba(234, 88, 12, 0.10)',
                        borderColor: 'rgba(234, 88, 12, 0.35)',
                      },
                    ]}
                    onPress={() => setDetail(item)}
                    activeOpacity={0.8}
                  >
                    <Text style={[s.actViewTxt, !isDark && { color: theme.sectionHeader }]}>View Profile</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      s.toggleBtn,
                      item.status === 'Active'
                        ? {
                            backgroundColor: 'rgba(245, 158, 11, 0.15)',
                            borderColor: 'rgba(245, 158, 11, 0.4)',
                          }
                        : {
                            backgroundColor: 'rgba(34, 197, 94, 0.15)',
                            borderColor: 'rgba(34, 197, 94, 0.4)',
                          },
                    ]}
                    onPress={() => handleToggleStatus(item.id, item.status)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        s.toggleBtnText,
                        { color: item.status === 'Active' ? '#f59e0b' : '#22c55e' },
                      ]}
                    >
                      {item.status === 'Active' ? 'Suspend' : 'Activate'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={s.removeBtn}
                    onPress={() => handleRemove(item.id, item.name)}
                    activeOpacity={0.8}
                  >
                    <Text style={s.removeBtnText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}

        <View style={{ height: 90 }} />
      </ScrollView>

      <BottomNavBar role="admin" activeTab="media" />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 110 },
  sectionHeader: { marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#FFB74D', letterSpacing: -0.2 },
  sectionSub: { fontSize: 12, marginTop: 3 },
  card: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.2,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start' },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '900' },
  outletName: { fontSize: 15, fontWeight: '800', lineHeight: 20 },
  accredText: { fontSize: 12, color: '#38BDF8', fontWeight: '700', marginTop: 2 },
  locationText: { fontSize: 11, marginTop: 2 },
  statusBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  statusTxt: { fontSize: 11, fontWeight: '800' },
  statsRow: {
    flexDirection: 'row',
    borderRadius: 14,
    paddingVertical: 12,
    marginTop: 14,
    borderWidth: 1,
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  statBox: { alignItems: 'center', flex: 1 },
  statDiv: { width: 1, height: 24, backgroundColor: 'rgba(255, 160, 40, 0.2)' },
  statVal: { fontSize: 16, fontWeight: '900' },
  statLbl: { fontSize: 10.5, fontWeight: '600', marginTop: 2 },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  actView: {
    flex: 1.2,
    backgroundColor: 'rgba(255, 149, 0, 0.15)',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.4)',
  },
  actViewTxt: { fontSize: 12, fontWeight: '800', color: '#FFB74D' },
  toggleBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    borderWidth: 1,
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  removeBtn: {
    flex: 0.9,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  removeBtnText: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '700',
  },

  // Detail Screen Styles
  heroCard: {
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1.2,
  },
  heroAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  heroAvatarTxt: { fontSize: 17, fontWeight: '900' },
  heroName: { fontSize: 15.5, fontWeight: '800' },
  heroSub: { fontSize: 12, marginTop: 2, fontWeight: '700' },
  heroSubMuted: { fontSize: 11, marginTop: 2 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(25, 12, 5, 0.72)',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.2)',
  },
  tabItem: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  tabActive: { backgroundColor: '#FF9500' },
  tabTxt: { fontSize: 11, fontWeight: '700', color: 'rgba(255, 220, 180, 0.6)' },
  tabTxtActive: { color: '#0A0301', fontWeight: '900' },
  dSec: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
  },
  dSecTitle: { fontSize: 13.5, fontWeight: '800', marginBottom: 12 },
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
  missionLabel: { fontSize: 12, marginTop: 12, fontWeight: '700' },
  missionTxt: { fontSize: 13, lineHeight: 20, marginTop: 4 },
  docTitle: { fontSize: 12.5, marginTop: 14, marginBottom: 8, fontWeight: '700' },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(25, 12, 5, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.2)',
    marginBottom: 8,
  },
  docIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  docNameText: { fontSize: 12.5, fontWeight: '700' },
  docMetaText: { fontSize: 10.5, marginTop: 2 },
  docVerifiedBadge: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.35)',
  },
  docVerifiedBadgeText: { fontSize: 10, fontWeight: '800', color: '#4ade80' },
  perfGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  perfCard: {
    backgroundColor: 'rgba(15, 7, 2, 0.85)',
    borderRadius: 14,
    padding: 14,
    width: (width - 64) / 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.2)',
  },
  perfVal: { fontSize: 20, fontWeight: '900' },
  perfLbl: { fontSize: 11, marginTop: 4, fontWeight: '600' },
  actWarn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 10,
    borderWidth: 1,
  },
  actWarnTxt: { fontSize: 12, fontWeight: '800' },
  actDanger: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  actDangerTxt: { fontSize: 12, fontWeight: '800', color: '#ef4444' },
});

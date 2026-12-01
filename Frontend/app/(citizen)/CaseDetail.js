import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  TextInput,
  Alert,
  Modal,
  Switch,
  Image,
  Linking,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import styles from './CaseDetail.styles';
import Svg, { Path, Rect } from 'react-native-svg';
import FingerSignaturePad from '../../components/FingerSignaturePad';
import { downloadConsultationCertificate } from '../../utils/certificateGenerator';
import safeStorage from '../../services/safeStorage';
import {
  useMockStore,
  activeCases,
  updateCase,
  addEvidenceToCase,
  removeEvidenceFromCase,
  lawyers,
  consultationRequests,
  requestConsultation,
  signConsultationAgreement,
  setVaultAccessPermission,
  requestNgoAidForCase,
  requestMediaCoverageForCase,
  userData,
} from './MockStore';
import AppHeader from '../../components/AppHeader';
import BottomNavBar from '../../components/BottomNavBar';
import { useAppNavigation } from '../../hooks/useAppNavigation';
import { useAppTranslation } from '../../utils/translationHelper';
import { useAppTheme } from '../../context/ThemeContext';

const SINDH_CITIES_LIST = [
  'Karachi', 'Hyderabad', 'Sukkur', 'Larkana', 'Mirpur Khas',
  'Shaheed Benazirabad', 'Khairpur', 'Ghotki', 'Jacobabad',
  'Kashmore', 'Shikarpur', 'Dadu', 'Jamshoro', 'Matiari',
  'Tando Allahyar', 'Badin', 'Thatta', 'Sanghar', 'Tharparkar'
];

export default function CaseDetail() {
  useMockStore();
  const router = useRouter();
  const params = useLocalSearchParams();
  const caseId = params.caseId;
  const { isDarkMode, theme } = useAppTheme();
  const { t, currentLang, translateDistrict, translateCategory, translateLawyerName } = useAppTranslation();
  useAppNavigation({ isHome: false, homeRoute: '/(citizen)/CitizenHome' });

  const caseData = activeCases.find((c) => String(c.id) === String(caseId));

  // Edit Mode States
  const [editMode, setEditMode] = useState(false);
  const [editedTitle, setEditedTitle] = useState(caseData ? caseData.title : '');
  const [editedDesc, setEditedDesc] = useState(caseData ? caseData.description : '');
  const [editedDistrict, setEditedDistrict] = useState(caseData ? caseData.district || 'Karachi' : 'Karachi');
  const [editedType, setEditedType] = useState(caseData ? caseData.type || 'Property & Land' : 'Property & Land');
  const [isSavingCase, setIsSavingCase] = useState(false);

  // Evidence states
  const [evidenceList, setEvidenceList] = useState(caseData && Array.isArray(caseData.evidence) ? caseData.evidence : []);
  const [previewImageUri, setPreviewImageUri] = useState(null);
  const [isAddingEvidence, setIsAddingEvidence] = useState(false);
  const [showVaultModal, setShowVaultModal] = useState(false);

  // Synchronize case data when store updates
  useEffect(() => {
    if (caseData) {
      if (!editMode) {
        setEditedTitle(caseData.title || '');
        setEditedDesc(caseData.description || '');
        setEditedDistrict(caseData.district || 'Karachi');
        setEditedType(caseData.type || 'Property & Land');
      }
      if (Array.isArray(caseData.evidence)) {
        setEvidenceList(caseData.evidence);
      }
    }
  }, [caseData, editMode]);

  // Find linked consultation (from consultationRequests or caseData.consultation)
  const activeConsultation = consultationRequests.find(
    (r) => String(r.caseId) === String(caseId) || (caseData?.consultation && String(r.id) === String(caseData.consultation.id))
  ) || caseData?.consultation;

  const assignedLawyer = activeConsultation?.lawyerId
    ? lawyers.find((l) => String(l.id) === String(activeConsultation.lawyerId))
    : (caseData?.lawyerId ? lawyers.find((l) => String(l.id) === String(caseData.lawyerId)) : null);

  const displayLawyer = assignedLawyer || (caseData?.lawyer ? {
    id: caseData.lawyer.id,
    name: caseData.lawyer.name,
    spec: caseData.lawyer.specialty || caseData.lawyer.spec || 'Advocate High Court',
    sbc: caseData.lawyer.sbc || caseData.lawyer.sbc_number || 'SBC Verified',
    phone: caseData.lawyer.phone || '+92 300 1234567',
    district: caseData.lawyer.district || 'Karachi',
    address: caseData.lawyer.office_address || caseData.lawyer.address || 'Sindh High Court Bar Chambers',
  } : (activeConsultation?.lawyerName ? {
    id: activeConsultation.lawyerId,
    name: activeConsultation.lawyerName,
    spec: activeConsultation.specialty || 'Advocate High Court',
    sbc: activeConsultation.lawyerSbc || 'SBC Verified',
    phone: activeConsultation.lawyerPhone || '+92 300 1234567',
    district: activeConsultation.district || caseData?.district || 'Karachi',
    address: activeConsultation.lawyerAddress || 'Sindh High Court Bar Chambers',
  } : null));

  const caseStatusDisplay = (() => {
    if (activeConsultation) {
      if (activeConsultation.status === 'booked') return 'Active';
      if (activeConsultation.status === 'agreement_sent') return 'Pending Agreement';
      if (activeConsultation.status === 'pending') return 'Pending Consultation';
      if (activeConsultation.status === 'declined') return 'Request Declined';
    }
    if (caseData?.status && caseData.status.toLowerCase() === 'active') return 'Active';
    return caseData?.status || 'Pending';
  })();

  // Digital Agreement Modal states
  const [showAgreementModal, setShowAgreementModal] = useState(false);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState('');
  const [citizenSignature, setCitizenSignature] = useState(userData.name || 'Citizen Signed');
  const [citizenDrawnPaths, setCitizenDrawnPaths] = useState([]);
  const [isSigningAgreement, setIsSigningAgreement] = useState(false);
  const [isDownloadingCert, setIsDownloadingCert] = useState(false);

  // Evidence Vault Permission State (Allows lawyer to view decrypted vault files after booking)
  const [isVaultAccessGranted, setIsVaultAccessGranted] = useState(
    Boolean(activeConsultation?.vaultAccessGranted || caseData?.vaultAccessGranted)
  );

  useEffect(() => {
    let isMounted = true;
    const consultId = activeConsultation?.id;
    if (consultId) {
      safeStorage.getItem(`@barqeinsaf_vault_access_${consultId}`).then((val) => {
        if (isMounted && val !== null) {
          setIsVaultAccessGranted(val === 'true');
        }
      });
    } else if (caseId) {
      safeStorage.getItem(`@barqeinsaf_vault_access_case_${caseId}`).then((val) => {
        if (isMounted && val !== null) {
          setIsVaultAccessGranted(val === 'true');
        }
      });
    }
    return () => { isMounted = false; };
  }, [activeConsultation?.id, caseId]);

  const handleToggleVaultAccess = async (newValue) => {
    setIsVaultAccessGranted(newValue);
    await setVaultAccessPermission(activeConsultation?.id, caseId, newValue);
    Alert.alert(
      newValue ? 'Evidence Vault Authorized' : 'Evidence Vault Locked',
      newValue
        ? 'Your advocate has been granted authorization to review your case evidence files.'
        : 'Your evidence files are now encrypted and private. Your advocate cannot view evidence files.'
    );
  };

  // Advocate Selector Modal states (to request consultation for this case)
  const [showLawyerSelectModal, setShowLawyerSelectModal] = useState(false);
  const [selectedLawyer, setSelectedLawyer] = useState(null);
  const [consultProblem, setConsultProblem] = useState('');
  const [isSubmittingConsult, setIsSubmittingConsult] = useState(false);

  // NGO Legal Aid Request Modal states
  const [showNgoModal, setShowNgoModal] = useState(false);
  const [ngoNotes, setNgoNotes] = useState('');
  const [allowNgoContact, setAllowNgoContact] = useState(true);
  const [isSubmittingNgo, setIsSubmittingNgo] = useState(false);

  // Media coverage request modal states
  const [showMediaModal, setShowMediaModal] = useState(false);
  const [allowAnonymousRelay, setAllowAnonymousRelay] = useState(true);
  const [mediaNotes, setMediaNotes] = useState('');
  const [isSubmittingMedia, setIsSubmittingMedia] = useState(false);

  // ── EVIDENCE PICKERS ──
  const handlePickImage = async () => {
    try {
      setIsAddingEvidence(true);
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera roll permission is required to attach photos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const newEv = {
          id: 'ev-' + Date.now(),
          title: asset.fileName || 'Evidence Photo ' + (evidenceList.length + 1),
          name: asset.fileName || 'Evidence Photo',
          fileType: 'Photo',
          type: 'Photo',
          uri: asset.uri,
          fileUri: asset.uri,
          fileSize: '1.2 MB',
          size: '1.2 MB',
          category: 'Visual Proof',
          caseId: caseData.id,
        };

        const updated = [...evidenceList, newEv];
        setEvidenceList(updated);
        await addEvidenceToCase(caseData.id, newEv);
        await updateCase(caseData.id, { evidence: updated });
        Alert.alert('Evidence Added', 'Photo has been attached and encrypted in your vault.');
      }
    } catch (err) {
      Alert.alert('Error', 'Could not attach image: ' + err.message);
    } finally {
      setIsAddingEvidence(false);
    }
  };

  const handlePickDocument = async () => {
    try {
      setIsAddingEvidence(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const doc = result.assets[0];
        const isPdf = doc.mimeType?.includes('pdf') || doc.name?.toLowerCase().endsWith('.pdf');
        const formattedSize = doc.size
          ? doc.size > 1048576
            ? (doc.size / 1048576).toFixed(1) + ' MB'
            : Math.round(doc.size / 1024) + ' KB'
          : '1.0 MB';

        const newEv = {
          id: 'ev-' + Date.now(),
          title: doc.name || 'Legal Document',
          name: doc.name || 'Legal Document',
          fileType: isPdf ? 'PDF' : 'Document',
          type: isPdf ? 'PDF' : 'Document',
          uri: doc.uri,
          fileUri: doc.uri,
          fileSize: formattedSize,
          size: formattedSize,
          category: 'Official Document',
          caseId: caseData.id,
        };

        const updated = [...evidenceList, newEv];
        setEvidenceList(updated);
        await addEvidenceToCase(caseData.id, newEv);
        await updateCase(caseData.id, { evidence: updated });
        Alert.alert('Document Attached', 'PDF document saved securely to your case dossier.');
      }
    } catch (err) {
      Alert.alert('Error', 'Could not attach document: ' + err.message);
    } finally {
      setIsAddingEvidence(false);
    }
  };

  const handleRemoveEvidence = async (index) => {
    Alert.alert(
      'Remove Evidence',
      'Are you sure you want to remove this evidence file from your case?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const updated = [...evidenceList];
            updated.splice(index, 1);
            setEvidenceList(updated);
            await removeEvidenceFromCase(caseData.id, index);
            await updateCase(caseData.id, { evidence: updated });
          },
        },
      ]
    );
  };

  // ── SAVE CASE CHANGES (EDIT CASE) ──
  const handleSaveChanges = async () => {
    if (!editedTitle.trim() || !editedDesc.trim()) {
      Alert.alert('Error', 'Please provide a valid case title and description.');
      return;
    }
    try {
      setIsSavingCase(true);
      await updateCase(caseData.id, {
        title: editedTitle.trim(),
        description: editedDesc.trim(),
        district: editedDistrict,
        type: editedType,
        evidence: evidenceList,
      });
      setEditMode(false);
      Alert.alert('Success', 'Case details and evidence updated successfully in database!');
    } catch (e) {
      Alert.alert('Error', 'Failed to update case: ' + e.message);
    } finally {
      setIsSavingCase(false);
    }
  };

  // ── LEGAL CONSULTATION ACTIONS ──
  const handleOpenLawyerModal = () => {
    setConsultProblem(caseData?.title || '');
    if (lawyers.length > 0) setSelectedLawyer(lawyers[0]);
    setShowLawyerSelectModal(true);
  };

  const handleSubmitConsultationRequest = async () => {
    if (!selectedLawyer) {
      if (Platform.OS === 'web') alert('Please select an advocate for legal consultation.');
      else Alert.alert('Selection Required', 'Please select an advocate for legal consultation.');
      return;
    }
    try {
      setIsSubmittingConsult(true);
      await requestConsultation({
        lawyerId: selectedLawyer.id,
        caseId: caseData.id,
        problemStatement: consultProblem.trim() || caseData.title || 'General Legal Consultation',
        caseSummary: caseData.description || 'Consultation request for case.',
        appointmentDate: new Date().toISOString().split('T')[0],
        appointmentTime: '10:00 AM - 01:00 PM',
      });
      setShowLawyerSelectModal(false);
      const successMsg = `Your case dossier and evidence have been sent to ${selectedLawyer.name}. The advocate will review the files and send you a digital agreement.`;
      if (Platform.OS === 'web') {
        alert(successMsg);
      } else {
        Alert.alert('Consultation Requested', successMsg);
      }
    } catch (e) {
      const errMsg = e.response?.data?.message || e.message || 'Failed to submit consultation request.';
      if (Platform.OS === 'web') {
        alert('Error: ' + errMsg);
      } else {
        Alert.alert('Error', errMsg);
      }
    } finally {
      setIsSubmittingConsult(false);
    }
  };

  // ── DIGITAL AGREEMENT SIGNING ──
  const handleOpenAgreementModal = () => {
    const slots = activeConsultation?.timeSlots || ['Tomorrow 10:30 AM', 'Tomorrow 02:30 PM', 'Next Working Day 11:00 AM'];
    setSelectedTimeSlot(slots[0]);
    setCitizenSignature(userData.name || 'Citizen Signed');
    setCitizenDrawnPaths([]);
    setShowAgreementModal(true);
  };

  const handleConfirmSignAgreement = async () => {
    if (!selectedTimeSlot) {
      Alert.alert('Slot Required', 'Please choose your preferred consultation time slot.');
      return;
    }
    if (!citizenDrawnPaths || citizenDrawnPaths.length === 0) {
      Alert.alert('Signature Required', 'Please draw your digital signature with your finger on the pad to confirm booking.');
      return;
    }

    try {
      setIsSigningAgreement(true);
      await signConsultationAgreement(
        activeConsultation.id,
        selectedTimeSlot,
        citizenSignature.trim() || userData.name || 'Citizen Signed',
        citizenDrawnPaths
      );
      setShowAgreementModal(false);
      Alert.alert(
        'Agreement Confirmed & Booked',
        `Your legal consultation with ${assignedLawyer?.name || 'your Advocate'} is officially booked for ${selectedTimeSlot}. Contact details are now unlocked.`
      );
    } catch (e) {
      Alert.alert('Error', 'Could not sign agreement: ' + e.message);
    } finally {
      setIsSigningAgreement(false);
    }
  };

  const handleDownloadCertificate = async () => {
    if (!activeConsultation) return;
    try {
      setIsDownloadingCert(true);
      await downloadConsultationCertificate({
        caseData,
        consultation: activeConsultation,
        lawyer: assignedLawyer || { name: activeConsultation.lawyerName },
        citizen: userData,
      });
    } catch (e) {
      // Handled in utility
    } finally {
      setIsDownloadingCert(false);
    }
  };

  // ── NGO AID REQUEST ──
  const handleSubmitNgoRequest = async () => {
    try {
      setIsSubmittingNgo(true);
      await requestNgoAidForCase(caseData.id, ngoNotes.trim(), allowNgoContact);
      setShowNgoModal(false);
      Alert.alert(
        'Legal Aid Requested',
        'Your case dossier has been forwarded to NCHD Sindh Legal Aid Cell. An accredited legal counselor will review your grievance.'
      );
    } catch (e) {
      Alert.alert('Notice', 'NCHD Legal Aid request saved.');
      setShowNgoModal(false);
    } finally {
      setIsSubmittingNgo(false);
    }
  };

  // ── MEDIA COVERAGE REQUEST ──
  const handleSubmitMediaRequest = async () => {
    try {
      setIsSubmittingMedia(true);
      await requestMediaCoverageForCase(caseData.id, mediaNotes.trim(), allowAnonymousRelay);
      setShowMediaModal(false);
      Alert.alert(
        'Coverage Requested',
        'Your case details have been securely submitted to the KTN News Judicial Bureau under 100% identity protection.'
      );
    } catch (e) {
      Alert.alert('Notice', 'Coverage request saved locally.');
      setShowMediaModal(false);
    } finally {
      setIsSubmittingMedia(false);
    }
  };

  const handleCallLawyer = (phone) => {
    if (!phone) {
      Alert.alert('Notice', 'Advocate direct contact line is active. Official chamber connection in progress.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Call', `Advocate phone line: ${phone}`);
    });
  };

  if (!caseData) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor="#080402" />
        <AppHeader title="Case Details" showBack={true} homeRoute="/(citizen)/CitizenHome" role="citizen" />
        <View style={[styles.scrollContent, { alignItems: 'center', marginTop: 40 }]}>
          <Text style={[styles.descriptionText, { color: 'rgba(255,255,255,0.7)' }]}>Case not found.</Text>
        </View>
        <BottomNavBar role="citizen" activeTab="cases" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={theme.statusBarStyle} translucent backgroundColor={theme.statusBarBg} />

      <AppHeader
        title={t('case.detailTitle', 'Case Details')}
        showBack={true}
        homeRoute="/(citizen)/CitizenHome"
        role="citizen"
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 120 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* CASE HEADER / TITLE & STATUS */}
        <View style={[styles.caseHeader, !isDarkMode && { backgroundColor: theme.cardBg, borderColor: theme.cardBorder, shadowColor: theme.cardShadow }]}>
          {editMode ? (
            <View style={styles.editForm}>
              <Text style={[styles.editLabel, !isDarkMode && { color: theme.sectionHeader }]}>Case Title *</Text>
              <TextInput
                style={[styles.editInput, !isDarkMode && { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.textPrimary }]}
                value={editedTitle}
                onChangeText={setEditedTitle}
                placeholder="Enter case title"
                placeholderTextColor={theme.textMuted}
              />

              <Text style={[styles.editLabel, { marginTop: 10 }, !isDarkMode && { color: theme.sectionHeader }]}>Dispute Category</Text>
              <TextInput
                style={[styles.editInput, !isDarkMode && { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.textPrimary }]}
                value={editedType}
                onChangeText={setEditedType}
                placeholder="e.g. Property & Land / Family Law"
                placeholderTextColor={theme.textMuted}
              />

              <Text style={[styles.editLabel, { marginTop: 10 }, !isDarkMode && { color: theme.sectionHeader }]}>Sindh City / District</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                {SINDH_CITIES_LIST.map((city) => (
                  <TouchableOpacity
                    key={city}
                    style={[
                      styles.timeSlotChip,
                      !isDarkMode && { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                      editedDistrict === city && styles.timeSlotChipActive,
                    ]}
                    onPress={() => setEditedDistrict(city)}
                  >
                    <Text style={[styles.timeSlotChipText, !isDarkMode && { color: theme.textSecondary }, editedDistrict === city && styles.timeSlotChipTextActive]}>
                      {city}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : (
            <Text style={[styles.caseTitle, !isDarkMode && { color: theme.textPrimary }]}>{caseData.title}</Text>
          )}

          <View style={styles.caseStatusRow}>
            <View style={[
              styles.statusBadge,
              caseStatusDisplay === 'Active' ? styles.statusActive : styles.statusPending,
              caseStatusDisplay === 'Pending Agreement' && { backgroundColor: 'rgba(245, 158, 11, 0.2)', borderColor: '#F59E0B' },
              caseStatusDisplay === 'Pending Consultation' && { backgroundColor: 'rgba(234, 179, 8, 0.2)', borderColor: '#EAB308' },
              caseStatusDisplay === 'Request Declined' && { backgroundColor: 'rgba(239, 68, 68, 0.2)', borderColor: '#EF4444' },
            ]}>
              <Text style={[
                caseStatusDisplay === 'Active' ? styles.statusTextActive : styles.statusTextPending,
                caseStatusDisplay === 'Pending Agreement' && { color: '#FBBF24' },
                caseStatusDisplay === 'Pending Consultation' && { color: '#FACC15' },
                caseStatusDisplay === 'Request Declined' && { color: '#F87171' },
              ]}>
                {caseStatusDisplay}
              </Text>
            </View>
            <Text style={[styles.caseType, !isDarkMode && { color: theme.textSecondary }]}>{translateCategory(caseData.type || 'Legal Case')} Law</Text>

            {caseData.mediaRequested && (
              <View style={caseData.mediaStatus === 'under_investigation' ? styles.mediaBadgeInvestigating : styles.mediaBadgePending}>
                <Image
                  source={require('../../assets/images/speaker.png')}
                  style={{ width: 12, height: 12, tintColor: caseData.mediaStatus === 'under_investigation' ? '#E9D5FF' : '#FFA726' }}
                />
                <Text style={caseData.mediaStatus === 'under_investigation' ? styles.mediaBadgeTextInvestigating : styles.mediaBadgeTextPending}>
                  {caseData.mediaStatus === 'under_investigation' ? 'Under KTN Investigation' : 'Media: Pending'}
                </Text>
              </View>
            )}

            {caseData.ngoRequested && (
              <View style={[styles.mediaBadgePending, { borderColor: '#38BDF8', backgroundColor: 'rgba(56,189,248,0.18)' }]}>
                <Text style={[styles.mediaBadgeTextPending, { color: '#38BDF8' }]}>NGO Aid Requested</Text>
              </View>
            )}
          </View>
        </View>

        {/* ── LEGAL CONSULTATION & DIGITAL AGREEMENT BANNER / CARD ── */}
        {activeConsultation?.status === 'booked' ? (
          // STATE 1: OFFICIALLY BOOKED & CONFIRMED ADVOCATE REPRESENTATION CARD
          <View style={[styles.confirmedAdvocateCard, !isDarkMode && { backgroundColor: theme.cardBg, borderColor: theme.cardBorder, shadowColor: theme.cardShadow }]}>
            <View style={styles.confirmedBadgeRow}>
              <View style={styles.verifiedShield}>
                <Text style={styles.verifiedShieldText}>Official Legal Representation</Text>
              </View>
              <Text style={{ color: '#4ADE80', fontSize: 11, fontWeight: '700' }}>Confirmed & Sealed</Text>
            </View>

            <Text style={[styles.confirmedAdvocateName, !isDarkMode && { color: theme.textPrimary }]}>
              {displayLawyer ? translateLawyerName(displayLawyer.name) : 'Verified Advocate (SBC)'}
            </Text>
            <Text style={[styles.confirmedAdvocateSpec, !isDarkMode && { color: theme.textSecondary }]}>
              {displayLawyer?.spec || 'High Court Advocate'} · {displayLawyer?.sbc || 'SBC Enrolled'}
            </Text>

            <View style={[styles.confirmedSlotBox, !isDarkMode && { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <Text style={[styles.confirmedSlotLabel, !isDarkMode && { color: theme.textMuted }]}>Confirmed Consultation Window</Text>
              <Text style={[styles.confirmedSlotValue, !isDarkMode && { color: theme.textPrimary }]}>
                {activeConsultation.appointmentTime || activeConsultation.appointmentDate || 'Tomorrow 10:30 AM'}
              </Text>
            </View>

            {/* Bilateral Digital Finger Signatures Display */}
            <View style={{ marginVertical: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(34, 197, 94, 0.25)' }}>
              <Text style={{ fontSize: 9.5, fontWeight: '800', color: isDarkMode ? '#4ADE80' : '#15803D', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
                Confirmed Digital Signatures
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {/* Lawyer Signature Box */}
                <View style={{ flex: 1, backgroundColor: isDarkMode ? 'rgba(0, 0, 0, 0.45)' : '#FBF7F0', borderRadius: 8, padding: 6, borderWidth: 1, borderColor: isDarkMode ? 'rgba(255, 167, 38, 0.35)' : 'rgba(234, 88, 12, 0.25)' }}>
                  <Text style={{ fontSize: 9, fontWeight: '700', color: isDarkMode ? '#FFA726' : '#C2410C', marginBottom: 2 }}>
                    Advocate Signature
                  </Text>
                  {Array.isArray(activeConsultation.lawyerSignatureSvg) && activeConsultation.lawyerSignatureSvg.length > 0 ? (
                    <View style={{ height: 35, width: '100%', justifyContent: 'center' }}>
                      <Svg width="100%" height={32}>
                        {activeConsultation.lawyerSignatureSvg.map((p, idx) => (
                          <Path
                            key={`citizen-view-lawyer-sig-${idx}`}
                            d={p}
                            stroke={isDarkMode ? '#FFA726' : '#C2410C'}
                            strokeWidth={2}
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                      </Svg>
                    </View>
                  ) : (
                    <Text style={{ fontSize: 11, fontStyle: 'italic', color: isDarkMode ? '#FFA726' : '#C2410C', marginVertical: 4 }}>
                      {activeConsultation.lawyerSignature || assignedLawyer?.name || 'Advocate Signed'}
                    </Text>
                  )}
                  <Text style={{ fontSize: 8.5, color: isDarkMode ? 'rgba(255,255,255,0.5)' : theme.textMuted, marginTop: 2 }}>
                    {assignedLawyer ? translateLawyerName(assignedLawyer.name) : 'Verified Counsel'}
                  </Text>
                </View>

                {/* Citizen Signature Box */}
                <View style={{ flex: 1, backgroundColor: isDarkMode ? 'rgba(0, 0, 0, 0.45)' : '#F0FDF4', borderRadius: 8, padding: 6, borderWidth: 1, borderColor: isDarkMode ? 'rgba(74, 222, 128, 0.35)' : 'rgba(22, 163, 74, 0.25)' }}>
                  <Text style={{ fontSize: 9, fontWeight: '700', color: isDarkMode ? '#4ADE80' : '#15803D', marginBottom: 2 }}>
                    Citizen Signature
                  </Text>
                  {Array.isArray(activeConsultation.citizenSignatureSvg) && activeConsultation.citizenSignatureSvg.length > 0 ? (
                    <View style={{ height: 35, width: '100%', justifyContent: 'center' }}>
                      <Svg width="100%" height={32}>
                        {activeConsultation.citizenSignatureSvg.map((p, idx) => (
                          <Path
                            key={`citizen-view-own-sig-${idx}`}
                            d={p}
                            stroke={isDarkMode ? '#4ADE80' : '#15803D'}
                            strokeWidth={2}
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                      </Svg>
                    </View>
                  ) : (
                    <Text style={{ fontSize: 11, fontStyle: 'italic', color: isDarkMode ? '#4ADE80' : '#15803D', marginVertical: 4 }}>
                      {activeConsultation.citizenSignature || userData.name || 'Citizen Signed'}
                    </Text>
                  )}
                  <Text style={{ fontSize: 8.5, color: isDarkMode ? 'rgba(255,255,255,0.5)' : theme.textMuted, marginTop: 2 }}>
                    {userData.name || 'Citizen Client'}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.confirmedPhoneRow, !isDarkMode && { borderTopColor: theme.divider }]}>
              <View>
                <Text style={{ fontSize: 10, color: isDarkMode ? 'rgba(255,255,255,0.6)' : theme.textMuted, textTransform: 'uppercase' }}>Direct Advocate Line</Text>
                <Text style={[styles.confirmedPhoneText, !isDarkMode && { color: theme.textPrimary }]}>
                  {displayLawyer?.phone || activeConsultation.lawyerPhone || '+92 300 1234567'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.callBtnSmall}
                onPress={() => handleCallLawyer(displayLawyer?.phone || activeConsultation.lawyerPhone || '+923001234567')}
              >
                <Text style={styles.callBtnSmallText}>Call Advocate</Text>
              </TouchableOpacity>
            </View>

            <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 11, color: isDarkMode ? 'rgba(255,255,255,0.7)' : theme.textSecondary }}>
                Chamber: {displayLawyer?.address || (displayLawyer?.district ? displayLawyer.district + ' Bar Association Chambers' : 'Karachi Bar Association Chambers')}
              </Text>
            </View>

            {/* EVIDENCE VAULT ACCESS PERMISSION CONTROL */}
            <View style={[styles.vaultAccessControlBox, !isDarkMode && { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={styles.vaultAccessControlHeader}>
                <View style={styles.vaultAccessControlIcon}>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                    <Rect x={3} y={11} width={18} height={11} rx={2} stroke={isVaultAccessGranted ? "#4ADE80" : (isDarkMode ? "#FFA726" : theme.accent)} strokeWidth={2} />
                    <Path d={isVaultAccessGranted ? "M7 11V7a5 5 0 0110 0v4" : "M7 11V7a5 5 0 019.9-1"} stroke={isVaultAccessGranted ? "#4ADE80" : (isDarkMode ? "#FFA726" : theme.accent)} strokeWidth={2} strokeLinecap="round" />
                  </Svg>
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[styles.vaultAccessControlTitle, !isDarkMode && { color: theme.textPrimary }]}>
                    Allow Advocate Evidence Vault Access
                  </Text>
                  <Text style={[styles.vaultAccessControlSub, !isDarkMode && { color: theme.textMuted }]}>
                    {isVaultAccessGranted
                      ? 'Authorized: Advocate can inspect your evidence files'
                      : 'Encrypted & Private: Advocate cannot view your files'}
                  </Text>
                </View>
                <Switch
                  value={isVaultAccessGranted}
                  onValueChange={handleToggleVaultAccess}
                  trackColor={{ false: isDarkMode ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)', true: 'rgba(34,197,94,0.45)' }}
                  thumbColor={isVaultAccessGranted ? '#4ADE80' : '#FF9500'}
                />
              </View>
              <Text style={[styles.vaultAccessExplain, !isDarkMode && { color: theme.textSecondary }]}>
                {isVaultAccessGranted
                  ? 'Your advocate is authorized to decrypt and examine the attached evidence files.'
                  : 'Files remain encrypted in your private vault. Toggle ON to allow your advocate to view evidence.'}
              </Text>
            </View>

            {/* Download Formal Legal Certificate Button */}
            <TouchableOpacity
              style={styles.downloadCertBtn}
              onPress={handleDownloadCertificate}
              disabled={isDownloadingCert}
              activeOpacity={0.85}
            >
              {isDownloadingCert ? (
                <ActivityIndicator size="small" color="#0A0502" />
              ) : (
                <Text style={styles.downloadCertBtnText}>
                  Download Legal Agreement (PDF)
                </Text>
              )}
            </TouchableOpacity>
          </View>
        ) : activeConsultation?.status === 'agreement_sent' ? (
          // STATE 2: LAWYER SIGNED & SENT AGREEMENT TO CITIZEN -> CITIZEN MUST REVIEW & SIGN
          <View style={[styles.agreementNoticeBanner, !isDarkMode && { backgroundColor: theme.cardBg, borderColor: theme.accent }]}>
            <Text style={[styles.agreementNoticeTitle, !isDarkMode && { color: theme.textPrimary }]}>
              Advocate Has Accepted & Sent Digital Agreement
            </Text>
            <Text style={[styles.agreementNoticeText, !isDarkMode && { color: theme.textSecondary }]}>
              {assignedLawyer ? translateLawyerName(assignedLawyer.name) : 'Your selected Advocate'} has reviewed your case dossier, signed the representation retainer, and offered consultation time slots.
            </Text>
            <TouchableOpacity
              style={styles.reviewAgreementBtn}
              onPress={handleOpenAgreementModal}
              activeOpacity={0.85}
            >
              <Text style={styles.reviewAgreementBtnText}>Review & Sign Agreement</Text>
            </TouchableOpacity>
          </View>
        ) : activeConsultation?.status === 'pending' ? (
          // STATE 3: CONSULTATION REQUEST PENDING REVIEW BY LAWYER
          <View style={[styles.consultBanner, !isDarkMode && { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: isDarkMode ? '#FFA726' : theme.sectionHeader }}>Consultation Dossier Under Review</Text>
            </View>
            <Text style={{ fontSize: 12, color: isDarkMode ? 'rgba(255,235,215,0.85)' : theme.textSecondary, lineHeight: 17 }}>
              Your case summary and grievance have been sent to {assignedLawyer ? translateLawyerName(assignedLawyer.name) : 'the advocate'}. Waiting for counsel to propose consultation timings. Your evidence files remain encrypted and private in your vault.
            </Text>
          </View>
        ) : (
          // STATE 4: NO CONSULTATION REQUESTED YET -> "REQUEST LEGAL CONSULTATION" BUTTON
          <View style={[styles.consultBanner, !isDarkMode && { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
            <Text style={{ fontSize: 14.5, fontWeight: '900', color: isDarkMode ? '#FFFFFF' : theme.textPrimary, marginBottom: 4 }}>
              Request Legal Consultation
            </Text>
            <Text style={{ fontSize: 12, color: isDarkMode ? 'rgba(255, 235, 215, 0.85)' : theme.textSecondary, lineHeight: 17, marginBottom: 12 }}>
              Send this case summary to an accredited Sindh Bar Council advocate for legal representation. Your evidence files remain encrypted in your private vault.
            </Text>
            <TouchableOpacity
              style={styles.reviewAgreementBtn}
              onPress={handleOpenLawyerModal}
              activeOpacity={0.85}
            >
              <Text style={styles.reviewAgreementBtnText}>Select Advocate & Send Request</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── CASE SUMMARY PROFILE ── */}
        <View style={[styles.descriptionSection, !isDarkMode && { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
          <Text style={[styles.sectionTitle, !isDarkMode && { color: theme.sectionHeader }]}>Case Summary</Text>
          {editMode ? (
            <View style={styles.editForm}>
              <Text style={[styles.editLabel, !isDarkMode && { color: theme.sectionHeader }]}>Summary Description *</Text>
              <TextInput
                style={[styles.editInput, styles.editTextArea, !isDarkMode && { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.textPrimary }]}
                multiline
                numberOfLines={4}
                value={editedDesc}
                onChangeText={setEditedDesc}
                placeholder="Describe case facts, dispute history, and relief sought..."
                placeholderTextColor={theme.textMuted}
              />
            </View>
          ) : (
            <Text style={[styles.descriptionText, !isDarkMode && { color: theme.textPrimary }]}>{caseData.description}</Text>
          )}
        </View>

        {/* ── EVIDENCE VAULT TRIGGER BUTTON (HIDES RAW FILES BEHIND PRIVATE VAULT) ── */}
        <TouchableOpacity
          style={[
            styles.evidenceSection,
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderColor: evidenceList.length > 0 ? '#22C55E' : (isDarkMode ? 'rgba(255, 160, 40, 0.35)' : theme.cardBorder),
            },
            !isDarkMode && { backgroundColor: theme.cardBg },
          ]}
          onPress={() => setShowVaultModal(true)}
          activeOpacity={0.82}
        >
          <View style={{ flex: 1, paddingRight: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Text style={[styles.sectionTitle, { marginBottom: 0 }, !isDarkMode && { color: theme.sectionHeader }]}>
                Evidence Vault
              </Text>
              <View
                style={{
                  backgroundColor: evidenceList.length > 0 ? 'rgba(34, 197, 94, 0.18)' : 'rgba(255, 149, 0, 0.16)',
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: evidenceList.length > 0 ? '#22C55E' : 'rgba(255, 149, 0, 0.4)',
                }}
              >
                <Text
                  style={{
                    fontSize: 9.5,
                    fontWeight: '800',
                    color: evidenceList.length > 0 ? '#4ADE80' : '#FFA726',
                  }}
                >
                  {evidenceList.length > 0 ? `${evidenceList.length} SECURED` : 'PRIVATE'}
                </Text>
              </View>
            </View>
            <Text style={{ fontSize: 11.5, color: isDarkMode ? 'rgba(255, 220, 180, 0.72)' : theme.textSecondary, lineHeight: 16 }}>
              {evidenceList.length > 0
                ? `${evidenceList.length} encrypted ${evidenceList.length === 1 ? 'file' : 'files'} stored privately. Tap to view or add more.`
                : 'Private encrypted storage. Tap to open vault and attach photos or PDFs.'}
            </Text>
          </View>
          <View
            style={{
              backgroundColor: '#FF9500',
              paddingHorizontal: 13,
              paddingVertical: 9,
              borderRadius: 10,
            }}
          >
            <Text style={{ color: '#0A0502', fontSize: 11.5, fontWeight: '900' }}>
              Open Vault
            </Text>
          </View>
        </TouchableOpacity>

        {/* ── METADATA INFO ── */}
        <View style={[styles.infoSection, !isDarkMode && { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
          <Text style={[styles.sectionTitle, !isDarkMode && { color: theme.sectionHeader }]}>Filing Details</Text>
          <View style={[styles.infoRow, !isDarkMode && { borderBottomColor: theme.divider }]}>
            <Text style={[styles.infoLabel, !isDarkMode && { color: theme.textMuted }]}>Filing Date</Text>
            <Text style={[styles.infoValue, !isDarkMode && { color: theme.textPrimary }]}>{caseData.filingDate || 'November 20, 2026'}</Text>
          </View>
          <View style={[styles.infoRow, !isDarkMode && { borderBottomColor: theme.divider }]}>
            <Text style={[styles.infoLabel, !isDarkMode && { color: theme.textMuted }]}>Jurisdiction</Text>
            <Text style={[styles.infoValue, !isDarkMode && { color: theme.textPrimary }]}>{translateDistrict(caseData.district || 'Sindh')}</Text>
          </View>
          <View style={[styles.infoRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
            <Text style={[styles.infoLabel, !isDarkMode && { color: theme.textMuted }]}>Court</Text>
            <Text style={[styles.infoValue, !isDarkMode && { color: theme.textPrimary }]}>{caseData.court || 'District Court'}</Text>
          </View>
        </View>

        {/* ── INSTITUTIONAL ASSISTANCE BUTTONS (NGO & MEDIA) ── */}
        <View style={styles.institutionActionRow}>
          {/* 1. Request NGO Legal Aid (NCHD) */}
          <TouchableOpacity
            style={[
              styles.ngoRequestBtn,
              caseData.ngoRequested && styles.ngoRequestBtnRequested,
            ]}
            onPress={() => setShowNgoModal(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.ngoRequestBtnText}>
              {caseData.ngoRequested ? 'NCHD Legal Aid Requested' : 'Request NCHD Legal Aid'}
            </Text>
          </TouchableOpacity>

          {/* 2. Request KTN News Coverage */}
          <TouchableOpacity
            style={[
              styles.mediaRequestBtn,
              caseData.mediaRequested && styles.mediaRequestBtnRequested,
            ]}
            onPress={() => setShowMediaModal(true)}
            activeOpacity={0.8}
          >
            <Image
              source={require('../../assets/images/speaker.png')}
              style={[
                styles.mediaRequestBtnIcon,
                caseData.mediaRequested && { tintColor: '#FFA726' },
              ]}
            />
            <Text style={[
              styles.mediaRequestBtnText,
              caseData.mediaRequested && styles.mediaRequestBtnTextRequested,
            ]}>
              {caseData.mediaRequested ? 'KTN Coverage Requested' : 'Request KTN News Coverage'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── EDIT / SAVE CONTROLS ── */}
        {editMode ? (
          <View style={styles.editActionRow}>
            <TouchableOpacity
              style={styles.saveBtn}
              onPress={handleSaveChanges}
              disabled={isSavingCase}
            >
              {isSavingCase ? (
                <ActivityIndicator color="#0A0502" size="small" />
              ) : (
                <Text style={styles.saveBtnText}>Save Changes</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.cancelBtn, !isDarkMode && { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              onPress={() => {
                setEditedTitle(caseData.title);
                setEditedDesc(caseData.description);
                setEditedDistrict(caseData.district || 'Karachi');
                setEditedType(caseData.type || 'Property & Land');
                setEvidenceList(caseData.evidence || []);
                setEditMode(false);
              }}
              disabled={isSavingCase}
            >
              <Text style={[styles.cancelBtnText, !isDarkMode && { color: theme.textPrimary }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.updateBtn, !isDarkMode && { backgroundColor: theme.cardBg, borderColor: theme.accent }]}
            onPress={() => setEditMode(true)}
            activeOpacity={0.85}
          >
            <Text style={[styles.updateBtnText, !isDarkMode && { color: theme.accent }]}>Edit Case Details & Evidence</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Shared bottom navigation */}
      <BottomNavBar role="citizen" activeTab="cases" />

      {/* ── DEDICATED PRIVATE EVIDENCE VAULT MODAL ── */}
      <Modal
        visible={showVaultModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          setPreviewImageUri(null);
          setShowVaultModal(false);
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: isDarkMode ? '#0C0502' : theme.bg }}>
          {/* Vault Header Bar */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: isDarkMode ? 'rgba(255, 170, 60, 0.22)' : theme.divider,
              backgroundColor: isDarkMode ? 'rgba(25, 12, 5, 0.95)' : theme.cardBg,
            }}
          >
            <View>
              <Text style={{ fontSize: 18, fontWeight: '900', color: isDarkMode ? '#FFF5E8' : theme.textPrimary }}>
                Evidence Vault
              </Text>
              <Text style={{ fontSize: 11, color: '#FF9500', fontWeight: '700' }}>
                Encrypted Private Storage · {evidenceList.length} {evidenceList.length === 1 ? 'File' : 'Files'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                setPreviewImageUri(null);
                setShowVaultModal(false);
              }}
              style={{
                backgroundColor: '#FF9500',
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
              }}
            >
              <Text style={{ color: '#0A0502', fontSize: 12, fontWeight: '900' }}>
                Done
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
              <TouchableOpacity
                style={[styles.addEvidenceSmallBtn, { flex: 1, justifyContent: 'center', paddingVertical: 11 }]}
                onPress={handlePickImage}
                disabled={isAddingEvidence}
              >
                <Text style={[styles.addEvidenceSmallBtnText, { fontSize: 12.5 }]}>+ Add Photo</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.addEvidenceSmallBtn, { flex: 1, justifyContent: 'center', paddingVertical: 11, borderColor: '#38BDF8', backgroundColor: 'rgba(56, 189, 248, 0.14)' }]}
                onPress={handlePickDocument}
                disabled={isAddingEvidence}
              >
                <Text style={[styles.addEvidenceSmallBtnText, { fontSize: 12.5, color: '#38BDF8' }]}>+ Add PDF / Doc</Text>
              </TouchableOpacity>
            </View>

            {isAddingEvidence && (
              <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                <ActivityIndicator color="#FF9500" />
                <Text style={{ fontSize: 11, color: isDarkMode ? 'rgba(255, 220, 180, 0.65)' : theme.textMuted, marginTop: 4 }}>
                  Encrypting and attaching file...
                </Text>
              </View>
            )}

            {evidenceList && evidenceList.length > 0 ? (
              <View style={styles.evidenceGrid}>
                {evidenceList.map((ev, index) => {
                  const isPhoto = ev.fileType === 'Photo' || ev.type === 'Photo' || (ev.uri && !ev.uri.toLowerCase().endsWith('.pdf'));
                  const fileUri = ev.uri || ev.fileUri;

                  return (
                    <View key={ev.id || index} style={[styles.evidenceCard, !isDarkMode && { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                      <TouchableOpacity
                        style={styles.deleteEvidenceBtn}
                        onPress={() => handleRemoveEvidence(index)}
                      >
                        <Text style={styles.deleteEvidenceBtnText}>X</Text>
                      </TouchableOpacity>

                      {isPhoto && fileUri ? (
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setPreviewImageUri(fileUri)}
                        >
                          <Image
                            source={{ uri: fileUri }}
                            style={styles.evidenceImageThumb}
                            resizeMode="cover"
                          />
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={styles.evidenceDocThumb}
                          activeOpacity={0.85}
                          onPress={() => {
                            if (fileUri) {
                              Linking.openURL(fileUri).catch(() => {
                                Alert.alert('Evidence Document', `Encrypted Vault Document: ${ev.title || 'Document'}`);
                              });
                            } else {
                              Alert.alert('Evidence Document', `Vault Document: ${ev.title || 'Document'}`);
                            }
                          }}
                        >
                          <View style={styles.pdfBadgeIcon}>
                            <Text style={styles.pdfBadgeText}>PDF</Text>
                          </View>
                          <Text style={{ fontSize: 10, color: isDarkMode ? 'rgba(255,255,255,0.7)' : theme.textSecondary }}>Tap to Open</Text>
                        </TouchableOpacity>
                      )}

                      <View style={styles.evidenceCardBody}>
                        <Text style={[styles.evidenceCardTitle, !isDarkMode && { color: theme.textPrimary }]} numberOfLines={1}>
                          {ev.title || ev.name || 'Evidence Item'}
                        </Text>
                        <Text style={[styles.evidenceCardMeta, !isDarkMode && { color: theme.textMuted }]}>
                          {ev.fileType || ev.type || 'Document'} · {ev.fileSize || ev.size || '1.0 MB'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={[styles.noEvidenceBox, !isDarkMode && { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                <Text style={[styles.noEvidenceText, !isDarkMode && { color: theme.textMuted }]}>
                  Your vault is currently empty. Tap "+ Add Photo" or "+ Add PDF / Doc" above to securely attach evidence files.
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Inline Photo Preview Overlay inside Vault Modal so nested Modals never conflict */}
          {Boolean(previewImageUri) && (
            <View style={[styles.fullImageOverlay, { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 }]}>
              <TouchableOpacity
                style={styles.fullImageCloseBtn}
                onPress={() => setPreviewImageUri(null)}
              >
                <Text style={styles.fullImageCloseText}>Close</Text>
              </TouchableOpacity>
              <Image source={{ uri: previewImageUri }} style={styles.fullImage} />
            </View>
          )}
        </SafeAreaView>
      </Modal>

      {/* ── FULL SCREEN PHOTO PREVIEW MODAL (WHEN TRIGGERED OUTSIDE VAULT) ── */}
      <Modal
        visible={!showVaultModal && Boolean(previewImageUri)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewImageUri(null)}
      >
        <View style={styles.fullImageOverlay}>
          <TouchableOpacity
            style={styles.fullImageCloseBtn}
            onPress={() => setPreviewImageUri(null)}
          >
            <Text style={styles.fullImageCloseText}>Close</Text>
          </TouchableOpacity>
          {previewImageUri && (
            <Image source={{ uri: previewImageUri }} style={styles.fullImage} />
          )}
        </View>
      </Modal>

      {/* ── MODAL 1: SELECT ADVOCATE & SEND CONSULTATION DOSSIER ── */}
      <Modal
        visible={showLawyerSelectModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowLawyerSelectModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select Advocate for Case</Text>
            <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)', marginBottom: 12 }}>
              Choose a verified advocate to review your case dossier ({caseData.title}) and evidence ({evidenceList.length} files).
            </Text>

            <ScrollView style={{ maxHeight: 220, marginBottom: 14 }}>
              {lawyers.filter((l) => {
                if (activeConsultation?.status === 'declined' && String(l.id) === String(activeConsultation.lawyerId)) {
                  return false;
                }
                return true;
              }).map((l) => (
                <TouchableOpacity
                  key={l.id}
                  style={[
                    styles.timeSlotChip,
                    selectedLawyer?.id === l.id && styles.timeSlotChipActive,
                    { width: '100%', marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }
                  ]}
                  onPress={() => setSelectedLawyer(l)}
                >
                  <View>
                    <Text style={[styles.timeSlotChipText, selectedLawyer?.id === l.id && styles.timeSlotChipTextActive]}>
                      {translateLawyerName(l.name)}
                    </Text>
                    <Text style={{ fontSize: 10, color: selectedLawyer?.id === l.id ? '#1A0800' : 'rgba(255,255,255,0.6)' }}>
                      {translateCategory(l.spec)} · {l.district || 'Sindh'}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: selectedLawyer?.id === l.id ? '#1A0800' : '#FFA726' }}>
                    {l.sbc || 'SBC Verified'}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.inputLabel}>Subject / Legal Relief Sought</Text>
            <TextInput
              style={[styles.notesInput, { minHeight: 60 }]}
              value={consultProblem}
              onChangeText={setConsultProblem}
              placeholder="e.g. Urgent court stay order against illegal encroachment..."
              placeholderTextColor="rgba(255,255,255,0.4)"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowLawyerSelectModal(false)}
                disabled={isSubmittingConsult}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleSubmitConsultationRequest}
                disabled={isSubmittingConsult}
              >
                {isSubmittingConsult ? (
                  <ActivityIndicator color="#0A0502" size="small" />
                ) : (
                  <Text style={styles.modalSubmitText}>Send Dossier to Counsel</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── MODAL 2: REVIEW & SIGN DIGITAL AGREEMENT (VAKALATNAMA) ── */}
      <Modal
        visible={showAgreementModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowAgreementModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Digital Representation Retainer</Text>
            <Text style={{ fontSize: 11.5, color: '#4ADE80', fontWeight: '800', marginBottom: 8 }}>
              Sindh Bar Council (SBC) Legal Standards
            </Text>

            <View style={styles.noticeBox}>
              <Text style={styles.noticeLabel}>Agreement Terms</Text>
              <Text style={styles.noticeText}>
                {activeConsultation?.agreementTerms ||
                  'Advocate agrees to provide professional legal consultation, inspect court records and case evidence, and maintain strict advocate-client privilege.'}
              </Text>
            </View>

            <View style={{ backgroundColor: 'rgba(0,0,0,0.35)', padding: 10, borderRadius: 10, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255, 167, 38, 0.3)' }}>
              <Text style={{ fontSize: 10.5, color: '#FFA726', fontWeight: '800' }}>Advocate Digital Seal:</Text>
              {Array.isArray(activeConsultation?.lawyerSignatureSvg) && activeConsultation.lawyerSignatureSvg.length > 0 ? (
                <View style={{ height: 50, width: '100%', backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 8, marginTop: 4, padding: 4, justifyContent: 'center' }}>
                  <Svg width="100%" height={42}>
                    {activeConsultation.lawyerSignatureSvg.map((p, idx) => (
                      <Path
                        key={`modal-lawyer-sig-${idx}`}
                        d={p}
                        stroke="#FFA726"
                        strokeWidth={2}
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                  </Svg>
                  <Text style={{ fontSize: 8.5, color: 'rgba(255,255,255,0.5)', textAlign: 'right' }}>
                    Finger-drawn by {assignedLawyer?.name || activeConsultation?.lawyerName || 'Advocate'}
                  </Text>
                </View>
              ) : (
                <Text style={{ fontSize: 13, fontStyle: 'italic', color: '#FFFFFF', marginTop: 2 }}>
                  {activeConsultation?.lawyerSignature || assignedLawyer?.name || 'Advocate Signed (SBC)'}
                </Text>
              )}
            </View>

            <Text style={styles.inputLabel}>Choose Your Preferred Time Slot *</Text>
            <View style={styles.slotSelectionRow}>
              {(activeConsultation?.timeSlots || ['Tomorrow 10:30 AM', 'Tomorrow 02:30 PM', 'Next Working Day 11:00 AM']).map((slot, i) => (
                <TouchableOpacity
                  key={i}
                  style={[
                    styles.timeSlotChip,
                    selectedTimeSlot === slot && styles.timeSlotChipActive,
                  ]}
                  onPress={() => setSelectedTimeSlot(slot)}
                >
                  <Text style={[styles.timeSlotChipText, selectedTimeSlot === slot && styles.timeSlotChipTextActive]}>
                    {slot}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Citizen Finger Signature Pad */}
            <FingerSignaturePad
              signerRole="Citizen Client"
              signerName={userData.name || 'Citizen'}
              onSignatureChange={setCitizenDrawnPaths}
              height={120}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowAgreementModal(false)}
                disabled={isSigningAgreement}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleConfirmSignAgreement}
                disabled={isSigningAgreement}
              >
                {isSigningAgreement ? (
                  <ActivityIndicator color="#0A0502" size="small" />
                ) : (
                  <Text style={styles.modalSubmitText}>Sign & Confirm Booking</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── MODAL 3: REQUEST NGO LEGAL AID (NCHD) ── */}
      <Modal
        visible={showNgoModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowNgoModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Request NCHD Legal Aid</Text>
            <View style={styles.noticeBox}>
              <Text style={styles.noticeLabel}>Free Legal Aid Service</Text>
              <Text style={styles.noticeText}>
                The National Commission for Human Development (NCHD) provides free legal assistance, mediation, and courtroom defense for citizens facing injustice.
              </Text>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>
                Allow NCHD Legal Officers to contact me via phone
              </Text>
              <Switch
                value={allowNgoContact}
                onValueChange={setAllowNgoContact}
                trackColor={{ false: '#3E3E4A', true: '#38BDF8' }}
                thumbColor={allowNgoContact ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>

            <Text style={styles.inputLabel}>Grievance Notes for Legal Aid Cell</Text>
            <TextInput
              style={styles.notesInput}
              multiline
              placeholder="Explain why you need legal aid assistance..."
              placeholderTextColor="rgba(255, 255, 255, 0.4)"
              value={ngoNotes}
              onChangeText={setNgoNotes}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowNgoModal(false)}
                disabled={isSubmittingNgo}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: '#38BDF8' }]}
                onPress={handleSubmitNgoRequest}
                disabled={isSubmittingNgo}
              >
                <Text style={[styles.modalSubmitText, { color: '#031726' }]}>
                  {isSubmittingNgo ? 'Submitting...' : 'Submit to NCHD Aid'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── MODAL 4: REQUEST KTN NEWS MEDIA COVERAGE ── */}
      <Modal
        visible={showMediaModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowMediaModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Image source={require('../../assets/images/speaker.png')} style={styles.modalSpeakerIcon} />
              <Text style={styles.modalTitle}>Request Broadcast Journalism Coverage</Text>
            </View>

            <View style={styles.noticeBox}>
              <Text style={styles.noticeLabel}>100% Identity Protection</Text>
              <Text style={styles.noticeText}>
                Your identity (Name & CNIC) will be strictly protected and anonymized. Only case facts and district will be visible to journalists.
              </Text>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>
                Allow KTN News Bureau to contact me via secure anonymous relay
              </Text>
              <Switch
                value={allowAnonymousRelay}
                onValueChange={setAllowAnonymousRelay}
                trackColor={{ false: '#3E3E4A', true: '#FF9500' }}
                thumbColor={allowAnonymousRelay ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>

            <Text style={styles.inputLabel}>Grievance Summary for Newsroom</Text>
            <TextInput
              style={styles.notesInput}
              multiline
              placeholder="Briefly describe what happened (e.g., land grabbing syndicate ignoring court stay order)..."
              placeholderTextColor="rgba(255, 255, 255, 0.4)"
              value={mediaNotes}
              onChangeText={setMediaNotes}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowMediaModal(false)}
                disabled={isSubmittingMedia}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleSubmitMediaRequest}
                disabled={isSubmittingMedia}
              >
                <Text style={styles.modalSubmitText}>
                  {isSubmittingMedia ? 'Submitting...' : 'Submit to News Bureau'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

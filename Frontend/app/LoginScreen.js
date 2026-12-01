import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  StatusBar,
  useWindowDimensions,
  Alert,
  Image,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import api from '../constants/api';
import { saveSession } from '../constants/authStore';
import { setLawyerProfileFromUser } from './(lawyer)/MockStore';
import { setCitizenProfileFromUser } from './(citizen)/MockStore';
import { useAppTranslation } from '../utils/translationHelper';
import VerifyOtpModal from '../components/VerifyOtpModal';

const roleConfig = {
  citizen: {
    label: 'Citizen Portal',
    subLabel: 'Legal Empowerment for Citizens',
    color: '#FF9500',
    topGlow: 'rgba(255, 149, 0, 0.4)',
    canSignUp: true,
  },
  lawyer: {
    label: 'Lawyer Portal',
    subLabel: 'Advocate Legal Practice',
    color: '#FFB300',
    topGlow: 'rgba(255, 179, 0, 0.4)',
    canSignUp: true,
  },
  ngo: {
    label: 'NGO - National commission for human development (NCHD)',
    subLabel: 'Institutional Human Development Portal',
    color: '#FF7A29',
    topGlow: 'rgba(255, 122, 41, 0.4)',
    canSignUp: false,
  },
  media: {
    label: 'Media - KTN news',
    subLabel: 'Court Reporting & Broadcast Journalism',
    color: '#F59E0B',
    topGlow: 'rgba(245, 158, 11, 0.4)',
    canSignUp: false,
  },
  admin: {
    label: 'Admin Panel',
    subLabel: 'Sindh Bar Council Governance',
    color: '#EF4444',
    topGlow: 'rgba(239, 68, 68, 0.36)',
    canSignUp: false,
  },
};

const SINDH_DISTRICTS = [
  'Badin', 'Dadu', 'Ghotki', 'Hyderabad', 'Jacobabad',
  'Jamshoro', 'Karachi Central', 'Karachi East', 'Karachi South',
  'Karachi West', 'Kashmore', 'Khairpur', 'Korangi', 'Larkana',
  'Malir', 'Matiari', 'Mirpur Khas', 'Naushahro Feroze',
  'Qambar Shahdadkot', 'Sanghar', 'Shaheed Benazirabad',
  'Shikarpur', 'Sukkur', 'Tando Allahyar', 'Tando Muhammad Khan',
  'Tharparkar', 'Thatta', 'Umerkot',
];

// ── VALIDATION HELPERS ─────────────────────────────────────────────────────

const validateName = (val) => {
  if (!val) return 'Name is required';
  if (!/^[a-zA-Z\s]+$/.test(val)) return 'Name must contain letters only';
  if (val.trim().length < 3) return 'Name must be at least 3 characters';
  return null;
};

const validateCNIC = (val) => {
  const raw = val.replace(/-/g, '');
  if (!val) return 'CNIC is required';
  if (!/^\d{5}-\d{7}-\d{1}$/.test(val)) return 'Format must be: xxxxx-xxxxxxx-x';
  if (raw.length !== 13) return 'CNIC must be 13 digits';

  const prefix = parseInt(raw.substring(0, 2));
  if (prefix < 41 || prefix > 45) return 'Only Sindh CNICs are accepted';
  return null;
};

const formatPhone = (val) => {
  if (!val) return '';
  let digits = val.replace(/\D/g, '');
  if (digits.length >= 1 && digits[0] !== '0') {
    digits = '03' + digits;
  } else if (digits.length >= 2 && digits.slice(0, 2) !== '03') {
    digits = '03' + digits.slice(2);
  }
  if (digits.length > 11) digits = digits.slice(0, 11);
  if (digits.length > 4) {
    return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  }
  return digits;
};

const validatePhone = (val) => {
  if (!val) return 'Phone number is required';
  const digits = val.replace(/\D/g, '');
  if (!/^03\d{9}$/.test(digits) || digits.length !== 11) {
    return 'Invalid phone number format';
  }
  return null;
};

const validatePassword = (val) => {
  if (!val) return 'Password is required';
  if (val.length < 8) return 'Password must be at least 8 characters';
  if (!/[a-z]/.test(val)) return 'Must contain at least one lowercase letter';
  if (!/[0-9]/.test(val)) return 'Must contain at least one number';
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(val))
    return 'Must contain at least one special character';
  return null;
};

const validateEmail = (val) => {
  if (!val) return 'Email is required';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(val)) return 'Please enter a valid email address';
  return null;
};

const getPasswordStrength = (val) => {
  if (!val) return { label: '', color: '#555', width: '0%' };
  let score = 0;
  if (val.length >= 8) score++;
  if (/[a-z]/.test(val)) score++;
  if (/[0-9]/.test(val)) score++;
  if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(val)) score++;
  if (score <= 2) return { label: 'Weak',   color: '#ef4444', width: '33%' };
  if (score <= 3) return { label: 'Fair',   color: '#f59e0b', width: '60%' };
  if (score <= 4) return { label: 'Good',   color: '#38bdf8', width: '80%' };
  return           { label: 'Strong', color: '#22c55e', width: '100%' };
};

const formatCNIC = (val) => {
  const digits = val.replace(/[^\d]/g, '');
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12, 13)}`;
};

// ── REUSABLE SUB-COMPONENTS ────────────────────────────────────────────────

const PasswordInput = ({ label, placeholder, value, onChangeText, color }) => {
  const [show, setShow] = useState(false);
  return (
    <>
      <Text style={styles.inputLabel}>{label}</Text>
      <View style={styles.passwordRow}>
        <TextInput
          style={[styles.input, { flex: 1, borderBottomWidth: 0 }]}
          placeholder={placeholder || "Enter password"}
          placeholderTextColor="rgba(255, 238, 220, 0.65)"
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!show}
          autoCapitalize="none"
        />
        <TouchableOpacity onPress={() => setShow(!show)} style={styles.eyeBtn}>
          <Image
            source={show ? require('../assets/images/show.png') : require('../assets/images/hide.png')}
            style={{ width: 22, height: 22, tintColor: color || '#FFB800' }}
            resizeMode="contain"
          />
        </TouchableOpacity>
      </View>
      <View style={[styles.inputUnderline, { backgroundColor: color || 'rgba(255, 210, 140, 0.3)' }]} />
    </>
  );
};

const DistrictPicker = ({ value, onSelect, color, placeholder, translateDistrict }) => {
  const [open, setOpen] = useState(false);
  const displayVal = value ? (translateDistrict ? translateDistrict(value) : value) : '';
  return (
    <>
      <TouchableOpacity
        style={styles.dropdownBtn}
        onPress={() => setOpen(!open)}
        activeOpacity={0.8}
      >
        <Text
          style={[
            styles.dropdownValue,
            !value && { color: 'rgba(255, 238, 220, 0.65)' },
          ]}
        >
          {displayVal || placeholder || 'Select Sindh District'}
        </Text>
        <Text style={styles.dropdownArrow}>{open ? '▲' : '▼'}</Text>
      </TouchableOpacity>
      <View style={[styles.inputUnderline, { backgroundColor: 'rgba(255, 210, 140, 0.3)' }]} />
      {open && (
        <View style={styles.dropdownList}>
          <ScrollView
            nestedScrollEnabled
            style={{ maxHeight: 200 }}
            showsVerticalScrollIndicator
          >
            {SINDH_DISTRICTS.map((d) => (
              <TouchableOpacity
                key={d}
                style={[
                  styles.dropdownItem,
                  value === d && { backgroundColor: 'rgba(255, 152, 0, 0.18)' },
                ]}
                onPress={() => {
                  onSelect(d);
                  setOpen(false);
                }}
              >
                <Text
                  style={[
                    styles.dropdownItemText,
                    value === d && { color: '#FFB800', fontWeight: '700' },
                  ]}
                >
                  {translateDistrict ? translateDistrict(d) : d}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </>
  );
};

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────

export default function LoginScreen() {
  const { role } = useLocalSearchParams();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const { t, appName, translateDistrict } = useAppTranslation();

  const [selectedRole, setSelectedRole] = useState(role || 'citizen');
  const baseConfig = roleConfig[selectedRole] || roleConfig.citizen;
  const config = {
    ...baseConfig,
    label: t(`auth.portals.${selectedRole}.label`, baseConfig.label),
    subLabel: t(`auth.portals.${selectedRole}.subLabel`, baseConfig.subLabel),
  };

  const [activeTab,   setActiveTab]   = useState('login');
  const [email,       setEmail]       = useState('');
  const [password,    setPassword]    = useState('');
  const [retypePass,  setRetypePass]  = useState('');
  const [name,        setName]        = useState('');
  const [phone,       setPhone]       = useState('');
  const [district,    setDistrict]    = useState('');
  const [cnic,        setCnic]        = useState('');
  const [sbcNumber,   setSbcNumber]   = useState('');
  const [specialty,   setSpecialty]   = useState('');
  const [selectedOfficeHours, setSelectedOfficeHours] = useState([
    '10:00 AM - 01:00 PM',
    '05:00 PM - 08:00 PM',
  ]);
  const [loading,     setLoading]     = useState(false);
  const [errors,      setErrors]      = useState({});
  const [rememberMe,  setRememberMe]  = useState(true);

  // 2FA login state
  const [twoFactorState, setTwoFactorState] = useState({
    visible: false,
    tempToken: '',
    email: '',
    targetRoute: '',
    currentRole: '',
  });

  // Signup email OTP verification state
  const [signupOtpState, setSignupOtpState] = useState({
    visible: false,
    email: '',
    endpoint: '',
    payload: null,
    targetRoute: '',
    currentRole: '',
  });

  // Forgot password modal state (3-step recovery: 1 = email, 2 = verify OTP, 3 = set new password)
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotResetToken, setForgotResetToken] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [showForgotNewPass, setShowForgotNewPass] = useState(false);
  const [showForgotConfirmPass, setShowForgotConfirmPass] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');

  const handleSendResetCode = async () => {
    if (!forgotEmail.trim()) {
      setForgotError('Please enter your email address.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(forgotEmail.trim())) {
      setForgotError('Please enter a valid email address.');
      return;
    }
    setForgotError('');
    setForgotSuccess('');
    setForgotLoading(true);

    try {
      const res = await api.post('/auth/forgot-password', {
        email: forgotEmail.trim().toLowerCase(),
      });
      setForgotOtp('');
      setForgotResetToken('');
      setForgotNewPass('');
      setForgotConfirmPass('');
      setForgotStep(2);
      setForgotSuccess(res.data?.message || 'A 6-digit recovery code has been sent to your email.');
    } catch (err) {
      setForgotError(err.response?.data?.message || err.message || 'Failed to send recovery code.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleVerifyForgotCode = async () => {
    if (!forgotOtp.trim() || forgotOtp.trim().length < 6) {
      setForgotError('Please enter the 6-digit verification code.');
      return;
    }

    setForgotError('');
    setForgotLoading(true);

    try {
      const res = await api.post('/auth/verify-otp', {
        email: forgotEmail.trim().toLowerCase(),
        otp: forgotOtp.trim(),
        purpose: 'password_reset',
      });

      setForgotResetToken(res.data?.resetToken || '');
      setForgotSuccess('Security code verified! Create your new strong password.');
      setForgotStep(3);
    } catch (err) {
      setForgotError(err.response?.data?.message || err.message || 'Invalid or expired verification code.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleCompletePasswordReset = async () => {
    const passError = validatePassword(forgotNewPass);
    if (passError) {
      setForgotError(passError);
      return;
    }
    if (!forgotConfirmPass) {
      setForgotError('Please confirm your new password.');
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotError('Passwords do not match.');
      return;
    }

    setForgotError('');
    setForgotLoading(true);

    try {
      const res = await api.post('/auth/reset-password', {
        email: forgotEmail.trim().toLowerCase(),
        resetToken: forgotResetToken,
        otp: forgotOtp.trim(),
        newPassword: forgotNewPass,
      });

      Alert.alert(
        'Password Reset Successful',
        res.data?.message || 'Your password has been reset. You can now log in with your new credentials.',
        [{ text: 'Log In Now', onPress: () => closeForgotModal() }]
      );
      setEmail(forgotEmail.trim());
      setActiveTab('login');
      closeForgotModal();
    } catch (err) {
      setForgotError(err.response?.data?.message || err.message || 'Failed to reset password.');
    } finally {
      setForgotLoading(false);
    }
  };

  const closeForgotModal = () => {
    setShowForgotModal(false);
    setForgotStep(1);
    setForgotEmail('');
    setForgotOtp('');
    setForgotResetToken('');
    setForgotNewPass('');
    setForgotConfirmPass('');
    setShowForgotNewPass(false);
    setShowForgotConfirmPass(false);
    setForgotLoading(false);
    setForgotError('');
    setForgotSuccess('');
  };

  // 2FA Verification Handlers
  const handleVerify2FA = async (code) => {
    const res = await api.post('/auth/verify-2fa', {
      tempToken: twoFactorState.tempToken,
      otp: code,
    });
    if (res.data && res.data.token) {
      const userObj = res.data.lawyer || res.data.citizen || res.data.ngo || res.data.media || res.data.admin || res.data.user;
      saveSession({
        token: res.data.token,
        role: twoFactorState.currentRole,
        user: userObj,
        id: userObj?.id,
      });
      if (twoFactorState.currentRole === 'lawyer' && userObj) setLawyerProfileFromUser(userObj);
      if (twoFactorState.currentRole === 'citizen' && userObj) setCitizenProfileFromUser(userObj);

      const target = twoFactorState.targetRoute;
      setTwoFactorState({ visible: false, tempToken: '', email: '', targetRoute: '', currentRole: '' });

      if (Platform.OS === 'web') {
        router.replace(target);
      } else {
        router.replace(target);
      }
    }
  };

  const handleResend2FA = async () => {
    await api.post('/auth/send-otp', {
      email: twoFactorState.email,
      purpose: 'login_2fa',
    });
  };

  // Signup OTP Verification Handlers
  const handleVerifySignupOtp = async (code) => {
    // 1. Verify OTP code
    await api.post('/auth/verify-otp', {
      email: signupOtpState.email,
      otp: code,
      purpose: 'signup_verification',
    });

    // 2. Perform Account Registration
    const response = await api.post(signupOtpState.endpoint, signupOtpState.payload);
    if (response.data && (response.data.token || response.data.success !== false)) {
      try {
        const userObj = response.data.lawyer || response.data.citizen || response.data.ngo || response.data.media || response.data.admin || response.data.user;
        saveSession({
          token: response.data.token,
          role: signupOtpState.currentRole,
          user: userObj,
          id: userObj?.id,
        });
        if (signupOtpState.currentRole === 'lawyer' && userObj) setLawyerProfileFromUser(userObj);
        if (signupOtpState.currentRole === 'citizen' && userObj) setCitizenProfileFromUser(userObj);
      } catch (_) {}

      try {
        api.post('/translate/trigger', {
          name: name.trim(),
          fullName: name.trim(),
          district: district.trim(),
          role: signupOtpState.currentRole,
        }).catch(() => {});
      } catch (_) {}

      const target = signupOtpState.targetRoute;
      setSignupOtpState({ visible: false, email: '', endpoint: '', payload: null, targetRoute: '', currentRole: '' });

      if (Platform.OS === 'web') {
        router.replace(target);
      } else {
        Alert.alert(
          'Registration Successful',
          'Your email has been verified! Welcome to Barq-e-Insaf.',
          [{ text: 'Continue', onPress: () => router.replace(target) }]
        );
      }
    }
  };

  const handleResendSignupOtp = async () => {
    await api.post('/auth/send-otp', {
      email: signupOtpState.email,
      purpose: 'signup_verification',
    });
  };

  const strength = getPasswordStrength(password);
  const clearErrors = () => setErrors({});

  // ── AUTHENTICATED LOGIN ──
  const handleLogin = async () => {
    clearErrors();
    const currentRole = selectedRole || role || 'citizen';
    const newErrors = {};
    const trimmedInput = email.trim();
    const isPhoneNumber = /^03\d/.test(trimmedInput.replace(/\s|-/g, '')) || /^\d+$/.test(trimmedInput.replace(/\s|-/g, ''));

    if (!trimmedInput) {
      newErrors.email = 'Email address or phone number is required.';
    } else if (isPhoneNumber) {
      const phoneErr = validatePhone(trimmedInput);
      if (phoneErr) newErrors.email = phoneErr;
    }
    if (!password) newErrors.password = 'Password is required.';

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setLoading(true);

    try {
      let endpoint = '';
      let targetRoute = '';

      if (currentRole === 'citizen') {
        endpoint = '/citizens/login';
        targetRoute = '/(citizen)/CitizenHome';
      } else if (currentRole === 'lawyer') {
        endpoint = '/lawyers/login';
        targetRoute = '/(lawyer)/LawyerHome';
      } else if (currentRole === 'admin') {
        endpoint = '/admin/login';
        targetRoute = '/(Admin)';
      } else if (currentRole === 'ngo') {
        endpoint = '/ngo/login';
        targetRoute = '/(ngo)/NGOHome';
      } else if (currentRole === 'media') {
        endpoint = '/media/login';
        targetRoute = '/(media)/MediaHome';
      }

      const rawDigits = trimmedInput.replace(/\D/g, '');
      const cleanEmail = email.trim().toLowerCase();
      const cleanPassword = password.trim();
      console.log(`[AUTH] Logging in to ${endpoint} with ${trimmedInput}`);
      const response = await api.post(endpoint, {
        email: isPhoneNumber ? (rawDigits + '@barqeinsaf.pk') : cleanEmail,
        phone: isPhoneNumber ? rawDigits : undefined,
        identifier: trimmedInput,
        password: cleanPassword,
      });

      console.log('[AUTH] Login response:', response.data);

      // Check if Two-Factor Authentication (2FA) is required
      if (response.data && response.data.requires2FA) {
        setTwoFactorState({
          visible: true,
          tempToken: response.data.tempToken,
          email: response.data.email || cleanEmail,
          targetRoute: targetRoute,
          currentRole: currentRole,
        });
        return;
      }

      if (response.data && (response.data.token || response.data.success !== false)) {
        try {
          const userObj = response.data.lawyer || response.data.citizen || response.data.ngo || response.data.media || response.data.admin || response.data.user;
          saveSession({
            token: response.data.token,
            role: currentRole,
            user: userObj,
            id: userObj?.id,
          });
          if (currentRole === 'lawyer' && userObj) setLawyerProfileFromUser(userObj);
          if (currentRole === 'citizen' && userObj) setCitizenProfileFromUser(userObj);
        } catch (_) {}

        if (Platform.OS === 'web') {
          router.replace(targetRoute);
        } else {
          Alert.alert(
            'Login Successful',
            `Welcome back to ${config.label}!`,
            [
              {
                text: 'Continue',
                onPress: () => router.replace(targetRoute),
              },
            ]
          );
        }
      }
    } catch (err) {
      console.error('[AUTH] Login error:', err.response?.data || err.message);
      const serverMessage =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Unable to connect to server. Please check your credentials.';

      Alert.alert(
        'Login Failed',
        serverMessage,
        [{ text: 'OK' }]
      );
      setErrors((prev) => ({ ...prev, general: serverMessage }));
    } finally {
      setLoading(false);
    }
  };

  // ── AUTHENTICATED SIGNUP / REGISTER ──
  const handleSignup = async () => {
    clearErrors();
    const currentRole = selectedRole || role || 'citizen';
    const newErrors = {};

    if (!name.trim()) newErrors.name = 'Full Name is required.';
    if (!phone.trim()) newErrors.phone = 'Phone number is required.';
    if (!district.trim()) newErrors.district = 'District is required.';
    if (!email.trim()) newErrors.email = 'Email address is required.';
    const passError = validatePassword(password);
    if (passError) newErrors.password = passError;
    if (currentRole !== 'admin') {
      if (!retypePass) newErrors.retypePass = 'Please confirm your password.';
      else if (password !== retypePass) newErrors.retypePass = 'Passwords do not match.';
    }

    if (currentRole === 'lawyer') {
      if (!sbcNumber.trim()) newErrors.sbcNumber = 'SBC Bar License Number is required.';
      if (!cnic.trim()) newErrors.cnic = 'CNIC is required for lawyer verification.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setLoading(true);

    try {
      let endpoint = '';
      let targetRoute = '';
      let payload = {};

      if (currentRole === 'citizen') {
        endpoint = '/citizens/register';
        targetRoute = '/(citizen)/CitizenHome';
        payload = {
          fullName: name.trim(),
          phone: phone.trim(),
          district: district.trim(),
          email: email.trim(),
          password: password,
          confirmPassword: retypePass,
        };
      } else if (currentRole === 'lawyer') {
        endpoint = '/lawyers/register';
        targetRoute = '/(lawyer)/LawyerHome';
        payload = {
          name: name.trim(),
          phone: phone.trim(),
          cnic: cnic.trim(),
          district: district.trim(),
          sbcNumber: sbcNumber.trim(),
          specialty: specialty.trim() || 'General Law',
          officeHours: selectedOfficeHours,
          email: email.trim(),
          password: password,
          confirmPassword: retypePass,
        };
      } else if (currentRole === 'ngo') {
        endpoint = '/ngo/register';
        targetRoute = '/(ngo)/NGOHome';
        payload = {
          fullName: name.trim(),
          phone: phone.trim(),
          cnic: cnic.trim() || null,
          district: district.trim(),
          email: email.trim(),
          password: password,
          confirmPassword: retypePass,
          organizationType: 'NGO',
        };
      } else if (currentRole === 'media') {
        endpoint = '/media/register';
        targetRoute = '/(media)/MediaHome';
        payload = {
          fullName: name.trim(),
          phone: phone.trim(),
          cnic: cnic.trim() || null,
          district: district.trim(),
          email: email.trim(),
          password: password,
          confirmPassword: retypePass,
          mediaType: 'Media',
        };
      }

      // 6-digit Email OTP Verification before creating account
      const cleanSignupEmail = email.trim().toLowerCase();
      console.log(`[AUTH] Dispatching signup OTP to ${cleanSignupEmail}`);
      await api.post('/auth/send-otp', {
        email: cleanSignupEmail,
        purpose: 'signup_verification',
      });

      setSignupOtpState({
        visible: true,
        email: cleanSignupEmail,
        endpoint,
        payload,
        targetRoute,
        currentRole,
      });
      return;
    } catch (err) {
      console.error('[AUTH] Registration error:', err.response?.data || err.message);
      let serverMessage = err.response?.data?.message || null;
      if (!serverMessage && Array.isArray(err.response?.data?.errors)) {
        serverMessage = err.response.data.errors
          .map((e) => (typeof e === 'string' ? e : e.message || e.code || ''))
          .filter(Boolean)
          .join(' ');
      }
      if (!serverMessage) {
        serverMessage = err.message || 'Registration failed. Please try again.';
      }

      Alert.alert(
        'Registration Failed',
        serverMessage,
        [{ text: 'OK' }]
      );
      setErrors((prev) => ({ ...prev, general: serverMessage }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.container}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

        {/* Deep Obsidian Background */}
        <LinearGradient
          colors={['#0C0502', '#060201', '#010101']}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />

        {/* Ambient warm glow halos */}
        <View
          pointerEvents="none"
          style={[
            styles.ambientHalo,
            {
              top: -height * 0.05,
              left: -width * 0.15,
              width: width * 0.8,
              height: width * 0.8,
              backgroundColor: config.topGlow,
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.ambientHalo,
            {
              bottom: height * 0.05,
              right: -width * 0.2,
              width: width * 0.85,
              height: width * 0.85,
              backgroundColor: 'rgba(234, 88, 12, 0.06)',
            },
          ]}
        />

        <SafeAreaView style={styles.safeArea}>
          {/* ── TOP SECTION ── */}
          <View style={styles.topSection}>
            {/* Simple '<' back button to RoleSelectScreen */}
            <TouchableOpacity
              style={styles.simpleBackBtn}
              onPress={() => router.replace('/RoleSelectScreen')}
              hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
              accessibilityLabel="Back to Role Selection"
            >
              <Image
                source={require('../assets/images/backarrow.png')}
                style={styles.backArrowImg}
                resizeMode="contain"
              />
            </TouchableOpacity>

            {/* Glowing Liquid Glass Brand Orb */}
            <View style={styles.logoOrbWrapper}>
              <View style={styles.logoCoronaGlow} pointerEvents="none" />
              <BlurView
                intensity={Platform.OS === 'ios' ? 40 : 65}
                tint="dark"
                style={styles.logoBlur}
              >
                <LinearGradient
                  colors={[
                    'rgba(255, 255, 255, 0.28)',
                    'rgba(255, 170, 50, 0.15)',
                    'rgba(20, 10, 4, 0.5)',
                  ]}
                  start={{ x: 0.2, y: 0 }}
                  end={{ x: 0.8, y: 1 }}
                  style={styles.logoGradient}
                >
                  <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M13 2L4 14h6l-1 8 9-12h-6z"
                      stroke="#FFE8C5"
                      strokeWidth={1.5}
                      strokeLinejoin="round"
                    />
                  </Svg>
                </LinearGradient>
              </BlurView>
            </View>

            <Text style={styles.appName}>{appName.toUpperCase()}</Text>
            <View style={[styles.portalBadge, selectedRole === 'ngo' && { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={[styles.portalName, { color: '#FFFFFF' }, selectedRole === 'ngo' && { textAlign: 'center' }]}>
                {t(config.label).toUpperCase()}
              </Text>
            </View>
            {config.subLabel ? (
              <Text style={styles.portalSubText}>{t(config.subLabel)}</Text>
            ) : null}
          </View>

          {/* ── FORM CONTAINER (FROSTED GLASS CARD) ── */}
          <View style={styles.formCardContainer}>
            <BlurView
              intensity={Platform.OS === 'ios' ? 40 : 65}
              tint="dark"
              style={styles.cardBlur}
            >
              <LinearGradient
                colors={[
                  'rgba(255, 160, 40, 0.08)',
                  'rgba(255, 255, 255, 0.02)',
                  'rgba(16, 8, 3, 0.55)',
                ]}
                style={styles.cardGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
              >
                <View style={styles.cardSheen} pointerEvents="none" />

                <ScrollView
                  contentContainerStyle={styles.formWrapper}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* TABS - LOGIN / SIGNUP (Sign Up only shown if allowed for role) */}
                  {config.canSignUp ? (
                    <View style={styles.tabRow}>
                      <TouchableOpacity
                        style={[styles.tabBtn, activeTab === 'login' && styles.tabActive]}
                        onPress={() => {
                          setActiveTab('login');
                          clearErrors();
                        }}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.tabText,
                            activeTab === 'login' && styles.tabTextActive,
                          ]}
                        >
                          {t('auth.loginTab', 'LOGIN')}
                        </Text>
                        {activeTab === 'login' && (
                          <View style={[styles.activeTabIndicator, { backgroundColor: config.color }]} />
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.tabBtn, activeTab === 'signup' && styles.tabActive]}
                        onPress={() => {
                          setActiveTab('signup');
                          clearErrors();
                        }}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.tabText,
                            activeTab === 'signup' && styles.tabTextActive,
                          ]}
                        >
                          {t('auth.signupTab', 'SIGN UP')}
                        </Text>
                        {activeTab === 'signup' && (
                          <View style={[styles.activeTabIndicator, { backgroundColor: config.color }]} />
                        )}
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.loginOnlyHeader}>
                      <Text style={[styles.loginOnlyTitle, { color: config.color }]}>
                        {t('auth.securePortalLogin', 'SECURE PORTAL LOGIN')}
                      </Text>
                      <Text style={styles.loginOnlySubtitle}>
                        {t('auth.credentialsRequired', 'Authorized credentials required')}
                      </Text>
                    </View>
                  )}

                  {/* ── SIGNUP FIELDS ── */}
                  {activeTab === 'signup' && selectedRole !== 'admin' && (
                    <>
                      {/* NAME */}
                      <Text style={styles.inputLabel}>{t('auth.fullName', 'Full Name')}</Text>
                      <TextInput
                        style={styles.input}
                        placeholder={t('auth.fullNamePlaceholder', 'e.g. Ali Khan')}
                        placeholderTextColor="rgba(255, 238, 220, 0.65)"
                        value={name}
                        onChangeText={(v) => {
                          if (/^[a-zA-Z\s]*$/.test(v)) setName(v);
                        }}
                      />
                      {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}

                      {/* PHONE */}
                      <Text style={styles.inputLabel}>{t('auth.phone', 'Phone Number')}</Text>
                      <TextInput
                        style={styles.input}
                        placeholder={t('auth.phonePlaceholder', '03001234567')}
                        placeholderTextColor="rgba(255, 238, 220, 0.65)"
                        value={phone}
                        onChangeText={(v) => {
                          setPhone(formatPhone(v));
                        }}
                        keyboardType="number-pad"
                      />
                      {errors.phone && <Text style={styles.errorText}>{errors.phone}</Text>}

                      {/* CNIC - For Lawyer & NGO only */}
                      {selectedRole !== 'citizen' && (
                        <>
                          <Text style={styles.inputLabel}>{t('auth.cnic', 'CNIC (Sindh Only)')}</Text>
                          <TextInput
                            style={styles.input}
                            placeholder="42101-1234567-1"
                            placeholderTextColor="rgba(255, 238, 220, 0.65)"
                            value={cnic}
                            onChangeText={(v) => {
                              const formatted = formatCNIC(v);
                              if (formatted.length <= 15) setCnic(formatted);
                            }}
                            keyboardType="number-pad"
                            maxLength={15}
                          />
                          {errors.cnic && <Text style={styles.errorText}>{errors.cnic}</Text>}
                        </>
                      )}

                      {/* DISTRICT */}
                      <Text style={styles.inputLabel}>{t('auth.district', 'District')}</Text>
                      <DistrictPicker
                        value={district}
                        onSelect={setDistrict}
                        color={config.color}
                        placeholder={t('auth.selectDistrict', 'Select Sindh District')}
                        translateDistrict={translateDistrict}
                      />
                      {errors.district && <Text style={styles.errorText}>{errors.district}</Text>}

                      {/* LAWYER FIELDS */}
                      {selectedRole === 'lawyer' && (
                        <>
                          <Text style={styles.inputLabel}>{t('auth.sbcLicense', 'SBC Bar License Number')}</Text>
                          <TextInput
                            style={styles.input}
                            placeholder="SBC-4421"
                            placeholderTextColor="rgba(255, 238, 220, 0.65)"
                            value={sbcNumber}
                            onChangeText={setSbcNumber}
                          />
                          {errors.sbcNumber && (
                            <Text style={styles.errorText}>{errors.sbcNumber}</Text>
                          )}

                          <Text style={styles.inputLabel}>{t('auth.specialty', 'Legal Specialty')}</Text>
                          <TextInput
                            style={styles.input}
                            placeholder={t('auth.specialtyPlaceholder', 'Criminal / Property / Family')}
                            placeholderTextColor="rgba(255, 238, 220, 0.65)"
                            value={specialty}
                            onChangeText={setSpecialty}
                          />
                          {errors.specialty && (
                            <Text style={styles.errorText}>{errors.specialty}</Text>
                          )}

                          <Text style={[styles.inputLabel, { marginTop: 12 }]}>
                            {t('auth.officeHours', 'Available Office Timings')}
                          </Text>
                          <Text style={{ fontSize: 11, color: 'rgba(255, 230, 200, 0.6)', marginBottom: 8 }}>
                            {t('auth.officeHoursDesc', 'Tick the consultation slots when you will be available for citizens')}
                          </Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                            {[
                              '09:00 AM - 12:00 PM',
                              '10:00 AM - 01:00 PM',
                              '02:00 PM - 05:00 PM',
                              '05:00 PM - 08:00 PM',
                              '07:00 PM - 09:00 PM',
                            ].map((slot) => {
                              const isSelected = selectedOfficeHours.includes(slot);
                              return (
                                <TouchableOpacity
                                  key={slot}
                                  style={{
                                    paddingHorizontal: 10,
                                    paddingVertical: 7,
                                    borderRadius: 8,
                                    borderWidth: 1.2,
                                    borderColor: isSelected ? '#FF9500' : 'rgba(255, 180, 80, 0.25)',
                                    backgroundColor: isSelected ? 'rgba(255, 149, 0, 0.22)' : 'rgba(255, 255, 255, 0.04)',
                                  }}
                                  onPress={() => {
                                    if (isSelected) {
                                      if (selectedOfficeHours.length > 1) {
                                        setSelectedOfficeHours(selectedOfficeHours.filter((s) => s !== slot));
                                      }
                                    } else {
                                      setSelectedOfficeHours([...selectedOfficeHours, slot]);
                                    }
                                  }}
                                  activeOpacity={0.8}
                                >
                                  <Text
                                    style={{
                                      fontSize: 10.5,
                                      color: isSelected ? '#FFFFFF' : 'rgba(255, 255, 255, 0.7)',
                                      fontWeight: isSelected ? '700' : '500',
                                    }}
                                  >
                                    {slot}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </>
                      )}
                    </>
                  )}

                  {/* ── COMMON FIELDS ── */}
                  <Text style={styles.inputLabel}>{t('auth.emailLabel', 'Email Address')}</Text>
                  <TextInput
                    style={styles.input}
                    placeholder={t('auth.emailPlaceholder', 'user@barqeinsaf.pk')}
                    placeholderTextColor="rgba(255, 238, 220, 0.65)"
                    value={email}
                    onChangeText={(val) => {
                      if (/^03\d*/.test(val) || (/^\d+$/.test(val) && val.startsWith('0'))) {
                        setEmail(formatPhone(val));
                      } else {
                        setEmail(val);
                      }
                    }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}

                  {/* PASSWORD */}
                  <PasswordInput
                    label={t('auth.passwordLabel', 'Password')}
                    placeholder={t('auth.enterPassword', 'Enter password')}
                    value={password}
                    onChangeText={setPassword}
                    color={config.color}
                  />

                  {/* PASSWORD STRENGTH */}
                  {activeTab === 'signup' && password.length > 0 && selectedRole !== 'admin' && (
                    <View style={styles.strengthWrap}>
                      <View style={styles.strengthTrack}>
                        <View
                          style={[
                            styles.strengthFill,
                            {
                              width: strength.width,
                              backgroundColor: strength.color,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.strengthLabel, { color: strength.color }]}>
                        {strength.label}
                      </Text>
                    </View>
                  )}

                  {/* PASSWORD REQUIREMENTS */}
                  {activeTab === 'signup' && selectedRole !== 'admin' && (
                    <View style={styles.requirementsBox}>
                      <Text style={styles.requirementsTitle}>{t('auth.passwordCriteria', 'Password criteria:')}</Text>
                      {[
                        { label: t('auth.charRequirement', 'At least 8 characters'),        pass: password.length >= 8 },
                        { label: t('auth.lowercaseRequirement', 'One lowercase letter (a-z)'),    pass: /[a-z]/.test(password) },
                        { label: t('auth.numberRequirement', 'One number (0-9)'),              pass: /[0-9]/.test(password) },
                        { label: t('auth.symbolRequirement', 'One special symbol (!@#...)'),   pass: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password) },
                      ].map((req, i) => (
                        <Text
                          key={i}
                          style={[
                            styles.requirementItem,
                            { color: req.pass ? '#22c55e' : 'rgba(255, 230, 205, 0.45)' },
                          ]}
                        >
                          {req.pass ? '[x]' : '[-]'} {req.label}
                        </Text>
                      ))}
                    </View>
                  )}

                  {errors.password && <Text style={styles.errorText}>{errors.password}</Text>}

                  {/* RETYPE PASSWORD */}
                  {activeTab === 'signup' && selectedRole !== 'admin' && (
                    <>
                      <PasswordInput
                        label={t('auth.confirmPassword', 'Confirm Password')}
                        placeholder={t('auth.enterPassword', 'Enter password')}
                        value={retypePass}
                        onChangeText={setRetypePass}
                        color={config.color}
                      />
                      {retypePass.length > 0 && (
                        <Text
                          style={{
                            fontSize: 11,
                            marginTop: 6,
                            fontWeight: '600',
                            color: password === retypePass ? '#22c55e' : '#ef4444',
                          }}
                        >
                          {password === retypePass ? t('auth.passwordsMatch', 'Passwords match') : t('auth.passwordsDoNotMatch', 'Passwords do not match')}
                        </Text>
                      )}
                      {errors.retypePass && (
                        <Text style={styles.errorText}>{errors.retypePass}</Text>
                      )}
                    </>
                  )}

                  {/* REMEMBER ME & FORGOT PASSWORD */}
                  {activeTab === 'login' && (
                    <View style={styles.rememberRow}>
                      <TouchableOpacity
                        style={styles.rememberCheckboxRow}
                        activeOpacity={0.8}
                        onPress={() => setRememberMe(!rememberMe)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: rememberMe }}
                      >
                        <View
                          style={[
                            styles.checkboxBox,
                            rememberMe && [
                              styles.checkboxBoxActive,
                              { borderColor: config.color, backgroundColor: config.color + '26' },
                            ],
                          ]}
                        >
                          {rememberMe && (
                            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: config.color }} />
                          )}
                        </View>
                        <Text style={styles.rememberLabel}>{t('auth.rememberMe', 'Remember Me')}</Text>
                      </TouchableOpacity>

                      <TouchableOpacity 
                        activeOpacity={0.8}
                        onPress={() => {
                          setForgotEmail(email.trim());
                          setShowForgotModal(true);
                        }}
                      >
                        <Text style={[styles.forgotText, { color: config.color }]}>
                          {t('auth.forgotPassword', 'Forgot password?')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* GENERAL ERROR BANNER */}
                  {errors.general && (
                    <View style={styles.generalErrorBox}>
                      <Text style={styles.generalErrorText}>{errors.general}</Text>
                    </View>
                  )}

                  {/* ── LIQUID GLASS SUBMIT BUTTON ── */}
                  <View style={styles.submitBtnWrapper}>
                    <TouchableOpacity
                      style={styles.submitTouch}
                      activeOpacity={0.82}
                      onPress={activeTab === 'login' ? handleLogin : handleSignup}
                      disabled={loading}
                      accessibilityRole="button"
                    >
                      <View style={styles.submitCoronaGlow} pointerEvents="none" />
                      <BlurView
                        intensity={Platform.OS === 'ios' ? 40 : 65}
                        tint="dark"
                        style={styles.submitBlur}
                        pointerEvents="none"
                      >
                        <LinearGradient
                          colors={[
                            'rgba(255, 255, 255, 0.25)',
                            'rgba(255, 170, 50, 0.14)',
                            'rgba(22, 11, 4, 0.55)',
                          ]}
                          start={{ x: 0.5, y: 0 }}
                          end={{ x: 0.5, y: 1 }}
                          style={styles.submitGradient}
                        >
                          <View style={styles.submitSheen} />
                          {loading ? (
                            <ActivityIndicator color="#FFEED6" />
                          ) : (
                            <Text style={styles.submitBtnText}>
                              {activeTab === 'login'
                                ? t('auth.loginBtn', 'LOGIN')
                                : t('auth.registerBtn', 'REGISTER')}
                            </Text>
                          )}
                        </LinearGradient>
                      </BlurView>
                    </TouchableOpacity>
                  </View>

                </ScrollView>
              </LinearGradient>
            </BlurView>
          </View>
        </SafeAreaView>

        {/* ── FORGOT PASSWORD MODAL (3-STEP: EMAIL -> VERIFY CODE -> SET NEW PASSWORD) ── */}
        <Modal
          visible={showForgotModal}
          transparent={true}
          animationType="fade"
          onRequestClose={closeForgotModal}
        >
          <View style={styles.forgotModalOverlay}>
            <View style={[styles.forgotModalCard, { maxHeight: '90%' }]}>
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <View style={styles.forgotModalHeader}>
                  <Text style={styles.forgotModalTitle}>
                    {forgotStep === 1
                      ? t('auth.resetPassword', 'Reset Password')
                      : forgotStep === 2
                      ? 'Verify Recovery Code'
                      : 'Set New Password'}
                  </Text>
                  <TouchableOpacity onPress={closeForgotModal} style={styles.forgotCloseBtn}>
                    <Text style={styles.forgotCloseText}>X</Text>
                  </TouchableOpacity>
                </View>

                {forgotStep === 1 ? (
                  <>
                    <Text style={styles.forgotModalSubtitle}>
                      {t('auth.resetDesc', 'Enter your registered email address to receive a 6-digit password reset security code.')}
                    </Text>

                    <Text style={[styles.inputLabel, { marginTop: 16 }]}>{t('auth.emailLabel', 'Email Address').toUpperCase()}</Text>
                    <TextInput
                      style={[styles.input, { color: '#FFFFFF', borderBottomColor: '#FF9500' }]}
                      placeholder={t('auth.emailPlaceholder', 'user@barqeinsaf.pk')}
                      placeholderTextColor="rgba(255, 238, 220, 0.65)"
                      value={forgotEmail}
                      onChangeText={(tVal) => {
                        setForgotEmail(tVal);
                        if (forgotError) setForgotError('');
                      }}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoFocus
                    />
                    {forgotError ? (
                      <Text style={[styles.errorText, { marginTop: 6 }]}>{forgotError}</Text>
                    ) : null}

                    <View style={styles.forgotBtnRow}>
                      <TouchableOpacity
                        style={styles.forgotCancelBtn}
                        onPress={closeForgotModal}
                        disabled={forgotLoading}
                      >
                        <Text style={styles.forgotCancelText}>{t('common.cancel', 'Cancel')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.forgotSubmitBtn, { backgroundColor: config.color || '#FF9500' }]}
                        onPress={handleSendResetCode}
                        disabled={forgotLoading}
                      >
                        {forgotLoading ? (
                          <ActivityIndicator size="small" color="#0A0402" />
                        ) : (
                          <Text style={styles.forgotSubmitText}>Send Recovery Code</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                ) : forgotStep === 2 ? (
                  <>
                    <Text style={styles.forgotModalSubtitle}>
                      Enter the 6-digit verification code sent to {forgotEmail.trim()} to continue.
                    </Text>

                    {forgotSuccess ? (
                      <Text style={{ color: '#22c55e', fontSize: 11.5, fontWeight: '700', marginTop: 8 }}>
                        {forgotSuccess}
                      </Text>
                    ) : null}

                    <Text style={[styles.inputLabel, { marginTop: 14 }]}>6-DIGIT VERIFICATION CODE</Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          color: '#FFFFFF',
                          borderBottomColor: '#FF9500',
                          fontSize: 22,
                          fontWeight: '900',
                          letterSpacing: 8,
                          textAlign: 'center',
                        },
                      ]}
                      placeholder="123456"
                      placeholderTextColor="rgba(255, 238, 220, 0.4)"
                      value={forgotOtp}
                      onChangeText={(v) => {
                        setForgotOtp(v.replace(/[^0-9]/g, '').slice(0, 6));
                        if (forgotError) setForgotError('');
                      }}
                      keyboardType="number-pad"
                      maxLength={6}
                      autoFocus
                    />

                    <TouchableOpacity
                      onPress={handleSendResetCode}
                      disabled={forgotLoading}
                      style={{ alignSelf: 'flex-end', marginTop: 8 }}
                    >
                      <Text style={{ color: config.color || '#FF9500', fontSize: 12, fontWeight: '700' }}>
                        Resend Code
                      </Text>
                    </TouchableOpacity>

                    {forgotError ? (
                      <Text style={[styles.errorText, { marginTop: 8 }]}>{forgotError}</Text>
                    ) : null}

                    <View style={styles.forgotBtnRow}>
                      <TouchableOpacity
                        style={styles.forgotCancelBtn}
                        onPress={() => {
                          setForgotError('');
                          setForgotSuccess('');
                          setForgotStep(1);
                        }}
                        disabled={forgotLoading}
                      >
                        <Text style={styles.forgotCancelText}>Back</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.forgotSubmitBtn, { backgroundColor: config.color || '#FF9500' }]}
                        onPress={handleVerifyForgotCode}
                        disabled={forgotLoading}
                      >
                        {forgotLoading ? (
                          <ActivityIndicator size="small" color="#0A0402" />
                        ) : (
                          <Text style={styles.forgotSubmitText}>Verify Code</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={styles.forgotModalSubtitle}>
                      Code verified for {forgotEmail.trim()}. Choose a strong new password matching all security requirements.
                    </Text>

                    {forgotSuccess ? (
                      <Text style={{ color: '#22c55e', fontSize: 11.5, fontWeight: '700', marginTop: 6 }}>
                        {forgotSuccess}
                      </Text>
                    ) : null}

                    <Text style={[styles.inputLabel, { marginTop: 14 }]}>NEW PASSWORD</Text>
                    <View style={[styles.passwordRow, { borderBottomColor: '#FF9500' }]}>
                      <TextInput
                        style={[styles.input, { flex: 1, borderBottomWidth: 0, color: '#FFFFFF' }]}
                        placeholder="Enter strong new password"
                        placeholderTextColor="rgba(255, 238, 220, 0.65)"
                        value={forgotNewPass}
                        onChangeText={(v) => {
                          setForgotNewPass(v);
                          if (forgotError) setForgotError('');
                        }}
                        secureTextEntry={!showForgotNewPass}
                        autoCapitalize="none"
                        autoFocus
                      />
                      <TouchableOpacity onPress={() => setShowForgotNewPass(!showForgotNewPass)} style={styles.eyeBtn}>
                        <Image
                          source={showForgotNewPass ? require('../assets/images/show.png') : require('../assets/images/hide.png')}
                          style={{ width: 22, height: 22, tintColor: config.color || '#FFB800' }}
                          resizeMode="contain"
                        />
                      </TouchableOpacity>
                    </View>

                    {forgotNewPass.length > 0 && (() => {
                      const fs = getPasswordStrength(forgotNewPass);
                      return (
                        <View style={styles.strengthWrap}>
                          <View style={styles.strengthTrack}>
                            <View style={[styles.strengthFill, { width: fs.width, backgroundColor: fs.color }]} />
                          </View>
                          <Text style={[styles.strengthLabel, { color: fs.color }]}>{fs.label}</Text>
                        </View>
                      );
                    })()}

                    <View style={styles.requirementsBox}>
                      <Text style={styles.requirementsTitle}>{t('auth.passwordCriteria', 'Password criteria:')}</Text>
                      {[
                        { label: t('auth.charRequirement', 'At least 8 characters'), pass: forgotNewPass.length >= 8 },
                        { label: t('auth.lowercaseRequirement', 'One lowercase letter (a-z)'), pass: /[a-z]/.test(forgotNewPass) },
                        { label: t('auth.numberRequirement', 'One number (0-9)'), pass: /[0-9]/.test(forgotNewPass) },
                        { label: t('auth.symbolRequirement', 'One special symbol (!@#...)'), pass: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(forgotNewPass) },
                      ].map((req, i) => (
                        <Text
                          key={i}
                          style={[
                            styles.requirementItem,
                            { color: req.pass ? '#22c55e' : 'rgba(255, 230, 205, 0.45)' },
                          ]}
                        >
                          {req.pass ? '[x]' : '[-]'} {req.label}
                        </Text>
                      ))}
                    </View>

                    <Text style={[styles.inputLabel, { marginTop: 14 }]}>CONFIRM NEW PASSWORD</Text>
                    <View style={[styles.passwordRow, { borderBottomColor: '#FF9500' }]}>
                      <TextInput
                        style={[styles.input, { flex: 1, borderBottomWidth: 0, color: '#FFFFFF' }]}
                        placeholder="Re-type new password"
                        placeholderTextColor="rgba(255, 238, 220, 0.65)"
                        value={forgotConfirmPass}
                        onChangeText={(v) => {
                          setForgotConfirmPass(v);
                          if (forgotError) setForgotError('');
                        }}
                        secureTextEntry={!showForgotConfirmPass}
                        autoCapitalize="none"
                      />
                      <TouchableOpacity onPress={() => setShowForgotConfirmPass(!showForgotConfirmPass)} style={styles.eyeBtn}>
                        <Image
                          source={showForgotConfirmPass ? require('../assets/images/show.png') : require('../assets/images/hide.png')}
                          style={{ width: 22, height: 22, tintColor: config.color || '#FFB800' }}
                          resizeMode="contain"
                        />
                      </TouchableOpacity>
                    </View>

                    {forgotConfirmPass.length > 0 && (
                      <Text
                        style={{
                          fontSize: 11,
                          marginTop: 6,
                          fontWeight: '600',
                          color: forgotNewPass === forgotConfirmPass ? '#22c55e' : '#ef4444',
                        }}
                      >
                        {forgotNewPass === forgotConfirmPass
                          ? t('auth.passwordsMatch', 'Passwords match')
                          : t('auth.passwordsDoNotMatch', 'Passwords do not match')}
                      </Text>
                    )}

                    {forgotError ? (
                      <Text style={[styles.errorText, { marginTop: 8 }]}>{forgotError}</Text>
                    ) : null}

                    <View style={styles.forgotBtnRow}>
                      <TouchableOpacity
                        style={styles.forgotCancelBtn}
                        onPress={closeForgotModal}
                        disabled={forgotLoading}
                      >
                        <Text style={styles.forgotCancelText}>{t('common.cancel', 'Cancel')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.forgotSubmitBtn, { backgroundColor: config.color || '#FF9500' }]}
                        onPress={handleCompletePasswordReset}
                        disabled={forgotLoading}
                      >
                        {forgotLoading ? (
                          <ActivityIndicator size="small" color="#0A0402" />
                        ) : (
                          <Text style={styles.forgotSubmitText}>Reset Password</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* ── TWO-FACTOR AUTHENTICATION (2FA) MODAL ── */}
        <VerifyOtpModal
          visible={twoFactorState.visible}
          email={twoFactorState.email}
          purpose="login_2fa"
          onVerify={handleVerify2FA}
          onResend={handleResend2FA}
          onClose={() => setTwoFactorState({ visible: false, tempToken: '', email: '', targetRoute: '', currentRole: '' })}
        />

        {/* ── SIGNUP EMAIL VERIFICATION OTP MODAL ── */}
        <VerifyOtpModal
          visible={signupOtpState.visible}
          email={signupOtpState.email}
          purpose="signup_verification"
          onVerify={handleVerifySignupOtp}
          onResend={handleResendSignupOtp}
          onClose={() => setSignupOtpState({ visible: false, email: '', endpoint: '', payload: null, targetRoute: '', currentRole: '' })}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

// ── STYLES ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    backgroundColor: '#060201',
    overflow: 'hidden',
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
  },
  ambientHalo: {
    position: 'absolute',
    borderRadius: 999,
    overflow: 'hidden',
  },

  // ── TOP SECTION ──
  topSection: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 16,
    position: 'relative',
    paddingHorizontal: 24,
  },
  simpleBackBtn: {
    position: 'absolute',
    top: 10,
    left: 20,
    zIndex: 20,
    padding: 8,
  },
  backArrowImg: {
    width: 24,
    height: 17,
  },
  portalSubText: {
    fontSize: 11.5,
    color: 'rgba(255, 230, 205, 0.65)',
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '500',
  },
  loginOnlyHeader: {
    alignItems: 'center',
    paddingVertical: 12,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 149, 0, 0.18)',
  },
  loginOnlyTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  loginOnlySubtitle: {
    fontSize: 11,
    color: 'rgba(255, 230, 205, 0.55)',
    marginTop: 3,
  },
  logoOrbWrapper: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 8,
  },
  logoCoronaGlow: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(255, 130, 20, 0.25)',
    ...(Platform.OS === 'web' ? { filter: 'blur(16px)' } : {}),
  },
  logoBlur: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: 'rgba(255, 225, 160, 0.65)',
  },
  logoGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(25, 12, 4, 0.45)',
  },
  appName: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFF5E8',
    letterSpacing: 2.2,
    textTransform: 'uppercase',
  },
  portalBadge: {
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 152, 0, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 170, 60, 0.28)',
  },
  portalName: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },

  // ── FORM CARD (FROSTED GLASS) ──
  formCardContainer: {
    flex: 1,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderBottomWidth: 0,
    borderColor: 'rgba(255, 210, 140, 0.24)',
    shadowColor: '#FF7A00',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 8,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  cardBlur: {
    flex: 1,
  },
  cardGradient: {
    flex: 1,
    position: 'relative',
    backgroundColor: 'rgba(18, 9, 3, 0.52)',
  },
  cardSheen: {
    position: 'absolute',
    top: 1,
    left: '12%',
    right: '12%',
    height: 1.2,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: 1,
  },
  formWrapper: {
    padding: 26,
    paddingBottom: 48,
  },

  // ── ROLE TABS ──
  sectionHeaderLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255, 210, 150, 0.7)',
    textTransform: 'uppercase',
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  roleGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  roleTabItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 210, 140, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleTabText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: 'rgba(255, 225, 200, 0.65)',
  },

  // ── TABS ──
  tabRow: {
    flexDirection: 'row',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 210, 140, 0.14)',
  },
  tabBtn: {
    flex: 1,
    paddingBottom: 10,
    alignItems: 'center',
    position: 'relative',
  },
  tabActive: {},
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: 'rgba(255, 220, 185, 0.45)',
  },
  tabTextActive: {
    color: '#FFF5E8',
  },
  activeTabIndicator: {
    position: 'absolute',
    bottom: -1,
    height: 2.5,
    left: '20%',
    right: '20%',
    borderRadius: 2,
    shadowColor: '#FF7A00',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
  },

  // ── INPUTS ──
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFF2DF',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 5,
    marginTop: 15,
  },
  input: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 210, 140, 0.35)',
    paddingVertical: 9,
    fontSize: 14,
    color: '#FFFFFF',
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputUnderline: {
    height: 1,
    marginTop: 0,
  },
  eyeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  rememberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  rememberCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 210, 140, 0.35)',
    backgroundColor: 'rgba(20, 10, 4, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxBoxActive: {
    borderWidth: 1.4,
  },
  checkIcon: {
    fontSize: 11,
    fontWeight: '900',
    lineHeight: 12,
  },
  rememberLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFF2DF',
    letterSpacing: 0.3,
  },
  forgotText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },

  // ── SUBMIT BUTTON (LIQUID GLASS) ──
  submitBtnWrapper: {
    marginTop: 26,
    width: '100%',
  },
  submitTouch: {
    width: '100%',
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#FF7A00',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 18,
    elevation: 8,
  },
  submitCoronaGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 120, 20, 0.15)',
    ...(Platform.OS === 'web' ? { filter: 'blur(16px)' } : {}),
  },
  submitBlur: {
    width: '100%',
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 220, 160, 0.55)',
  },
  submitGradient: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    backgroundColor: 'rgba(22, 11, 4, 0.45)',
  },
  submitSheen: {
    position: 'absolute',
    top: 1,
    left: '15%',
    right: '15%',
    height: 1.2,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
  },
  submitBtnText: {
    color: '#FFEED6',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  fastModeHint: {
    textAlign: 'center',
    fontSize: 10.5,
    color: 'rgba(255, 180, 70, 0.72)',
    marginTop: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
  },

  generalErrorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  generalErrorText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 17,
  },
  errorText: {
    fontSize: 10.5,
    color: '#ef4444',
    marginTop: 3,
    fontWeight: '600',
  },

  // ── PASSWORD HELPERS ──
  strengthWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  strengthTrack: {
    flex: 1,
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  strengthFill: {
    height: '100%',
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    width: 50,
  },
  requirementsBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 210, 140, 0.15)',
  },
  requirementsTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    color: 'rgba(255, 210, 150, 0.8)',
    marginBottom: 4,
  },
  requirementItem: {
    fontSize: 10.5,
    fontWeight: '500',
    marginBottom: 2,
    lineHeight: 15,
  },

  // ── DISTRICT DROPDOWN ──
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
  },
  dropdownValue: {
    fontSize: 14,
    color: '#FFF5E8',
    flex: 1,
  },
  dropdownArrow: {
    fontSize: 10,
    color: 'rgba(255, 210, 140, 0.6)',
  },
  dropdownList: {
    backgroundColor: '#160B05',
    borderWidth: 1,
    borderColor: 'rgba(255, 200, 120, 0.3)',
    borderRadius: 12,
    marginTop: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 999,
  },
  dropdownItem: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 210, 140, 0.1)',
  },
  dropdownItemText: {
    fontSize: 13,
    color: '#FFF5E8',
    fontWeight: '500',
  },

  // ── FORGOT PASSWORD MODAL ──
  forgotModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  forgotModalCard: {
    backgroundColor: '#180B04',
    borderRadius: 22,
    padding: 24,
    width: '100%',
    maxWidth: 420,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 149, 0, 0.35)',
    shadowColor: '#FF9500',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  forgotModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  forgotModalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  forgotCloseBtn: {
    padding: 6,
  },
  forgotCloseText: {
    fontSize: 18,
    color: '#FFB74D',
    fontWeight: '800',
  },
  forgotModalSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 235, 215, 0.8)',
    lineHeight: 18,
  },
  forgotBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 22,
  },
  forgotCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  forgotCancelText: {
    color: 'rgba(255, 235, 215, 0.75)',
    fontWeight: '700',
    fontSize: 13,
  },
  forgotSubmitBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotSubmitText: {
    color: '#0A0301',
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.5,
  },
  forgotSuccessOrb: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
    borderWidth: 1.5,
    borderColor: '#4ade80',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  forgotSuccessTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  forgotSuccessSubtitle: {
    fontSize: 12.5,
    color: 'rgba(255, 235, 215, 0.7)',
    textAlign: 'center',
  },
  forgotSuccessEmail: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFB74D',
    marginTop: 4,
    marginBottom: 8,
  },
  forgotSuccessNote: {
    fontSize: 11.5,
    color: 'rgba(255, 220, 180, 0.55)',
    textAlign: 'center',
    lineHeight: 16,
  },
});

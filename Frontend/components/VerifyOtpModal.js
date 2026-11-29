import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useAppTheme } from '../context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * VerifyOtpModal
 * High-security 6-digit OTP verification modal supporting:
 * - 2FA Login
 * - Signup Email Verification
 * - Password Reset
 */
export default function VerifyOtpModal({
  visible = false,
  email = '',
  purpose = 'login_2fa', // 'signup_verification' | 'login_2fa' | 'password_reset'
  onVerify, // (otp: string) => Promise<boolean | void>
  onResend, // () => Promise<void>
  onClose,
}) {
  const { isDark } = useAppTheme();

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(60);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');

  const inputRefs = useRef([]);

  // Reset state when modal opens
  useEffect(() => {
    if (visible) {
      setOtp(['', '', '', '', '', '']);
      setErrorMsg('');
      setResendSuccess('');
      setResendCooldown(60);
      setTimeout(() => {
        if (inputRefs.current[0]) {
          inputRefs.current[0].focus();
        }
      }, 350);
    }
  }, [visible]);

  // Cooldown timer countdown
  useEffect(() => {
    let interval = null;
    if (visible && resendCooldown > 0) {
      interval = setInterval(() => {
        setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [visible, resendCooldown]);

  const handleChangeDigit = (text, index) => {
    setErrorMsg('');
    setResendSuccess('');

    // Handle paste of complete 6-digit code
    const cleaned = text.replace(/[^0-9]/g, '');
    if (cleaned.length > 1) {
      const newOtp = [...otp];
      for (let i = 0; i < 6; i++) {
        newOtp[i] = cleaned[i] || '';
      }
      setOtp(newOtp);
      const nextIndex = Math.min(cleaned.length, 5);
      if (inputRefs.current[nextIndex]) {
        inputRefs.current[nextIndex].focus();
      }
      if (cleaned.length >= 6) {
        handleTriggerVerify(newOtp.join(''));
      }
      return;
    }

    const singleDigit = cleaned.slice(-1);
    const newOtp = [...otp];
    newOtp[index] = singleDigit;
    setOtp(newOtp);

    // Auto-advance to next input
    if (singleDigit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-trigger if last digit entered
    if (singleDigit && index === 5) {
      const fullCode = newOtp.join('');
      if (fullCode.length === 6) {
        handleTriggerVerify(fullCode);
      }
    }
  };

  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleTriggerVerify = async (codeToVerify) => {
    const code = codeToVerify || otp.join('');
    if (code.length < 6) {
      setErrorMsg('Please enter all 6 digits of your security code.');
      return;
    }

    setErrorMsg('');
    setLoading(true);

    try {
      if (onVerify) {
        await onVerify(code);
      }
    } catch (err) {
      const serverMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Verification failed. Please double-check your code.';
      setErrorMsg(serverMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerResend = async () => {
    if (resendCooldown > 0 || resending) return;

    setErrorMsg('');
    setResendSuccess('');
    setResending(true);

    try {
      if (onResend) {
        await onResend();
      }
      setResendSuccess('New verification code sent to your email.');
      setResendCooldown(60);
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } catch (err) {
      const serverMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Unable to resend code. Please try again.';
      setErrorMsg(serverMsg);
    } finally {
      setResending(false);
    }
  };

  if (!visible) return null;

  // Obsidian and Radiant Amber Color Palette
  const cardBg = isDark ? '#140803' : '#FFFFFF';
  const borderColor = '#FF9500';
  const textColor = isDark ? '#FFF7ED' : '#1C0D02';
  const subTextColor = isDark ? '#D4B8A5' : '#573C27';
  const inputBg = isDark ? '#230E05' : '#FFF5EB';
  const inputBorder = isDark ? 'rgba(255, 149, 0, 0.35)' : 'rgba(255, 149, 0, 0.45)';
  const inputBorderActive = '#FF9500';

  let title = 'Two-Factor Verification';
  let badgeText = 'SECURITY PROTOCOL';

  if (purpose === 'signup_verification') {
    title = 'Verify Your Email';
    badgeText = 'NEW ACCOUNT ACTIVATION';
  } else if (purpose === 'password_reset') {
    title = 'Password Reset Code';
    badgeText = 'CREDENTIAL RECOVERY';
  }

  // Mask email preview for privacy
  const maskEmailPreview = (raw) => {
    if (!raw) return '';
    const parts = raw.split('@');
    if (parts.length !== 2) return raw;
    const name = parts[0];
    const dom = parts[1];
    if (name.length <= 2) return `${name[0]}*@${dom}`;
    return `${name[0]}${'*'.repeat(Math.min(name.length - 2, 5))}${name.slice(-1)}@${dom}`;
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: cardBg,
              borderColor: borderColor,
            },
          ]}
        >
          {/* Header Badge */}
          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>⚡ {badgeText}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              disabled={loading}
            >
              <Text style={[styles.closeText, { color: isDark ? '#FFA726' : '#C2410C' }]}>
                ✕
              </Text>
            </TouchableOpacity>
          </View>

          {/* Title & Description */}
          <Text style={[styles.title, { color: isDark ? '#FFA726' : '#9A3412' }]}>
            {title}
          </Text>

          <Text style={[styles.subtitle, { color: subTextColor }]}>
            We have sent a 6-digit verification code to
          </Text>
          <Text style={[styles.emailHighlight, { color: textColor }]}>
            {maskEmailPreview(email)}
          </Text>

          {/* 6-Digit Boxes */}
          <View style={styles.otpContainer}>
            {otp.map((digit, idx) => {
              const isFilled = !!digit;
              return (
                <TextInput
                  key={idx}
                  ref={(ref) => (inputRefs.current[idx] = ref)}
                  style={[
                    styles.otpBox,
                    {
                      backgroundColor: inputBg,
                      borderColor: isFilled ? inputBorderActive : inputBorder,
                      color: textColor,
                    },
                  ]}
                  value={digit}
                  onChangeText={(val) => handleChangeDigit(val, idx)}
                  onKeyPress={(e) => handleKeyPress(e, idx)}
                  keyboardType="number-pad"
                  maxLength={6} // Allow paste up to 6
                  selectTextOnFocus
                  textAlign="center"
                  editable={!loading}
                  autoCapitalize="none"
                />
              );
            })}
          </View>

          {/* Messages */}
          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {resendSuccess ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{resendSuccess}</Text>
            </View>
          ) : null}

          {/* Resend Timer / Action */}
          <View style={styles.resendRow}>
            <Text style={[styles.resendPrompt, { color: subTextColor }]}>
              Didn't receive the code?{' '}
            </Text>
            {resendCooldown > 0 ? (
              <Text style={styles.timerText}>Resend in {resendCooldown}s</Text>
            ) : (
              <TouchableOpacity
                onPress={handleTriggerResend}
                disabled={resending || loading}
                activeOpacity={0.7}
              >
                {resending ? (
                  <ActivityIndicator size="small" color="#FF9500" />
                ) : (
                  <Text style={styles.resendBtnText}>Resend Code</Text>
                )}
              </TouchableOpacity>
            )}
          </View>

          {/* Action Buttons */}
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                {
                  borderColor: isDark ? 'rgba(255, 160, 40, 0.35)' : 'rgba(180, 83, 9, 0.35)',
                  backgroundColor: isDark ? 'rgba(255, 149, 0, 0.08)' : 'rgba(0, 0, 0, 0.04)',
                },
              ]}
              onPress={onClose}
              disabled={loading}
              activeOpacity={0.7}
            >
              <Text style={[styles.cancelBtnText, { color: isDark ? '#FFB74D' : '#9A3412' }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.verifyBtn,
                (loading || otp.join('').length < 6) && styles.verifyBtnDisabled,
              ]}
              onPress={() => handleTriggerVerify()}
              disabled={loading || otp.join('').length < 6}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#0A0402" />
              ) : (
                <Text style={styles.verifyBtnText}>Verify & Proceed</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Security Notice */}
          <Text style={[styles.securityNotice, { color: isDark ? '#7D5C43' : '#8C6C53' }]}>
            Protected by Sindh Bar Council 256-bit automated encryption.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    zIndex: 99999,
  },
  card: {
    width: Math.min(SCREEN_WIDTH - 32, 400),
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 20,
    borderWidth: 1.5,
    shadowColor: '#FF9500',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 18,
    elevation: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  badge: {
    backgroundColor: 'rgba(255, 149, 0, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 149, 0, 0.35)',
  },
  badgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#FF9500',
    letterSpacing: 0.8,
  },
  closeBtn: {
    padding: 4,
  },
  closeText: {
    fontSize: 16,
    fontWeight: '900',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.3,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 18,
  },
  emailHighlight: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
    marginBottom: 18,
  },
  otpContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 16,
  },
  otpBox: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    fontSize: 22,
    fontWeight: '900',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  successBox: {
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderColor: 'rgba(34, 197, 94, 0.4)',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  successText: {
    color: '#22C55E',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  resendPrompt: {
    fontSize: 12,
    fontWeight: '500',
  },
  timerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FF9500',
  },
  resendBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FF9500',
    textDecorationLine: 'underline',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  cancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  verifyBtn: {
    flex: 1.6,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF9500',
    shadowColor: '#FF9500',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  verifyBtnDisabled: {
    opacity: 0.45,
  },
  verifyBtnText: {
    color: '#0A0402',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  securityNotice: {
    fontSize: 10,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 4,
  },
});

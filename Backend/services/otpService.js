const crypto = require('crypto');
const db = require('../config/db');
const { sendOtpEmail } = require('../utils/emailService');

const VALID_PURPOSES = ['signup_verification', 'login_2fa', 'password_reset'];

class OtpService {
  /**
   * Generate 6-digit OTP and send via email
   * @param {{ email: string, purpose: 'signup_verification' | 'login_2fa' | 'password_reset' }}
   */
  async generateAndSendOtp({ email, purpose }) {
    if (!email || !purpose) {
      throw new Error('Email and purpose are required.');
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Generate 6-digit secure numeric code
    const otp = crypto.randomInt(100000, 999999).toString();

    // 2. Invalidate any existing unused OTPs for this email & purpose
    await db.query(
      `UPDATE otp_verifications 
       SET is_used = TRUE 
       WHERE LOWER(email) = $1 AND purpose = $2 AND is_used = FALSE`,
      [cleanEmail, purpose]
    );

    // 3. Store in database with 10-minute expiry
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

    await db.query(
      `INSERT INTO otp_verifications (email, otp, purpose, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [cleanEmail, otp, purpose, expiresAt]
    );

    // 4. Send email via SMTP
    await sendOtpEmail({ email: cleanEmail, otp, purpose });

    return {
      success: true,
      message: `A 6-digit verification code was sent to ${cleanEmail}.`,
      expiresInMinutes: 10,
    };
  }

  /**
   * Verify entered OTP code
   * @param {{ email: string, otp: string, purpose: string }}
   */
  async verifyOtp({ email, otp, purpose }) {
    if (!email || !otp || !purpose) {
      throw new Error('Email, OTP code, and purpose are required.');
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.toString().trim();

    // 1. Retrieve the latest active OTP record
    const { rows } = await db.query(
      `SELECT * FROM otp_verifications 
       WHERE LOWER(email) = $1 AND purpose = $2 AND is_used = FALSE 
       ORDER BY created_at DESC LIMIT 1`,
      [cleanEmail, purpose]
    );

    if (rows.length === 0) {
      const error = new Error('No active verification code found. Please request a new code.');
      error.statusCode = 400;
      throw error;
    }

    const record = rows[0];

    // 2. Check if expired
    if (new Date() > new Date(record.expires_at)) {
      await db.query('UPDATE otp_verifications SET is_used = TRUE WHERE id = $1', [record.id]);
      const error = new Error('Verification code has expired. Please request a new code.');
      error.statusCode = 400;
      throw error;
    }

    // 3. Check brute-force attempts limit (max 5)
    if (record.attempts >= 5) {
      await db.query('UPDATE otp_verifications SET is_used = TRUE WHERE id = $1', [record.id]);
      const error = new Error('Too many failed attempts. This code has been burned for security. Request a new code.');
      error.statusCode = 429;
      throw error;
    }

    // 4. Check if code matches
    if (record.otp !== cleanOtp) {
      const remainingAttempts = 4 - record.attempts;
      await db.query('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1', [record.id]);
      const error = new Error(
        remainingAttempts > 0
          ? `Incorrect verification code. ${remainingAttempts} attempts remaining.`
          : 'Incorrect code. Maximum attempts reached. Request a new code.'
      );
      error.statusCode = 400;
      throw error;
    }

    // 5. Success: burn the OTP
    await db.query('UPDATE otp_verifications SET is_used = TRUE WHERE id = $1', [record.id]);

    return {
      success: true,
      message: 'Code verified successfully.',
    };
  }
}

module.exports = new OtpService();

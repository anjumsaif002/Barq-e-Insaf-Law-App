const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const otpService = require('../services/otpService');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'barqeinsaf-secret', { expiresIn: '30d' });
};

const validateStrongPassword = (pwd) => {
  if (!pwd) return 'Password is required.';
  if (pwd.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[a-z]/.test(pwd)) return 'Password must contain at least one lowercase letter (a-z).';
  if (!/[0-9]/.test(pwd)) return 'Password must contain at least one number (0-9).';
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd)) {
    return 'Password must contain at least one special character (!@#...).';
  }
  return null;
};

function maskEmail(email) {
  if (!email) return '';
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const name = parts[0];
  const domain = parts[1];
  if (name.length <= 2) return `${name[0]}*@${domain}`;
  return `${name[0]}${'*'.repeat(Math.min(name.length - 2, 5))}${name.slice(-1)}@${domain}`;
}

// POST /api/auth/register
const register = async (req, res) => {
  try {
    const { name, email, password, role = 'citizen', phone, district, sbcNumber, specialty } = req.body;

    const cleanEmail = (email || '').trim().toLowerCase();

    // Check if user exists
    const existing = await db.query('SELECT id FROM users WHERE LOWER(email) = $1', [cleanEmail]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create user in PostgreSQL
    const userResult = await db.query(
      `INSERT INTO users (name, email, password, role, phone, district, is_verified, two_factor_enabled)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, TRUE)
       RETURNING id, name, email, role, phone, district`,
      [name, cleanEmail, hashedPassword, role, phone, district]
    );

    const user = userResult.rows[0];

    // If lawyer, create lawyer profile
    if (role === 'lawyer') {
      if (!sbcNumber || !specialty) {
        return res.status(400).json({ message: 'SBC number and specialty required' });
      }
      const lawyerRes = await db.query(
        `INSERT INTO lawyers (user_id, name, email, phone, license_number, sbc_number, specialty, district, specialization, city, is_verified, two_factor_enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $7, $8, TRUE, TRUE)
         RETURNING id`,
        [user.id, name, cleanEmail, phone, sbcNumber, sbcNumber, specialty, district]
      );

      try {
        await db.query(
          `INSERT INTO admin_notifications (title, message, type, entity_type, entity_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            `New Advocate Enrolled: ${name}`,
            `Advocate ${name} enrolled on Sindh Bar Council register (${sbcNumber} · ${specialty}, ${district || 'Sindh'}).`,
            'account_created',
            'lawyer',
            lawyerRes.rows[0]?.id
          ]
        );
      } catch (e) {}
    } else {
      // Create citizen record if not lawyer
      const citizenRes = await db.query(
        `INSERT INTO citizens (full_name, email, phone, city, district, is_verified)
         VALUES ($1, $2, $3, $4, $4, TRUE)
         ON CONFLICT (email) DO UPDATE SET phone = EXCLUDED.phone, is_verified = TRUE
         RETURNING id`,
        [name, cleanEmail, phone, district]
      );

      try {
        await db.query(
          `INSERT INTO admin_notifications (title, message, type, entity_type, entity_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            `New Citizen Registered: ${name}`,
            `${name} registered from ${district || 'Sindh'} · Phone: ${phone || '—'}`,
            'account_created',
            'citizen',
            citizenRes.rows[0]?.id
          ]
        );
      } catch (e) {}
    }

    res.status(201).json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user.id),
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ message: error.message });
  }
};

// POST /api/auth/login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const cleanEmail = (email || '').trim().toLowerCase();

    const result = await db.query('SELECT * FROM users WHERE LOWER(email) = $1', [cleanEmail]);
    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const user = result.rows[0];

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Check if 2FA is required (default true unless explicitly false)
    if (user.two_factor_enabled === true) {
      await otpService.generateAndSendOtp({ email: cleanEmail, purpose: 'login_2fa' });
      const secret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'barqeinsaf-secret';
      const tempToken = jwt.sign(
        {
          id: user.id,
          userId: user.id,
          email: user.email,
          role: user.role,
          isTemp2FA: true,
        },
        secret,
        { expiresIn: '10m' }
      );

      return res.status(200).json({
        success: true,
        requires2FA: true,
        tempToken,
        email: user.email,
        maskedEmail: maskEmail(user.email),
        role: user.role,
        message: 'A 2FA verification code has been sent to your email.',
      });
    }

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user.id),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: error.message });
  }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  res.json(req.user);
};

// POST /api/auth/send-otp
const sendOtp = async (req, res) => {
  try {
    const { email, purpose } = req.body;
    if (!email || !purpose) {
      return res.status(400).json({ success: false, message: 'Email and purpose are required.' });
    }
    const cleanEmail = email.trim().toLowerCase();

    if (purpose === 'signup_verification') {
      // Check if user already exists
      const existing = await db.query(
        `SELECT id FROM users WHERE LOWER(email) = $1
         UNION
         SELECT id FROM citizens WHERE LOWER(email) = $1
         UNION
         SELECT id FROM lawyers WHERE LOWER(email) = $1
         LIMIT 1`,
        [cleanEmail]
      );
      if (existing.rows.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'An account with this email address already exists. Please log in instead.',
        });
      }
    }

    const result = await otpService.generateAndSendOtp({ email: cleanEmail, purpose });
    return res.status(200).json({
      success: true,
      message: result.message,
      maskedEmail: maskEmail(cleanEmail),
    });
  } catch (error) {
    console.error('sendOtp error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Failed to send verification code.',
    });
  }
};

// POST /api/auth/verify-otp
const verifyOtp = async (req, res) => {
  try {
    const { email, otp, purpose } = req.body;
    if (!email || !otp || !purpose) {
      return res.status(400).json({ success: false, message: 'Email, code, and purpose are required.' });
    }
    const cleanEmail = email.trim().toLowerCase();

    const result = await otpService.verifyOtp({ email: cleanEmail, otp, purpose });
    const responsePayload = {
      success: true,
      message: result.message,
    };

    if (purpose === 'password_reset') {
      const secret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'barqeinsaf-secret';
      responsePayload.resetToken = jwt.sign(
        { email: cleanEmail, purpose: 'password_reset', otpVerified: true },
        secret,
        { expiresIn: '15m' }
      );
    }

    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error('verifyOtp error:', error);
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Invalid or expired verification code.',
    });
  }
};

// POST /api/auth/verify-2fa
const verify2FA = async (req, res) => {
  try {
    const { tempToken, otp } = req.body;
    if (!tempToken || !otp) {
      return res.status(400).json({ success: false, message: 'Security token and verification code are required.' });
    }

    let decoded;
    const secret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'barqeinsaf-secret';
    try {
      decoded = jwt.verify(tempToken, secret);
    } catch (jwtErr) {
      return res.status(401).json({ success: false, message: '2FA session has expired. Please log in again.' });
    }

    if (!decoded.isTemp2FA || !decoded.email || !decoded.role) {
      return res.status(401).json({ success: false, message: 'Invalid 2FA session token.' });
    }

    // Verify OTP code
    await otpService.verifyOtp({ email: decoded.email, otp, purpose: 'login_2fa' });

    // Success! Generate full session token and return user entity based on role
    let fullToken;
    let responseData = {
      success: true,
      message: 'Login successful! Welcome to Barq-e-Insaf.',
      role: decoded.role,
    };

    if (decoded.role === 'citizen') {
      const { rows } = await db.query('SELECT * FROM citizens WHERE id = $1', [decoded.id]);
      const citizenRow = rows[0] || (await db.query('SELECT * FROM citizens WHERE LOWER(email) = $1', [decoded.email])).rows[0];
      const Citizen = require('../domain/Citizen');
      const citizenEntity = new Citizen(citizenRow);
      fullToken = jwt.sign(
        {
          id: citizenEntity.id,
          userId: citizenRow?.user_id,
          email: citizenEntity.email,
          role: 'citizen',
          district: citizenEntity.district,
        },
        secret,
        { expiresIn: '30d' }
      );
      responseData.token = fullToken;
      responseData.citizen = citizenEntity.toResponse();
      responseData.user = citizenEntity.toResponse();
    } else if (decoded.role === 'lawyer') {
      const { rows } = await db.query('SELECT * FROM lawyers WHERE id = $1', [decoded.id]);
      const lawyerRow = rows[0] || (await db.query('SELECT * FROM lawyers WHERE LOWER(email) = $1', [decoded.email])).rows[0];
      const Lawyer = require('../domain/Lawyer');
      const lawyerEntity = new Lawyer(lawyerRow);
      fullToken = jwt.sign(
        {
          id: lawyerEntity.id,
          userId: lawyerRow?.user_id,
          email: lawyerEntity.email,
          role: 'lawyer',
          district: lawyerEntity.district,
        },
        secret,
        { expiresIn: '30d' }
      );
      responseData.token = fullToken;
      responseData.lawyer = lawyerEntity.toResponse();
      responseData.user = lawyerEntity.toResponse();
    } else if (decoded.role === 'admin') {
      const { rows } = await db.query('SELECT * FROM admins WHERE id = $1', [decoded.id]);
      const adminRow = rows[0] || (await db.query('SELECT * FROM admins WHERE LOWER(email) = $1', [decoded.email])).rows[0];
      const Admin = require('../domain/Admin');
      const adminEntity = new Admin(adminRow);
      fullToken = jwt.sign(
        {
          id: adminEntity.id,
          userId: adminRow?.user_id,
          email: adminEntity.email,
          role: 'admin',
          isSuperAdmin: adminEntity.isSuperAdmin,
        },
        secret,
        { expiresIn: '30d' }
      );
      responseData.token = fullToken;
      responseData.admin = adminEntity.toResponse();
      responseData.user = adminEntity.toResponse();
    } else if (decoded.role === 'ngo') {
      const { rows } = await db.query('SELECT * FROM ngos WHERE id = $1', [decoded.id]);
      const ngoRow = rows[0] || (await db.query('SELECT * FROM ngos WHERE LOWER(email) = $1', [decoded.email])).rows[0];
      const Ngo = require('../domain/Ngo');
      const ngoEntity = new Ngo(ngoRow);
      fullToken = jwt.sign(
        {
          id: ngoEntity.id,
          userId: ngoRow?.user_id,
          email: ngoEntity.email,
          role: 'ngo',
        },
        secret,
        { expiresIn: '30d' }
      );
      responseData.token = fullToken;
      responseData.ngo = ngoEntity.toResponse();
      responseData.user = ngoEntity.toResponse();
    } else if (decoded.role === 'media') {
      const { rows } = await db.query('SELECT * FROM media WHERE id = $1', [decoded.id]);
      const mediaRow = rows[0] || (await db.query('SELECT * FROM media WHERE LOWER(email) = $1', [decoded.email])).rows[0];
      const Media = require('../domain/Media');
      const mediaEntity = new Media(mediaRow);
      fullToken = jwt.sign(
        {
          id: mediaEntity.id,
          userId: mediaRow?.user_id,
          email: mediaEntity.email,
          role: 'media',
        },
        secret,
        { expiresIn: '30d' }
      );
      responseData.token = fullToken;
      responseData.media = mediaEntity.toResponse();
      responseData.user = mediaEntity.toResponse();
    } else {
      const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [decoded.id]);
      const user = rows[0];
      fullToken = jwt.sign({ id: user.id, email: user.email, role: user.role }, secret, { expiresIn: '30d' });
      responseData.token = fullToken;
      responseData.user = user;
    }

    return res.status(200).json(responseData);
  } catch (error) {
    console.error('verify2FA error:', error);
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || '2FA verification failed.',
    });
  }
};

// POST /api/auth/forgot-password
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email address is required.' });
    }
    const cleanEmail = email.trim().toLowerCase();

    // Check if user exists in any table
    const checkUser = await db.query(
      `SELECT email FROM users WHERE LOWER(email) = $1
       UNION
       SELECT email FROM citizens WHERE LOWER(email) = $1
       UNION
       SELECT email FROM lawyers WHERE LOWER(email) = $1
       UNION
       SELECT email FROM admins WHERE LOWER(email) = $1
       UNION
       SELECT email FROM ngos WHERE LOWER(email) = $1
       UNION
       SELECT email FROM media WHERE LOWER(email) = $1
       LIMIT 1`,
      [cleanEmail]
    );

    if (checkUser.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No registered account found with this email address.',
      });
    }

    await otpService.generateAndSendOtp({ email: cleanEmail, purpose: 'password_reset' });

    return res.status(200).json({
      success: true,
      message: `A password reset code has been sent to ${cleanEmail}.`,
      maskedEmail: maskEmail(cleanEmail),
    });
  } catch (error) {
    console.error('forgotPassword error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Failed to process password reset request.',
    });
  }
};

// POST /api/auth/reset-password
const resetPassword = async (req, res) => {
  try {
    const { email, otp, resetToken, newPassword } = req.body;
    if (!email || !newPassword || (!otp && !resetToken)) {
      return res.status(400).json({
        success: false,
        message: 'Email, verified session or code, and new password are required.',
      });
    }

    const passwordErr = validateStrongPassword(newPassword);
    if (passwordErr) {
      return res.status(400).json({
        success: false,
        message: passwordErr,
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (resetToken) {
      const secret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'barqeinsaf-secret';
      let decoded;
      try {
        decoded = jwt.verify(resetToken, secret);
      } catch (jwtErr) {
        return res.status(401).json({
          success: false,
          message: 'Password reset session expired. Please verify your code again.',
        });
      }
      if (!decoded.otpVerified || decoded.purpose !== 'password_reset' || decoded.email !== cleanEmail) {
        return res.status(401).json({
          success: false,
          message: 'Invalid password reset authorization token.',
        });
      }
    } else {
      // Direct fallback verification if otp provided without pre-verification token
      await otpService.verifyOtp({ email: cleanEmail, otp, purpose: 'password_reset' });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    // Update across all tables where this email appears
    await Promise.all([
      db.query('UPDATE users SET password = $1 WHERE LOWER(email) = $2', [hashedPassword, cleanEmail]),
      db.query('UPDATE citizens SET password = $1 WHERE LOWER(email) = $2', [hashedPassword, cleanEmail]),
      db.query('UPDATE lawyers SET password = $1 WHERE LOWER(email) = $2', [hashedPassword, cleanEmail]),
      db.query('UPDATE admins SET password = $1 WHERE LOWER(email) = $2', [hashedPassword, cleanEmail]),
      db.query('UPDATE ngos SET password = $1 WHERE LOWER(email) = $2', [hashedPassword, cleanEmail]),
      db.query('UPDATE media SET password = $1 WHERE LOWER(email) = $2', [hashedPassword, cleanEmail]),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Password has been reset successfully! You can now log in with your new password.',
    });
  } catch (error) {
    console.error('resetPassword error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Failed to reset password.',
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  sendOtp,
  verifyOtp,
  verify2FA,
  forgotPassword,
  resetPassword,
};

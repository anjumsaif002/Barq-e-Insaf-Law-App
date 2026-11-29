const express = require('express');
const router = express.Router();
const {
  register,
  login,
  getMe,
  sendOtp,
  verifyOtp,
  verify2FA,
  forgotPassword,
  resetPassword,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.post('/register',        register);
router.post('/login',           login);
router.get('/me',               protect, getMe);

// OTP & 2FA Routes
router.post('/send-otp',        sendOtp);
router.post('/verify-otp',      verifyOtp);
router.post('/verify-2fa',      verify2FA);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password',  resetPassword);

module.exports = router;

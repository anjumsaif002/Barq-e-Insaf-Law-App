const nodemailer = require('nodemailer');

// Reusable Transporter with configured Gmail credentials
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '465', 10),
  secure: process.env.SMTP_SECURE === 'true' || process.env.SMTP_PORT === '465',
  auth: {
    user: process.env.SMTP_USER || 'anjumsaif002@gmail.com',
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Generate official Barq-e-Insaf HTML email template
 */
function getEmailHtml({ title, subtitle, otp, expiryMinutes = 10, warningText }) {
  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #0c0603; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0c0603; padding: 40px 20px;">
      <tr>
        <td align="center">
          <table width="100%" max-width="540" style="max-width: 540px; background-color: #170b04; border: 1.5px solid #ff950044; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
            <!-- Header Banner -->
            <tr>
              <td style="padding: 28px 24px 20px; text-align: center; border-bottom: 1px solid #ff950022; background: linear-gradient(180deg, #251206 0%, #170b04 100%);">
                <div style="font-size: 24px; font-weight: 900; color: #ffb74d; letter-spacing: 2px;">⚡ BARQ-E-INSAF</div>
                <div style="font-size: 11px; font-weight: 700; color: #ff9500; text-transform: uppercase; letter-spacing: 1.5px; margin-top: 4px;">Sindh Bar Council Verified Protocol</div>
              </td>
            </tr>

            <!-- Content Area -->
            <tr>
              <td style="padding: 32px 28px 24px; text-align: center;">
                <h1 style="color: #fff5e8; font-size: 20px; font-weight: 800; margin: 0 0 8px 0;">${title}</h1>
                <p style="color: #d1b49e; font-size: 14px; line-height: 22px; margin: 0 0 24px 0;">${subtitle}</p>

                <!-- OTP Code Display Card -->
                <div style="background-color: #080301; border: 2px dashed #ff9500; border-radius: 12px; padding: 18px 24px; margin: 0 auto 24px; max-width: 320px;">
                  <div style="font-size: 11px; font-weight: 800; color: #ff9500; letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 6px;">Your 6-Digit Code</div>
                  <div style="font-size: 36px; font-weight: 900; color: #ffffff; letter-spacing: 8px; font-family: monospace;">${otp}</div>
                </div>

                <p style="color: #ff9500; font-size: 12.5px; font-weight: 700; margin: 0 0 12px 0;">
                  ⏱ Valid for ${expiryMinutes} minutes
                </p>

                <p style="color: #8c7362; font-size: 11.5px; line-height: 18px; margin: 0;">
                  ${warningText || 'If you did not request this security code, please ignore this email or contact support.'}
                </p>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding: 16px 24px 20px; background-color: #0e0502; text-align: center; border-top: 1px solid #ff950015;">
                <p style="color: #6d5445; font-size: 11px; margin: 0;">
                  Barq-e-Insaf Legal Automation Platform · High Court of Sindh, Karachi<br>
                  Automated security transmission · Do not reply to this email
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
}

/**
 * Send Email with OTP
 */
async function sendOtpEmail({ email, otp, purpose }) {
  let title = 'Verification Code';
  let subtitle = 'Use the code below to complete your verification on Barq-e-Insaf.';
  let subject = `[Barq-e-Insaf] Your Security Code: ${otp}`;
  let warningText = 'Do not share this code with anyone, including Barq-e-Insaf representatives.';

  if (purpose === 'signup_verification') {
    title = 'Confirm Your Email Address';
    subtitle = 'Welcome to Barq-e-Insaf. Please verify your email address to activate your official legal aid profile.';
    subject = `[Barq-e-Insaf] Email Verification Code: ${otp}`;
  } else if (purpose === 'login_2fa') {
    title = 'Two-Factor Authentication';
    subtitle = 'A login attempt requires secondary identity verification. Enter this code to access your portal.';
    subject = `[Barq-e-Insaf] 2FA Login Code: ${otp}`;
  } else if (purpose === 'password_reset') {
    title = 'Reset Your Password';
    subtitle = 'A password reset request was initiated for your Barq-e-Insaf account.';
    subject = `[Barq-e-Insaf] Password Reset Code: ${otp}`;
    warningText = 'If you did not request a password reset, immediately log in and secure your credentials.';
  }

  const html = getEmailHtml({
    title,
    subtitle,
    otp,
    expiryMinutes: 10,
    warningText,
  });

  const mailOptions = {
    from: `"${process.env.SMTP_FROM_NAME || 'Barq-e-Insaf'}" <${process.env.SMTP_USER || 'anjumsaif002@gmail.com'}>`,
    to: email,
    subject,
    html,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`[EMAIL DISPATCH] Sent OTP to ${email} (MessageID: ${info.messageId})`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`[EMAIL ERROR] Failed to send email to ${email}:`, error.message);
    // In dev / fallback mode, log code to console so work never blocks
    console.log(`\n==========================================\n[DEVELOPMENT FALLBACK] OTP for ${email}: ${otp}\n==========================================\n`);
    return { success: false, fallback: true, error: error.message };
  }
}

module.exports = {
  sendOtpEmail,
  getEmailHtml,
};

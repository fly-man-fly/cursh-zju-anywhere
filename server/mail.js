const { Resend } = require('resend');

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const MAIL_FROM = process.env.MAIL_FROM || '浙大心桥 <noreply@resend.dev>';

let resend = null;

function getResend() {
  if (!resend && RESEND_API_KEY) {
    resend = new Resend(RESEND_API_KEY);
  }
  return resend;
}

async function sendVerificationCode(toEmail, code) {
  const client = getResend();

  // 没配置 API key 时跳过发送（开发环境仍通过 dev_code 返回）
  if (!client) {
    console.log('[mail] RESEND_API_KEY not set, skipping email send');
    return false;
  }

  try {
    await client.emails.send({
      from: MAIL_FROM,
      to: toEmail,
      subject: '浙大心桥 - 邮箱验证码',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px;">
          <div style="text-align: center; margin-bottom: 24px;">
            <h1 style="font-size: 24px; color: #1e2b43; margin: 0;">浙大心桥</h1>
            <p style="color: #7f8ba2; font-size: 14px; margin-top: 4px;">邮箱验证码</p>
          </div>
          <div style="background: #f4f8ff; border-radius: 12px; padding: 24px; text-align: center;">
            <p style="color: #5a6a88; font-size: 14px; margin: 0 0 12px;">你的验证码是：</p>
            <div style="font-size: 36px; font-weight: 800; color: #5e6cf6; letter-spacing: 8px;">${code}</div>
            <p style="color: #8c96a8; font-size: 12px; margin: 12px 0 0;">10 分钟内有效，请勿泄露给他人</p>
          </div>
          <p style="color: #a0b0c8; font-size: 12px; text-align: center; margin-top: 20px;">如非本人操作，请忽略此邮件</p>
        </div>
      `
    });
    console.log(`[mail] verification code sent to ${toEmail}`);
    return true;
  } catch (err) {
    console.error('[mail] send failed:', err.message);
    return false;
  }
}

module.exports = { sendVerificationCode };

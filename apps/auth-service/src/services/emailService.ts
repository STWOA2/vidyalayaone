import nodemailer from "nodemailer";
import config from "../config/config";

class EmailService {
  private transporter: nodemailer.Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: config.ses.smtpHost, // change region if needed
      port: config.ses.smtpPort,
      secure: false, // true if using port 465
      auth: {
        user: config.ses.smtpUser, // from SES SMTP credentials
        pass: config.ses.smtpPass,
      },
    });
  }

  /**
   * SMTP counts as unconfigured when the host is empty or still a placeholder from .env.example
   * (e.g. "smtp-host"): a real SMTP host is always a dotted hostname.
   */
  private isSmtpConfigured(): boolean {
    const host = config.ses.smtpHost.trim();
    return host.length > 0 && host.includes(".");
  }

  async sendMail(to: string, subject: string, html: string): Promise<void> {
    // Development without SMTP: print the email (and so any OTP) to the console instead of failing.
    if (config.server.nodeEnv === "development" && !this.isSmtpConfigured()) {
      const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      console.log(`📧 [dev] SMTP not configured; email not sent.\n   To: ${to}\n   Subject: ${subject}\n   Body: ${text}`);
      return;
    }

    try {
      const info = await this.transporter.sendMail({
        from: config.ses.smtpFrom, // e.g. "noreply@yourdomain.com"
        to,
        subject,
        html,
      });

      console.log("✅ Email sent successfully:", info.messageId);
    } catch (error) {
      console.error("❌ Email sending failed:", error);
      throw new Error("Failed to send email");
    }
  }

  async sendOTPEmail(email: string, otp: string): Promise<void> {
    const subject = "NOVIQ - Email Verification";
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>NOVIQ Email Verification</h2>
        <p>Your verification code is:</p>
        <div style="background: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0;">
          <h1 style="color: #007bff; font-size: 32px; margin: 0;">${otp}</h1>
        </div>
        <p>This code will expire in ${config.security.otpExpiresIn} minutes.</p>
      </div>
    `;

    await this.sendMail(email, subject, html);
  }
}

export default new EmailService();

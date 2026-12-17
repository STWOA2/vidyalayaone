import config from '../config/config';
import { logger } from '@vidyalayaone/logger';

interface SmsProvider {
  sendOtpSMS(phone: string, otp: string): Promise<void>;
}

class TwilioProvider implements SmsProvider {
  private client: any;
  private fromNumber: string;

  constructor() {
    this.fromNumber = config.sms.twilioFromNumber;
    // Lazy-load twilio to avoid import errors when using mock provider
    const twilio = require('twilio');
    this.client = twilio(config.sms.twilioAccountSid, config.sms.twilioAuthToken);
  }

  async sendOtpSMS(phone: string, otp: string): Promise<void> {
    try {
      await this.client.messages.create({
        body: `Your verification code is ${otp}. It expires in ${config.security.otpExpiresIn} minutes.`,
        from: this.fromNumber,
        to: phone,
      });
      logger.info('OTP SMS sent via Twilio', { phone: phone.slice(-4) });
    } catch (error: any) {
      logger.error('Twilio SMS failed', { error: error.message });
      throw new Error('Failed to send OTP SMS');
    }
  }
}

class MockSmsProvider implements SmsProvider {
  async sendOtpSMS(phone: string, otp: string): Promise<void> {
    logger.info('Mock SMS sent', { phone: phone.slice(-4), otp });
  }
}

function createSmsProvider(): SmsProvider {
  if (config.sms.provider === 'twilio') {
    return new TwilioProvider();
  }
  return new MockSmsProvider();
}

class SmsService {
  private provider: SmsProvider;

  constructor() {
    this.provider = createSmsProvider();
  }

  async sendOtpSMS(phone: string, otp: string): Promise<void> {
    return this.provider.sendOtpSMS(phone, otp);
  }
}

export default new SmsService();

import twilio from 'twilio';
import { SMSNotification, SendSMSRequest } from '../types/notification-types';
import { NotificationRepository } from '../repositories/notification-repository';
import { ServiceError, ErrorCodes } from '../types/errors';
import { Logger } from './logger';

const logger = new Logger('SMSNotificationService');

export class SMSNotificationService {
  private repository: NotificationRepository;
  private twilioClient: twilio.Twilio | null = null;
  private initialized: boolean = false;

  constructor() {
    this.repository = new NotificationRepository();
    this.initializeTwilio();
  }

  private initializeTwilio(): void {
    try {
      const accountSid = process.env.TWILIO_ACCOUNT_SID;
      const authToken = process.env.TWILIO_AUTH_TOKEN;
      const fromNumber = process.env.TWILIO_PHONE_NUMBER;

      if (!accountSid || !authToken || !fromNumber) {
        logger.warn('Twilio credentials not configured - SMS notifications will be disabled');
        return;
      }

      this.twilioClient = twilio(accountSid, authToken);
      this.initialized = true;
      logger.info('Twilio client initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Twilio client', error);
    }
  }

  async sendSMS(request: SendSMSRequest): Promise<{ success: boolean; notificationId: string }> {
    this.validateSendSMSRequest(request);

    if (!this.initialized || !this.twilioClient) {
      throw new ServiceError(
        ErrorCodes.INTERNAL_ERROR,
        'Twilio not initialized - SMS notifications unavailable',
        503
      );
    }

    const preferences = await this.repository.getNotificationPreferences(request.userId);
    if (!preferences.sms_enabled) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'SMS notifications are disabled for this user',
        400
      );
    }

    try {
      const fromNumber = process.env.TWILIO_PHONE_NUMBER || '';
      const message = await this.twilioClient.messages.create({
        body: request.body,
        from: fromNumber,
        to: request.phoneNumber,
      });

      const notification = await this.repository.createSMSNotification({
        user_id: request.userId,
        phone_number: request.phoneNumber,
        body: request.body,
        status: 'sent',
        twilio_message_sid: message.sid,
      });

      logger.info('SMS notification sent', {
        userId: request.userId,
        messageSid: message.sid,
        phoneNumber: this.maskPhoneNumber(request.phoneNumber),
      });

      return {
        success: true,
        notificationId: notification.id,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to send SMS notification', error, {
        userId: request.userId,
        phoneNumber: this.maskPhoneNumber(request.phoneNumber),
      });

      await this.repository.createSMSNotification({
        user_id: request.userId,
        phone_number: request.phoneNumber,
        body: request.body,
        status: 'failed',
        error_message: errorMessage,
      });

      throw new ServiceError(
        ErrorCodes.INTERNAL_ERROR,
        'Failed to send SMS notification',
        500
      );
    }
  }

  async getSMSNotifications(
    userId: string,
    page: number = 1,
    limit: number = 20
  ): Promise<{ notifications: SMSNotification[]; total: number; page: number; limit: number }> {
    if (!userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }

    const offset = (page - 1) * limit;
    return this.repository.getSMSNotifications(userId, limit, offset);
  }

  async getSMSNotificationById(notificationId: string): Promise<SMSNotification> {
    if (!notificationId) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Notification ID is required',
        400
      );
    }

    const notification = await this.repository.getSMSNotificationById(notificationId);
    if (!notification) {
      throw new ServiceError(
        ErrorCodes.NOT_FOUND,
        'SMS notification not found',
        404
      );
    }

    return notification;
  }

  private validateSendSMSRequest(request: SendSMSRequest): void {
    if (!request.userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }
    if (!request.phoneNumber) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Phone number is required', 400);
    }
    if (!this.isValidPhoneNumber(request.phoneNumber)) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Invalid phone number format',
        400
      );
    }
    if (!request.body) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Message body is required', 400);
    }
    if (request.body.length > 160) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'SMS body must be 160 characters or less',
        400
      );
    }
  }

  private isValidPhoneNumber(phoneNumber: string): boolean {
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    return phoneRegex.test(phoneNumber);
  }

  private maskPhoneNumber(phoneNumber: string): string {
    if (phoneNumber.length <= 4) return '****';
    return `${phoneNumber.slice(0, 2)}${'*'.repeat(phoneNumber.length - 4)}${phoneNumber.slice(-2)}`;
  }
}

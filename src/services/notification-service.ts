import { NotificationRepository } from '../repositories/notification-repository';
import { EmailService } from './email-service';
import { PushNotificationService } from './push-notification-service';
import { SMSNotificationService } from './sms-notification-service';
import { BatchNotificationService } from './batch-notification-service';
import {
  SendMessageRequest,
  SendEmailRequest,
  SendPushRequest,
  SendSMSRequest,
  SendBatchNotificationRequest,
  RegisterDeviceRequest,
  UnregisterDeviceRequest,
  UpdatePreferencesRequest,
  UserMessage,
  PaginatedMessages,
  NotificationPreferences,
} from '../types/notification-types';
import { ServiceError, ErrorCodes } from '../types/errors';
import { Logger } from './logger';

const logger = new Logger('NotificationService');

export class NotificationService {
  private repository: NotificationRepository;
  private emailService: EmailService;
  private pushService: PushNotificationService;
  private smsService: SMSNotificationService;
  private batchService: BatchNotificationService;

  constructor() {
    this.repository = new NotificationRepository();
    this.emailService = new EmailService();
    this.pushService = new PushNotificationService();
    this.smsService = new SMSNotificationService();
    this.batchService = new BatchNotificationService();
  }

  async sendMessage(request: SendMessageRequest): Promise<{ notificationId: string; sent: boolean }> {
    this.validateSendMessageRequest(request);

    const message = await this.repository.createUserMessage(
      request.userId,
      request.type,
      request.title,
      request.body,
      request.data
    );

    logger.info('In-game message sent', {
      userId: request.userId,
      type: request.type,
      messageId: message.id,
    });

    return {
      notificationId: message.id,
      sent: true,
    };
  }

  async sendEmail(
    request: SendEmailRequest,
    recipientEmail: string
  ): Promise<{ success: boolean; messageId: string }> {
    this.validateSendEmailRequest(request);

    const preferences = await this.repository.getNotificationPreferences(request.userId);
    if (!preferences.email_enabled) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Email notifications are disabled for this user',
        400
      );
    }

    const emailNotification = await this.repository.createEmailNotification(
      request.userId,
      request.templateId,
      recipientEmail,
      request.variables
    );

    try {
      const html = this.emailService.renderTemplate(request.templateId, request.variables || {});
      const subject = this.getEmailSubject(request.templateId);
      const result = await this.emailService.sendEmail(recipientEmail, subject, html);

      await this.repository.updateEmailNotificationStatus(emailNotification.id, true);

      logger.info('Email sent', {
        userId: request.userId,
        templateId: request.templateId,
        emailId: result.messageId,
      });

      return {
        success: true,
        messageId: result.messageId,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      await this.repository.updateEmailNotificationStatus(
        emailNotification.id,
        false,
        errorMessage
      );
      logger.error('Failed to send email', error, {
        userId: request.userId,
        templateId: request.templateId,
      });
      throw error;
    }
  }

  async sendPush(request: SendPushRequest): Promise<{ success: boolean; notificationId: string }> {
    return this.pushService.sendPush(request);
  }

  async sendSMS(request: SendSMSRequest): Promise<{ success: boolean; notificationId: string }> {
    return this.smsService.sendSMS(request);
  }

  async sendBatchNotifications(
    request: SendBatchNotificationRequest
  ): Promise<{ campaignId: string; sentCount: number; failedCount: number }> {
    const result = await this.batchService.sendBatchNotifications(request);
    logger.info('Batch notifications sent', {
      totalUsers: request.userIds.length,
      sentCount: result.sentCount,
      failedCount: result.failedCount,
    });
    return {
      campaignId: result.campaignId,
      sentCount: result.sentCount,
      failedCount: result.failedCount,
    };
  }

  async registerDevice(request: RegisterDeviceRequest): Promise<{ success: boolean }> {
    this.validateRegisterDeviceRequest(request);

    await this.repository.registerDevice(request.userId, request.deviceToken, request.type);

    logger.info('Device registered', {
      userId: request.userId,
      deviceType: request.type,
    });

    return { success: true };
  }

  async unregisterDevice(request: UnregisterDeviceRequest): Promise<{ success: boolean }> {
    this.validateUnregisterDeviceRequest(request);

    await this.repository.unregisterDevice(request.userId, request.deviceToken);

    logger.info('Device unregistered', { userId: request.userId });

    return { success: true };
  }

  async getUserMessages(
    userId: string,
    page: number = 1,
    limit: number = 20
  ): Promise<PaginatedMessages> {
    if (!userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }

    const offset = (page - 1) * limit;
    return this.repository.getUserMessages(userId, limit, offset);
  }

  async markMessageAsRead(messageId: string): Promise<{ success: boolean }> {
    if (!messageId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Message ID is required', 400);
    }

    await this.repository.markMessageAsRead(messageId);

    logger.debug('Message marked as read', { messageId });

    return { success: true };
  }

  async getNotificationPreferences(userId: string): Promise<{ preferences: NotificationPreferences }> {
    if (!userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }

    const preferences = await this.repository.getNotificationPreferences(userId);

    return { preferences };
  }

  async updateNotificationPreferences(
    userId: string,
    request: UpdatePreferencesRequest
  ): Promise<{ success: boolean }> {
    if (!userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }

    await this.repository.updateNotificationPreferences(
      userId,
      request.email_enabled,
      request.push_enabled,
      request.sms_enabled
    );

    logger.info('Notification preferences updated', { userId });

    return { success: true };
  }

  private validateSendMessageRequest(request: SendMessageRequest): void {
    if (!request.userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }
    if (!request.type) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Message type is required', 400);
    }
    if (!request.title) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Message title is required', 400);
    }
    if (!request.body) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Message body is required', 400);
    }
  }

  private validateSendEmailRequest(request: SendEmailRequest): void {
    if (!request.userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }
    if (!request.templateId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Template ID is required', 400);
    }
  }

  private validateRegisterDeviceRequest(request: RegisterDeviceRequest): void {
    if (!request.userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }
    if (!request.deviceToken) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Device token is required', 400);
    }
    if (!request.type || !['ios', 'android', 'web'].includes(request.type)) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Device type must be ios, android, or web',
        400
      );
    }
  }

  private validateUnregisterDeviceRequest(request: UnregisterDeviceRequest): void {
    if (!request.userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }
    if (!request.deviceToken) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Device token is required', 400);
    }
  }

  private getEmailSubject(templateId: string): string {
    const subjects: Record<string, string> = {
      welcome: 'Welcome to Arcane Fortune!',
      password_reset: 'Password Reset Request',
      promotional: 'Special Offer from Arcane Fortune',
      reward_notification: 'You have Earned a Reward!',
    };

    return subjects[templateId] || 'Notification from Arcane Fortune';
  }
}

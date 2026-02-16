import { SendBatchNotificationRequest } from '../types/notification-types';
import { NotificationService } from './notification-service';
import { PushNotificationService } from './push-notification-service';
import { SMSNotificationService } from './sms-notification-service';
import { NotificationRepository } from '../repositories/notification-repository';
import { ServiceError, ErrorCodes } from '../types/errors';
import { Logger } from './logger';

const logger = new Logger('BatchNotificationService');

export class BatchNotificationService {
  private notificationService: NotificationService;
  private pushService: PushNotificationService;
  private smsService: SMSNotificationService;
  private repository: NotificationRepository;

  constructor() {
    this.notificationService = new NotificationService();
    this.pushService = new PushNotificationService();
    this.smsService = new SMSNotificationService();
    this.repository = new NotificationRepository();
  }

  async sendBatchNotifications(
    request: SendBatchNotificationRequest
  ): Promise<{ campaignId: string; sentCount: number; failedCount: number; results: Array<{ userId: string; success: boolean; error?: string }> }> {
    this.validateBatchRequest(request);

    if (request.userIds.length === 0) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'At least one user ID is required', 400);
    }

    if (request.userIds.length > 10000) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Batch size cannot exceed 10000 users',
        400
      );
    }

    logger.info('Starting batch notification send', {
      type: request.type,
      recipientCount: request.userIds.length,
    });

    const results: Array<{ userId: string; success: boolean; error?: string }> = [];
    let sentCount = 0;
    let failedCount = 0;

    for (const userId of request.userIds) {
      try {
        await this.sendNotificationToUser(userId, request);
        results.push({ userId, success: true });
        sentCount++;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        results.push({ userId, success: false, error: errorMessage });
        failedCount++;
        logger.error('Failed to send notification to user', error, { userId });
      }
    }

    logger.info('Batch notification send completed', {
      totalUsers: request.userIds.length,
      sentCount,
      failedCount,
      successRate: `${((sentCount / request.userIds.length) * 100).toFixed(2)}%`,
    });

    return {
      campaignId: '',
      sentCount,
      failedCount,
      results,
    };
  }

  private async sendNotificationToUser(
    userId: string,
    request: SendBatchNotificationRequest
  ): Promise<void> {
    switch (request.type) {
      case 'message':
        if (!request.messagePayload) {
          throw new Error('Message payload required for message type');
        }
        await this.notificationService.sendMessage({
          userId,
          type: request.messagePayload.type,
          title: request.messagePayload.title,
          body: request.messagePayload.body,
          data: request.messagePayload.data,
        });
        break;

      case 'email':
        if (!request.emailTemplate) {
          throw new Error('Email template required for email type');
        }
        const userEmail = userId;
        await this.notificationService.sendEmail(
          {
            userId,
            templateId: request.emailTemplate.templateId,
            variables: request.emailTemplate.variables,
          },
          userEmail
        );
        break;

      case 'push':
        if (!request.pushPayload) {
          throw new Error('Push payload required for push type');
        }
        await this.pushService.sendPush({
          userId,
          title: request.pushPayload.title,
          body: request.pushPayload.body,
          data: request.pushPayload.data,
        });
        break;

      case 'sms':
        throw new Error('SMS batch requires phone numbers - use sendBatchSMS instead');

      default:
        throw new Error(`Unknown notification type: ${request.type}`);
    }
  }

  async sendBatchSMS(
    userIds: string[],
    phoneNumbers: Map<string, string>,
    body: string
  ): Promise<{ sentCount: number; failedCount: number; results: Array<{ userId: string; success: boolean; error?: string }> }> {
    if (userIds.length === 0) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'At least one user ID is required', 400);
    }

    if (userIds.length > 10000) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Batch size cannot exceed 10000 users',
        400
      );
    }

    logger.info('Starting batch SMS send', { recipientCount: userIds.length });

    const results: Array<{ userId: string; success: boolean; error?: string }> = [];
    let sentCount = 0;
    let failedCount = 0;

    for (const userId of userIds) {
      try {
        const phoneNumber = phoneNumbers.get(userId);
        if (!phoneNumber) {
          throw new Error('Phone number not found for user');
        }

        await this.smsService.sendSMS({
          userId,
          phoneNumber,
          body,
        });
        results.push({ userId, success: true });
        sentCount++;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        results.push({ userId, success: false, error: errorMessage });
        failedCount++;
        logger.error('Failed to send SMS to user', error, { userId });
      }
    }

    logger.info('Batch SMS send completed', {
      totalUsers: userIds.length,
      sentCount,
      failedCount,
    });

    return { sentCount, failedCount, results };
  }

  private validateBatchRequest(request: SendBatchNotificationRequest): void {
    if (!request.type) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Notification type is required', 400);
    }

    if (!['email', 'push', 'sms', 'message'].includes(request.type)) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Invalid notification type',
        400
      );
    }

    if (!request.userIds || !Array.isArray(request.userIds)) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User IDs array is required', 400);
    }

    if (request.type === 'email' && !request.emailTemplate) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Email template is required for email notifications',
        400
      );
    }

    if (request.type === 'push' && !request.pushPayload) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Push payload is required for push notifications',
        400
      );
    }

    if (request.type === 'message' && !request.messagePayload) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Message payload is required for message notifications',
        400
      );
    }
  }
}

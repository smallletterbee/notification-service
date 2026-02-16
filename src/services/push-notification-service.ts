import * as admin from 'firebase-admin';
import { PushNotification, SendPushRequest } from '../types/notification-types';
import { NotificationRepository } from '../repositories/notification-repository';
import { ServiceError, ErrorCodes } from '../types/errors';
import { Logger } from './logger';

const logger = new Logger('PushNotificationService');

export class PushNotificationService {
  private repository: NotificationRepository;
  private initialized: boolean = false;

  constructor() {
    this.repository = new NotificationRepository();
    this.initializeFirebase();
  }

  private initializeFirebase(): void {
    try {
      const credentialsPath = process.env.FIREBASE_CREDENTIALS_PATH;
      if (!credentialsPath) {
        logger.warn('FIREBASE_CREDENTIALS_PATH not set - Push notifications will be disabled');
        return;
      }

      if (!admin.apps.length) {
        admin.initializeApp({
          credential: admin.credential.cert(require(credentialsPath)),
        });
      }
      this.initialized = true;
      logger.info('Firebase Admin SDK initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Firebase Admin SDK', error, {
        credentialsPath: process.env.FIREBASE_CREDENTIALS_PATH,
      });
    }
  }

  async sendPush(request: SendPushRequest): Promise<{ success: boolean; notificationId: string }> {
    this.validateSendPushRequest(request);

    if (!this.initialized) {
      throw new ServiceError(
        ErrorCodes.INTERNAL_ERROR,
        'Firebase not initialized - push notifications unavailable',
        503
      );
    }

    const devices = await this.repository.getDevicesByUserId(request.userId);
    if (devices.length === 0) {
      throw new ServiceError(
        ErrorCodes.NOT_FOUND,
        'No devices registered for this user',
        404
      );
    }

    const preferences = await this.repository.getNotificationPreferences(request.userId);
    if (!preferences.push_enabled) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Push notifications are disabled for this user',
        400
      );
    }

    const results = await Promise.allSettled(
      devices.map(device =>
        this.sendToDevice(request.userId, device.id, device.device_token, request)
      )
    );

    const successCount = results.filter(r => r.status === 'fulfilled').length;
    if (successCount === 0) {
      throw new ServiceError(
        ErrorCodes.INTERNAL_ERROR,
        'Failed to send push notification to any device',
        500
      );
    }

    logger.info('Push notification sent', {
      userId: request.userId,
      successCount,
      totalDevices: devices.length,
    });

    return {
      success: true,
      notificationId: results[0].status === 'fulfilled' ? results[0].value : '',
    };
  }

  private async sendToDevice(
    userId: string,
    deviceId: string,
    deviceToken: string,
    request: SendPushRequest
  ): Promise<string> {
    try {
      const message = {
        notification: {
          title: request.title,
          body: request.body,
        },
        data: request.data ? this.stringifyData(request.data) : undefined,
        token: deviceToken,
      };

      const response = await admin.messaging().send(message as admin.messaging.Message);

      await this.repository.createPushNotification({
        user_id: userId,
        device_id: deviceId,
        title: request.title,
        body: request.body,
        data: request.data,
        status: 'sent',
        fcm_message_id: response,
      });

      logger.debug('Push notification sent to device', {
        deviceId,
        fcmMessageId: response,
      });

      return response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to send push notification', error, {
        deviceId,
        userId,
      });

      await this.repository.createPushNotification({
        user_id: userId,
        device_id: deviceId,
        title: request.title,
        body: request.body,
        data: request.data,
        status: 'failed',
        error_message: errorMessage,
      });

      throw error;
    }
  }

  async getPushNotifications(
    userId: string,
    page: number = 1,
    limit: number = 20
  ): Promise<{ notifications: PushNotification[]; total: number; page: number; limit: number }> {
    if (!userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }

    const offset = (page - 1) * limit;
    return this.repository.getPushNotifications(userId, limit, offset);
  }

  async getPushNotificationById(notificationId: string): Promise<PushNotification> {
    if (!notificationId) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Notification ID is required',
        400
      );
    }

    const notification = await this.repository.getPushNotificationById(notificationId);
    if (!notification) {
      throw new ServiceError(
        ErrorCodes.NOT_FOUND,
        'Push notification not found',
        404
      );
    }

    return notification;
  }

  private validateSendPushRequest(request: SendPushRequest): void {
    if (!request.userId) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'User ID is required', 400);
    }
    if (!request.title) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Title is required', 400);
    }
    if (!request.body) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Body is required', 400);
    }
  }

  private stringifyData(data: Record<string, unknown>): Record<string, string> {
    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(data)) {
      result[key] = typeof value === 'string' ? value : JSON.stringify(value);
    }
    return result;
  }
}

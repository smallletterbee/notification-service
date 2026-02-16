import PgBoss from 'pg-boss';
import { NotificationRepository } from '../repositories/notification-repository';
import { PushNotificationService } from './push-notification-service';
import { SMSNotificationService } from './sms-notification-service';
import { EmailService } from './email-service';
import { Logger } from './logger';

const logger = new Logger('NotificationQueueService');

export class NotificationQueueService {
  private boss: PgBoss | null = null;
  private repository: NotificationRepository;
  private pushService: PushNotificationService;
  private smsService: SMSNotificationService;
  private emailService: EmailService;

  constructor() {
    this.repository = new NotificationRepository();
    this.pushService = new PushNotificationService();
    this.smsService = new SMSNotificationService();
    this.emailService = new EmailService();
  }

  async initialize(databaseUrl: string): Promise<void> {
    try {
      this.boss = new PgBoss({ connectionString: databaseUrl });
      await this.boss.start();
      logger.info('Notification queue service initialized');

      await this.registerWorkers();
    } catch (error) {
      logger.error('Failed to initialize notification queue service', error);
      throw error;
    }
  }

  async enqueueNotification(
    notificationType: 'push' | 'sms' | 'email',
    notificationId: string,
    data: Record<string, unknown>,
    delaySeconds: number = 0
  ): Promise<void> {
    if (!this.boss) {
      throw new Error('Queue service not initialized');
    }

    try {
      const queueName = `notification-${notificationType}`;
      const sendOptions: Record<string, unknown> = { };
      if (delaySeconds > 0) {
        sendOptions.delay = delaySeconds;
      }
      await this.boss.send(queueName, { notificationId, ...data }, sendOptions);

      logger.debug('Notification enqueued', {
        type: notificationType,
        notificationId,
      });
    } catch (error) {
      logger.error('Failed to enqueue notification', error, {
        notificationType,
        notificationId,
      });
      throw error;
    }
  }

  async retryFailedNotification(
    notificationType: 'push' | 'sms' | 'email',
    notificationId: string,
    delaySeconds: number = 300
  ): Promise<void> {
    if (!this.boss) {
      throw new Error('Queue service not initialized');
    }

    try {
      const queueName = `notification-${notificationType}-retry`;
      const sendOptions: Record<string, unknown> = {};
      if (delaySeconds > 0) {
        sendOptions.delay = delaySeconds;
      }
      await this.boss.send(queueName, { notificationId }, sendOptions);

      logger.info('Notification scheduled for retry', {
        type: notificationType,
        notificationId,
        retryDelaySeconds: delaySeconds,
      });
    } catch (error) {
      logger.error('Failed to schedule retry', error, {
        notificationType,
        notificationId,
      });
      throw error;
    }
  }

  async shutdown(): Promise<void> {
    if (this.boss) {
      await this.boss.stop();
      logger.info('Notification queue service shut down');
    }
  }

  private async registerWorkers(): Promise<void> {
    if (!this.boss) return;

    await this.boss.work(
      'notification-push',
      async (job: unknown) => this.processPushNotificationJob(job as PgBoss.Job<Record<string, unknown>>)
    );

    await this.boss.work(
      'notification-sms',
      async (job: unknown) => this.processSMSNotificationJob(job as PgBoss.Job<Record<string, unknown>>)
    );

    await this.boss.work(
      'notification-email',
      async (job: unknown) => this.processEmailNotificationJob(job as PgBoss.Job<Record<string, unknown>>)
    );

    await this.boss.work(
      'notification-push-retry',
      async (job: unknown) => this.retryPushNotificationJob(job as PgBoss.Job<Record<string, unknown>>)
    );

    await this.boss.work(
      'notification-sms-retry',
      async (job: unknown) => this.retrySMSNotificationJob(job as PgBoss.Job<Record<string, unknown>>)
    );

    await this.boss.work(
      'notification-email-retry',
      async (job: unknown) => this.retryEmailNotificationJob(job as PgBoss.Job<Record<string, unknown>>)
    );

    logger.info('Notification queue workers registered');
  }

  private async processPushNotificationJob(
    job: PgBoss.Job<Record<string, unknown>>
  ): Promise<void> {
    try {
      const { notificationId } = job.data;
      const notification = await this.repository.getPushNotificationById(notificationId as string);

      if (!notification) {
        logger.warn('Push notification not found', { notificationId });
        return;
      }

      logger.info('Processing push notification', { notificationId });
    } catch (error) {
      logger.error('Error processing push notification job', error, {
        notificationId: job.data.notificationId,
      });
      throw error;
    }
  }

  private async processSMSNotificationJob(
    job: PgBoss.Job<Record<string, unknown>>
  ): Promise<void> {
    try {
      const { notificationId } = job.data;
      const notification = await this.repository.getSMSNotificationById(notificationId as string);

      if (!notification) {
        logger.warn('SMS notification not found', { notificationId });
        return;
      }

      logger.info('Processing SMS notification', { notificationId });
    } catch (error) {
      logger.error('Error processing SMS notification job', error, {
        notificationId: job.data.notificationId,
      });
      throw error;
    }
  }

  private async processEmailNotificationJob(
    job: PgBoss.Job<Record<string, unknown>>
  ): Promise<void> {
    try {
      logger.info('Processing email notification', { notificationId: job.data.notificationId });
    } catch (error) {
      logger.error('Error processing email notification job', error, {
        notificationId: job.data.notificationId,
      });
      throw error;
    }
  }

  private async retryPushNotificationJob(
    job: PgBoss.Job<Record<string, unknown>>
  ): Promise<void> {
    try {
      const { notificationId } = job.data;
      const notification = await this.repository.getPushNotificationById(notificationId as string);

      if (!notification || notification.retry_count >= notification.max_retries) {
        logger.warn('Push notification retry limit reached or not found', { notificationId });
        return;
      }

      logger.info('Retrying push notification', {
        notificationId,
        retryCount: notification.retry_count,
      });
    } catch (error) {
      logger.error('Error retrying push notification', error, {
        notificationId: job.data.notificationId,
      });
      throw error;
    }
  }

  private async retrySMSNotificationJob(
    job: PgBoss.Job<Record<string, unknown>>
  ): Promise<void> {
    try {
      const { notificationId } = job.data;
      const notification = await this.repository.getSMSNotificationById(notificationId as string);

      if (!notification || notification.retry_count >= notification.max_retries) {
        logger.warn('SMS notification retry limit reached or not found', { notificationId });
        return;
      }

      logger.info('Retrying SMS notification', {
        notificationId,
        retryCount: notification.retry_count,
      });
    } catch (error) {
      logger.error('Error retrying SMS notification', error, {
        notificationId: job.data.notificationId,
      });
      throw error;
    }
  }

  private async retryEmailNotificationJob(
    job: PgBoss.Job<Record<string, unknown>>
  ): Promise<void> {
    try {
      logger.info('Retrying email notification', { notificationId: job.data.notificationId });
    } catch (error) {
      logger.error('Error retrying email notification', error, {
        notificationId: job.data.notificationId,
      });
      throw error;
    }
  }
}

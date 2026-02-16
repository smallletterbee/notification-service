import { query } from '../db/database';
import { v4 as uuidv4 } from 'uuid';
import {
  UserMessage,
  EmailNotification,
  PushNotification,
  SMSNotification,
  DeviceRegistration,
  NotificationPreferences,
  PaginatedMessages,
  DeliveryLog,
  NotificationCampaign,
  CampaignRecipient,
} from '../types/notification-types';
import { ServiceError, ErrorCodes } from '../types/errors';

export class NotificationRepository {
  async createUserMessage(
    userId: string,
    type: string,
    title: string,
    body: string,
    data?: Record<string, unknown>
  ): Promise<UserMessage> {
    const id = uuidv4();
    const result = await query(
      `INSERT INTO user_messages (id, user_id, type, title, body, data)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [id, userId, type, title, body, data ? JSON.stringify(data) : null]
    );
    return this.mapRowToUserMessage(result.rows[0]);
  }

  async getUserMessages(
    userId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<PaginatedMessages> {
    const countResult = await query(
      'SELECT COUNT(*) FROM user_messages WHERE user_id = $1',
      [userId]
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await query(
      `SELECT * FROM user_messages 
       WHERE user_id = $1 
       ORDER BY created_at DESC 
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    const messages = result.rows.map(this.mapRowToUserMessage);
    const page = Math.floor(offset / limit) + 1;

    return { messages, total, page, limit };
  }

  async markMessageAsRead(messageId: string): Promise<UserMessage> {
    const result = await query(
      `UPDATE user_messages 
       SET read = TRUE, read_at = CURRENT_TIMESTAMP 
       WHERE id = $1 
       RETURNING *`,
      [messageId]
    );

    if (result.rows.length === 0) {
      throw new ServiceError(ErrorCodes.NOT_FOUND, 'Message not found', 404);
    }

    return this.mapRowToUserMessage(result.rows[0]);
  }

  async createEmailNotification(
    userId: string,
    templateId: string,
    recipientEmail: string,
    variables?: Record<string, unknown>
  ): Promise<EmailNotification> {
    const id = uuidv4();
    const result = await query(
      `INSERT INTO email_notifications (id, user_id, template_id, recipient_email, variables)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, userId, templateId, recipientEmail, variables ? JSON.stringify(variables) : null]
    );
    return this.mapRowToEmailNotification(result.rows[0]);
  }

  async updateEmailNotificationStatus(
    id: string,
    sent: boolean,
    errorMessage?: string
  ): Promise<void> {
    await query(
      `UPDATE email_notifications 
       SET sent = $1, error_message = $2, sent_at = CASE WHEN $1 THEN CURRENT_TIMESTAMP ELSE NULL END
       WHERE id = $3`,
      [sent, errorMessage || null, id]
    );
  }

  async createPushNotification(params: {
    user_id: string;
    device_id: string;
    title: string;
    body: string;
    data?: Record<string, unknown> | null;
    status: string;
    fcm_message_id?: string | null;
    error_message?: string | null;
  }): Promise<PushNotification> {
    const id = uuidv4();
    const result = await query(
      `INSERT INTO push_notifications (
        id, user_id, device_id, title, body, data, status, fcm_message_id, error_message
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        id,
        params.user_id,
        params.device_id,
        params.title,
        params.body,
        params.data ? JSON.stringify(params.data) : null,
        params.status,
        params.fcm_message_id || null,
        params.error_message || null,
      ]
    );
    return this.mapRowToPushNotification(result.rows[0]);
  }

  async getPushNotifications(
    userId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<{ notifications: PushNotification[]; total: number; page: number; limit: number }> {
    const countResult = await query(
      'SELECT COUNT(*) FROM push_notifications WHERE user_id = $1',
      [userId]
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await query(
      `SELECT * FROM push_notifications 
       WHERE user_id = $1 
       ORDER BY created_at DESC 
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    const notifications = result.rows.map(this.mapRowToPushNotification);
    const page = Math.floor(offset / limit) + 1;

    return { notifications, total, page, limit };
  }

  async getPushNotificationById(notificationId: string): Promise<PushNotification | null> {
    const result = await query(
      'SELECT * FROM push_notifications WHERE id = $1',
      [notificationId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRowToPushNotification(result.rows[0]);
  }

  async createSMSNotification(params: {
    user_id: string;
    phone_number: string;
    body: string;
    status: string;
    twilio_message_sid?: string | null;
    error_message?: string | null;
  }): Promise<SMSNotification> {
    const id = uuidv4();
    const result = await query(
      `INSERT INTO sms_notifications (
        id, user_id, phone_number, body, status, twilio_message_sid, error_message
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        id,
        params.user_id,
        params.phone_number,
        params.body,
        params.status,
        params.twilio_message_sid || null,
        params.error_message || null,
      ]
    );
    return this.mapRowToSMSNotification(result.rows[0]);
  }

  async getSMSNotifications(
    userId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<{ notifications: SMSNotification[]; total: number; page: number; limit: number }> {
    const countResult = await query(
      'SELECT COUNT(*) FROM sms_notifications WHERE user_id = $1',
      [userId]
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await query(
      `SELECT * FROM sms_notifications 
       WHERE user_id = $1 
       ORDER BY created_at DESC 
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    const notifications = result.rows.map(this.mapRowToSMSNotification);
    const page = Math.floor(offset / limit) + 1;

    return { notifications, total, page, limit };
  }

  async getSMSNotificationById(notificationId: string): Promise<SMSNotification | null> {
    const result = await query(
      'SELECT * FROM sms_notifications WHERE id = $1',
      [notificationId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRowToSMSNotification(result.rows[0]);
  }

  async registerDevice(
    userId: string,
    deviceToken: string,
    deviceType: 'ios' | 'android' | 'web'
  ): Promise<DeviceRegistration> {
    const result = await query(
      `INSERT INTO device_registrations (user_id, device_token, device_type)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, device_token) 
       DO UPDATE SET last_active = CURRENT_TIMESTAMP
       RETURNING *`,
      [userId, deviceToken, deviceType]
    );
    return this.mapRowToDeviceRegistration(result.rows[0]);
  }

  async unregisterDevice(userId: string, deviceToken: string): Promise<void> {
    await query(
      'DELETE FROM device_registrations WHERE user_id = $1 AND device_token = $2',
      [userId, deviceToken]
    );
  }

  async getDevicesByUserId(userId: string): Promise<DeviceRegistration[]> {
    const result = await query(
      'SELECT * FROM device_registrations WHERE user_id = $1',
      [userId]
    );
    return result.rows.map(this.mapRowToDeviceRegistration);
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    const result = await query(
      'SELECT * FROM notification_preferences WHERE user_id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      return this.createDefaultPreferences(userId);
    }

    return this.mapRowToNotificationPreferences(result.rows[0]);
  }

  async updateNotificationPreferences(
    userId: string,
    emailEnabled?: boolean,
    pushEnabled?: boolean,
    smsEnabled?: boolean
  ): Promise<NotificationPreferences> {
    const existing = await this.getNotificationPreferences(userId);

    const result = await query(
      `UPDATE notification_preferences 
       SET email_enabled = $1, push_enabled = $2, sms_enabled = $3, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $4
       RETURNING *`,
      [
        emailEnabled !== undefined ? emailEnabled : existing.email_enabled,
        pushEnabled !== undefined ? pushEnabled : existing.push_enabled,
        smsEnabled !== undefined ? smsEnabled : existing.sms_enabled,
        userId,
      ]
    );

    return this.mapRowToNotificationPreferences(result.rows[0]);
  }

  async createDeliveryLog(
    notificationType: 'email' | 'push' | 'sms' | 'message',
    notificationId: string,
    userId: string,
    status: string,
    statusDetails?: string
  ): Promise<DeliveryLog> {
    const id = uuidv4();
    const result = await query(
      `INSERT INTO delivery_logs (id, notification_type, notification_id, user_id, status, status_details)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [id, notificationType, notificationId, userId, status, statusDetails || null]
    );
    return this.mapRowToDeliveryLog(result.rows[0]);
  }

  async getDeliveryLogs(
    notificationId: string
  ): Promise<DeliveryLog[]> {
    const result = await query(
      `SELECT * FROM delivery_logs 
       WHERE notification_id = $1 
       ORDER BY timestamp DESC`,
      [notificationId]
    );
    return result.rows.map(this.mapRowToDeliveryLog);
  }

  async createCampaign(params: {
    name: string;
    description?: string;
    campaign_type: string;
    target_segment?: Record<string, unknown>;
    template_id?: string;
    template_variables?: Record<string, unknown>;
    created_by: string;
  }): Promise<NotificationCampaign> {
    const id = uuidv4();
    const result = await query(
      `INSERT INTO notification_campaigns (
        id, name, description, campaign_type, target_segment, template_id, 
        template_variables, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        id,
        params.name,
        params.description || null,
        params.campaign_type,
        params.target_segment ? JSON.stringify(params.target_segment) : null,
        params.template_id || null,
        params.template_variables ? JSON.stringify(params.template_variables) : null,
        params.created_by,
      ]
    );
    return this.mapRowToCampaign(result.rows[0]);
  }

  async getCampaignById(campaignId: string): Promise<NotificationCampaign | null> {
    const result = await query(
      'SELECT * FROM notification_campaigns WHERE id = $1',
      [campaignId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRowToCampaign(result.rows[0]);
  }

  async getCampaigns(
    limit: number = 20,
    offset: number = 0
  ): Promise<{ campaigns: NotificationCampaign[]; total: number; page: number; limit: number }> {
    const countResult = await query('SELECT COUNT(*) FROM notification_campaigns');
    const total = parseInt(countResult.rows[0].count);

    const result = await query(
      `SELECT * FROM notification_campaigns 
       ORDER BY created_at DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const campaigns = result.rows.map(this.mapRowToCampaign);
    const page = Math.floor(offset / limit) + 1;

    return { campaigns, total, page, limit };
  }

  async updateCampaignStatus(
    campaignId: string,
    status: string,
    sentCount?: number,
    failedCount?: number
  ): Promise<void> {
    await query(
      `UPDATE notification_campaigns 
       SET status = $1, sent_count = COALESCE($2, sent_count), 
           failed_count = COALESCE($3, failed_count), updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [status, sentCount, failedCount, campaignId]
    );
  }

  async addCampaignRecipient(
    campaignId: string,
    userId: string
  ): Promise<CampaignRecipient> {
    const id = uuidv4();
    const result = await query(
      `INSERT INTO campaign_recipients (id, campaign_id, user_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (campaign_id, user_id) DO NOTHING
       RETURNING *`,
      [id, campaignId, userId]
    );

    if (result.rows.length === 0) {
      const existingResult = await query(
        'SELECT * FROM campaign_recipients WHERE campaign_id = $1 AND user_id = $2',
        [campaignId, userId]
      );
      return this.mapRowToCampaignRecipient(existingResult.rows[0]);
    }

    return this.mapRowToCampaignRecipient(result.rows[0]);
  }

  async getCampaignRecipients(campaignId: string): Promise<CampaignRecipient[]> {
    const result = await query(
      'SELECT * FROM campaign_recipients WHERE campaign_id = $1',
      [campaignId]
    );
    return result.rows.map(this.mapRowToCampaignRecipient);
  }

  private async createDefaultPreferences(userId: string): Promise<NotificationPreferences> {
    const id = uuidv4();
    const result = await query(
      `INSERT INTO notification_preferences (id, user_id, email_enabled, push_enabled, sms_enabled)
       VALUES ($1, $2, TRUE, TRUE, FALSE)
       RETURNING *`,
      [id, userId]
    );
    return this.mapRowToNotificationPreferences(result.rows[0]);
  }

  private mapRowToUserMessage(row: unknown): UserMessage {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      user_id: r.user_id as string,
      type: r.type as string,
      title: r.title as string,
      body: r.body as string,
      data: r.data ? (r.data as Record<string, unknown>) : null,
      read: r.read as boolean,
      created_at: new Date(r.created_at as string),
      read_at: r.read_at ? new Date(r.read_at as string) : null,
    };
  }

  private mapRowToEmailNotification(row: unknown): EmailNotification {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      user_id: r.user_id as string,
      template_id: r.template_id as string,
      recipient_email: r.recipient_email as string,
      variables: r.variables ? (r.variables as Record<string, unknown>) : null,
      sent: r.sent as boolean,
      error_message: r.error_message as string | null,
      created_at: new Date(r.created_at as string),
      sent_at: r.sent_at ? new Date(r.sent_at as string) : null,
    };
  }

  private mapRowToPushNotification(row: unknown): PushNotification {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      user_id: r.user_id as string,
      device_id: r.device_id as string,
      title: r.title as string,
      body: r.body as string,
      data: r.data ? (r.data as Record<string, unknown>) : null,
      status: r.status as 'queued' | 'sent' | 'failed' | 'delivered',
      fcm_message_id: r.fcm_message_id as string | null,
      error_message: r.error_message as string | null,
      retry_count: r.retry_count as number,
      max_retries: r.max_retries as number,
      created_at: new Date(r.created_at as string),
      sent_at: r.sent_at ? new Date(r.sent_at as string) : null,
      delivered_at: r.delivered_at ? new Date(r.delivered_at as string) : null,
    };
  }

  private mapRowToSMSNotification(row: unknown): SMSNotification {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      user_id: r.user_id as string,
      phone_number: r.phone_number as string,
      body: r.body as string,
      status: r.status as 'queued' | 'sent' | 'failed' | 'delivered',
      twilio_message_sid: r.twilio_message_sid as string | null,
      error_message: r.error_message as string | null,
      retry_count: r.retry_count as number,
      max_retries: r.max_retries as number,
      created_at: new Date(r.created_at as string),
      sent_at: r.sent_at ? new Date(r.sent_at as string) : null,
      delivered_at: r.delivered_at ? new Date(r.delivered_at as string) : null,
    };
  }

  private mapRowToDeviceRegistration(row: unknown): DeviceRegistration {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      user_id: r.user_id as string,
      device_token: r.device_token as string,
      device_type: r.device_type as 'ios' | 'android' | 'web',
      created_at: new Date(r.created_at as string),
      last_active: new Date(r.last_active as string),
    };
  }

  private mapRowToNotificationPreferences(row: unknown): NotificationPreferences {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      user_id: r.user_id as string,
      email_enabled: r.email_enabled as boolean,
      push_enabled: r.push_enabled as boolean,
      sms_enabled: r.sms_enabled as boolean,
      created_at: new Date(r.created_at as string),
      updated_at: new Date(r.updated_at as string),
    };
  }

  private mapRowToDeliveryLog(row: unknown): DeliveryLog {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      notification_type: r.notification_type as 'email' | 'push' | 'sms' | 'message',
      notification_id: r.notification_id as string,
      user_id: r.user_id as string,
      status: r.status as string,
      status_details: r.status_details as string | null,
      timestamp: new Date(r.timestamp as string),
    };
  }

  private mapRowToCampaign(row: unknown): NotificationCampaign {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      name: r.name as string,
      description: r.description as string | null,
      campaign_type: r.campaign_type as 'email' | 'push' | 'sms' | 'multi',
      target_segment: r.target_segment ? (r.target_segment as Record<string, unknown>) : null,
      template_id: r.template_id as string | null,
      template_variables: r.template_variables ? (r.template_variables as Record<string, unknown>) : null,
      status: r.status as 'draft' | 'scheduled' | 'sent' | 'cancelled',
      scheduled_at: r.scheduled_at ? new Date(r.scheduled_at as string) : null,
      total_recipients: r.total_recipients as number,
      sent_count: r.sent_count as number,
      failed_count: r.failed_count as number,
      created_by: r.created_by as string,
      created_at: new Date(r.created_at as string),
      updated_at: new Date(r.updated_at as string),
      sent_at: r.sent_at ? new Date(r.sent_at as string) : null,
    };
  }

  private mapRowToCampaignRecipient(row: unknown): CampaignRecipient {
    const r = row as Record<string, unknown>;
    return {
      id: r.id as string,
      campaign_id: r.campaign_id as string,
      user_id: r.user_id as string,
      status: r.status as 'pending' | 'sent' | 'failed',
      sent_at: r.sent_at ? new Date(r.sent_at as string) : null,
      error_message: r.error_message as string | null,
    };
  }
}

export interface UserMessage {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read: boolean;
  created_at: Date;
  read_at: Date | null;
}

export interface EmailNotification {
  id: string;
  user_id: string;
  template_id: string;
  recipient_email: string;
  variables: Record<string, unknown> | null;
  sent: boolean;
  error_message: string | null;
  created_at: Date;
  sent_at: Date | null;
}

export interface PushNotification {
  id: string;
  user_id: string;
  device_id: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  status: 'queued' | 'sent' | 'failed' | 'delivered';
  fcm_message_id: string | null;
  error_message: string | null;
  retry_count: number;
  max_retries: number;
  created_at: Date;
  sent_at: Date | null;
  delivered_at: Date | null;
}

export interface SMSNotification {
  id: string;
  user_id: string;
  phone_number: string;
  body: string;
  status: 'queued' | 'sent' | 'failed' | 'delivered';
  twilio_message_sid: string | null;
  error_message: string | null;
  retry_count: number;
  max_retries: number;
  created_at: Date;
  sent_at: Date | null;
  delivered_at: Date | null;
}

export interface DeviceRegistration {
  id: string;
  user_id: string;
  device_token: string;
  device_type: 'ios' | 'android' | 'web';
  created_at: Date;
  last_active: Date;
}

export interface NotificationPreferences {
  id: string;
  user_id: string;
  email_enabled: boolean;
  push_enabled: boolean;
  sms_enabled: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface DeliveryLog {
  id: string;
  notification_type: 'email' | 'push' | 'sms' | 'message';
  notification_id: string;
  user_id: string;
  status: string;
  status_details: string | null;
  timestamp: Date;
}

export interface NotificationCampaign {
  id: string;
  name: string;
  description: string | null;
  campaign_type: 'email' | 'push' | 'sms' | 'multi';
  target_segment: Record<string, unknown> | null;
  template_id: string | null;
  template_variables: Record<string, unknown> | null;
  status: 'draft' | 'scheduled' | 'sent' | 'cancelled';
  scheduled_at: Date | null;
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  sent_at: Date | null;
}

export interface CampaignRecipient {
  id: string;
  campaign_id: string;
  user_id: string;
  status: 'pending' | 'sent' | 'failed';
  sent_at: Date | null;
  error_message: string | null;
}

export interface SendMessageRequest {
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface SendEmailRequest {
  userId: string;
  templateId: string;
  variables?: Record<string, unknown>;
}

export interface SendPushRequest {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface SendSMSRequest {
  userId: string;
  phoneNumber: string;
  body: string;
}

export interface SendBatchNotificationRequest {
  userIds: string[];
  type: 'email' | 'push' | 'sms' | 'message';
  emailTemplate?: {
    templateId: string;
    variables?: Record<string, unknown>;
  };
  pushPayload?: {
    title: string;
    body: string;
    data?: Record<string, unknown>;
  };
  smsPayload?: {
    body: string;
  };
  messagePayload?: {
    type: string;
    title: string;
    body: string;
    data?: Record<string, unknown>;
  };
}

export interface RegisterDeviceRequest {
  userId: string;
  deviceToken: string;
  type: 'ios' | 'android' | 'web';
}

export interface UnregisterDeviceRequest {
  userId: string;
  deviceToken: string;
}

export interface UpdatePreferencesRequest {
  email_enabled?: boolean;
  push_enabled?: boolean;
  sms_enabled?: boolean;
}

export interface CreateCampaignRequest {
  name: string;
  description?: string;
  campaign_type: 'email' | 'push' | 'sms' | 'multi';
  target_segment?: Record<string, unknown>;
  template_id?: string;
  template_variables?: Record<string, unknown>;
  scheduled_at?: Date;
}

export interface PaginatedMessages {
  messages: UserMessage[];
  total: number;
  page: number;
  limit: number;
}

export interface PaginatedNotifications<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}


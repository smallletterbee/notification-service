import { query } from './database';

export async function runMigrations(): Promise<void> {
  console.log('Running database migrations...');

  try {
    // Create user_messages table
    await query(`
      CREATE TABLE IF NOT EXISTS user_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        type VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        body TEXT NOT NULL,
        data JSONB,
        read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        read_at TIMESTAMP
      )
    `);
    console.log('✓ user_messages table created');

    // Create index on user_id for faster queries
    await query(`
      CREATE INDEX IF NOT EXISTS idx_user_messages_user_id 
      ON user_messages(user_id)
    `);
    console.log('✓ user_messages index created');

    // Create email_notifications table
    await query(`
      CREATE TABLE IF NOT EXISTS email_notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        template_id VARCHAR(100) NOT NULL,
        recipient_email VARCHAR(255) NOT NULL,
        variables JSONB,
        sent BOOLEAN DEFAULT FALSE,
        error_message VARCHAR(500),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        sent_at TIMESTAMP
      )
    `);
    console.log('✓ email_notifications table created');

    // Create index on user_id for email notifications
    await query(`
      CREATE INDEX IF NOT EXISTS idx_email_notifications_user_id 
      ON email_notifications(user_id)
    `);
    console.log('✓ email_notifications index created');

    // Create device_registrations table
    await query(`
      CREATE TABLE IF NOT EXISTS device_registrations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        device_token VARCHAR(500) NOT NULL,
        device_type VARCHAR(20) NOT NULL CHECK (device_type IN ('ios', 'android', 'web')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, device_token)
      )
    `);
    console.log('✓ device_registrations table created');

    // Create index on user_id for device registrations
    await query(`
      CREATE INDEX IF NOT EXISTS idx_device_registrations_user_id 
      ON device_registrations(user_id)
    `);
    console.log('✓ device_registrations index created');

    // Create notification_preferences table
    await query(`
      CREATE TABLE IF NOT EXISTS notification_preferences (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL UNIQUE,
        email_enabled BOOLEAN DEFAULT TRUE,
        push_enabled BOOLEAN DEFAULT TRUE,
        sms_enabled BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✓ notification_preferences table created');

    // Create push_notifications table
    await query(`
      CREATE TABLE IF NOT EXISTS push_notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        device_id UUID NOT NULL,
        title VARCHAR(255) NOT NULL,
        body TEXT NOT NULL,
        data JSONB,
        status VARCHAR(50) DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'delivered')),
        fcm_message_id VARCHAR(500),
        error_message VARCHAR(500),
        retry_count INTEGER DEFAULT 0,
        max_retries INTEGER DEFAULT 3,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        sent_at TIMESTAMP,
        delivered_at TIMESTAMP,
        FOREIGN KEY (device_id) REFERENCES device_registrations(id) ON DELETE CASCADE
      )
    `);
    console.log('✓ push_notifications table created');

    // Create index on user_id and status for push notifications
    await query(`
      CREATE INDEX IF NOT EXISTS idx_push_notifications_user_id 
      ON push_notifications(user_id)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_push_notifications_status 
      ON push_notifications(status)
    `);
    console.log('✓ push_notifications indexes created');

    // Create sms_notifications table
    await query(`
      CREATE TABLE IF NOT EXISTS sms_notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        phone_number VARCHAR(20) NOT NULL,
        body TEXT NOT NULL,
        status VARCHAR(50) DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'delivered')),
        twilio_message_sid VARCHAR(500),
        error_message VARCHAR(500),
        retry_count INTEGER DEFAULT 0,
        max_retries INTEGER DEFAULT 3,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        sent_at TIMESTAMP,
        delivered_at TIMESTAMP
      )
    `);
    console.log('✓ sms_notifications table created');

    // Create index on user_id and status for SMS notifications
    await query(`
      CREATE INDEX IF NOT EXISTS idx_sms_notifications_user_id 
      ON sms_notifications(user_id)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_sms_notifications_status 
      ON sms_notifications(status)
    `);
    console.log('✓ sms_notifications indexes created');

    // Create delivery_logs table for tracking
    await query(`
      CREATE TABLE IF NOT EXISTS delivery_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        notification_type VARCHAR(50) NOT NULL CHECK (notification_type IN ('email', 'push', 'sms', 'message')),
        notification_id UUID NOT NULL,
        user_id UUID NOT NULL,
        status VARCHAR(50) NOT NULL,
        status_details VARCHAR(500),
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✓ delivery_logs table created');

    // Create index on notification_id and timestamp for delivery logs
    await query(`
      CREATE INDEX IF NOT EXISTS idx_delivery_logs_notification_id 
      ON delivery_logs(notification_id)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_delivery_logs_user_id 
      ON delivery_logs(user_id)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_delivery_logs_timestamp 
      ON delivery_logs(timestamp)
    `);
    console.log('✓ delivery_logs indexes created');

    // Create notification_campaigns table
    await query(`
      CREATE TABLE IF NOT EXISTS notification_campaigns (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        description TEXT,
        campaign_type VARCHAR(50) NOT NULL CHECK (campaign_type IN ('email', 'push', 'sms', 'multi')),
        target_segment JSONB,
        template_id VARCHAR(100),
        template_variables JSONB,
        status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sent', 'cancelled')),
        scheduled_at TIMESTAMP,
        total_recipients INTEGER DEFAULT 0,
        sent_count INTEGER DEFAULT 0,
        failed_count INTEGER DEFAULT 0,
        created_by UUID NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        sent_at TIMESTAMP
      )
    `);
    console.log('✓ notification_campaigns table created');

    // Create index on campaign status and created_at
    await query(`
      CREATE INDEX IF NOT EXISTS idx_campaigns_status 
      ON notification_campaigns(status)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_campaigns_created_at 
      ON notification_campaigns(created_at)
    `);
    console.log('✓ notification_campaigns indexes created');

    // Create campaign_recipients table for tracking recipients
    await query(`
      CREATE TABLE IF NOT EXISTS campaign_recipients (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        campaign_id UUID NOT NULL,
        user_id UUID NOT NULL,
        status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
        sent_at TIMESTAMP,
        error_message VARCHAR(500),
        FOREIGN KEY (campaign_id) REFERENCES notification_campaigns(id) ON DELETE CASCADE,
        UNIQUE(campaign_id, user_id)
      )
    `);
    console.log('✓ campaign_recipients table created');

    // Create index on campaign_id and user_id
    await query(`
      CREATE INDEX IF NOT EXISTS idx_campaign_recipients_campaign_id 
      ON campaign_recipients(campaign_id)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_campaign_recipients_user_id 
      ON campaign_recipients(user_id)
    `);
    console.log('✓ campaign_recipients indexes created');

    console.log('✓ All migrations completed successfully');
  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  }
}

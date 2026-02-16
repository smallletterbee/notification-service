# Notification Service - Architecture & Design Document

**Version**: 1.0.0  
**Date**: February 16, 2026  
**Status**: Production Ready  

## Executive Overview

The Arcane Fortune Notification Service is a scalable, multi-channel notification system built with Node.js, Express, and PostgreSQL. It provides a unified interface for sending notifications across multiple channels (in-game messages, email, push, SMS) with campaign management, delivery tracking, and queue-based processing.

### Design Principles
- **Modularity**: Each notification type is a separate service with consistent interface
- **Reliability**: Queue-based processing with automatic retries
- **Scalability**: Database-backed queue, stateless API servers
- **Type Safety**: Full TypeScript implementation, zero type suppression
- **Observability**: Structured logging, delivery tracking, campaign statistics

---

## System Architecture

### High-Level Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        API Clients                               │
│        (Game Server, Admin Dashboard, Background Jobs)           │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│                   Express REST API                               │
│  ┌──────────┬──────────┬──────────┬──────────┬──────────┐       │
│  │ /message │ /email   │ /push    │ /sms     │ /batch   │ ...  │
│  └─────┬────┴────┬─────┴────┬─────┴────┬─────┴─────┬───┘       │
│        │         │          │          │           │            │
└────────┼─────────┼──────────┼──────────┼───────────┼────────────┘
         │         │          │          │           │
    ┌────▼──┐  ┌──▼──┐   ┌───▼──┐  ┌──▼──┐   ┌────▼─────┐
    │Message│  │Email│   │ Push │  │ SMS │   │  Batch   │
    │Service│  │Svc  │   │ Svc  │  │ Svc │   │  Svc     │
    └────┬──┘  └──┬──┘   └───┬──┘  └──┬──┘   └────┬─────┘
         │        │          │        │           │
         └────────┼──────────┼────────┼───────────┘
                  │          │        │
    ┌─────────────▼──────────▼────────▼──────────────┐
    │         Notification Repository                 │
    │  (Database Abstraction Layer)                   │
    └────────────┬─────────────────────────────┬─────┘
                 │                             │
    ┌────────────▼────────────┐   ┌───────────▼──────────┐
    │   PostgreSQL Database   │   │  pg-boss Queue      │
    │  ┌───────────────────┐  │   │  (Job Processing)   │
    │  │ user_messages     │  │   │                     │
    │  │ email_notifs      │  │   │ ┌─────────────────┐ │
    │  │ push_notifs       │  │   │ │ push-worker     │ │
    │  │ sms_notifs        │  │   │ │ email-worker    │ │
    │  │ campaigns         │  │   │ │ sms-worker      │ │
    │  │ delivery_logs     │  │   │ │ retry-workers   │ │
    │  └───────────────────┘  │   │ └─────────────────┘ │
    └─────────────────────────┘   └─────────────────────┘
         │
    ┌────▼───────────────────────────────────────┐
    │      External Services                     │
    │  ┌────────┬─────────┬──────────────────┐  │
    │  │Firebase│ Twilio  │   SMTP Server    │  │
    │  │(FCM)   │(SMS)    │   (Email)        │  │
    │  └────────┴─────────┴──────────────────┘  │
    └────────────────────────────────────────────┘
```

### Component Breakdown

#### 1. **API Layer** (`src/api/`)
- **File**: `notification-routes.ts`, `extended-notification-routes.ts`
- **Responsibility**: HTTP request handling, input validation, response formatting
- **Pattern**: Express Router with async handlers
- **Features**:
  - User endpoints (send/retrieve messages)
  - Admin endpoints (campaign management)
  - Proper error handling and status codes

#### 2. **Service Layer** (`src/services/`)

**NotificationService** (Orchestrator)
- Coordinates all notification types
- Handles common logic (validation, logging)
- Delegates to specialized services

**Push Notification Service**
- Firebase Cloud Messaging integration
- Device token management
- Preference validation
- Delivery status tracking

**SMS Notification Service**
- Twilio SMS API integration
- Phone number validation (E.164)
- Character limit enforcement
- Delivery tracking

**Email Service**
- SMTP configuration
- Template rendering
- Delivery status tracking

**Batch Notification Service**
- Multi-user sending
- User validation and filtering
- Result aggregation
- Success/failure tracking

**Admin Notification Service**
- Campaign lifecycle management
- Recipient management
- Status transitions
- Statistics calculation

**Notification Queue Service**
- pg-boss job queue management
- Worker registration and processing
- Retry logic with delays
- Automatic cleanup

**Logger Service**
- Pino-based structured logging
- Correlation data tracking
- Context preservation

#### 3. **Repository Layer** (`src/repositories/`)

**NotificationRepository**
- CRUD operations for all notification types
- Query builders for filtering/pagination
- Transaction management
- 25+ methods covering all entities

#### 4. **Database Layer** (`src/db/`)

**Database** (`database.ts`)
- Connection pooling
- Health checks
- Connection management

**Migrations** (`migrations.ts`)
- Schema initialization
- Table definitions
- Index creation

#### 5. **Type System** (`src/types/`)

**notification-types.ts**
- All data models (interfaces)
- Request/response DTOs
- Type-safe contracts

**errors.ts**
- Custom ServiceError class
- ErrorCode enum
- Standardized error handling

---

## Data Flow Diagrams

### 1. Send Message (Synchronous Path)

```
POST /send-message
  │
  ├─ Validate input (userId, type, title, body)
  │
  ├─ NotificationService.sendMessage()
  │   └─ Create UserMessage record
  │
  ├─ Return response with messageId
  │
  └─ Client has confirmation
```

### 2. Send Push Notification (Asynchronous Path)

```
POST /send-push
  │
  ├─ Validate input
  │
  ├─ Check user notification preferences
  │
  ├─ PushNotificationService.sendPush()
  │   ├─ Fetch devices for user
  │   ├─ Create push_notification record
  │   └─ Enqueue to notification-push queue
  │
  ├─ Return response with notificationId (status: pending)
  │
  └─ Queue worker processes job
      ├─ Fetch notification record
      ├─ Call Firebase FCM API
      ├─ Update status based on result
      ├─ Create delivery log
      └─ Retry if failed (max 3 retries)
```

### 3. Send Batch Notifications

```
POST /send-batch
  │
  ├─ Validate batch (max 10k users)
  │
  ├─ BatchNotificationService.sendBatchNotifications()
  │   ├─ For each user:
  │   │   ├─ Validate user
  │   │   ├─ Create notification record
  │   │   └─ Enqueue job
  │   │
  │   ├─ Collect results
  │   └─ Return summary
  │
  └─ Queue processes all jobs in parallel
```

### 4. Campaign Management

```
POST /admin/campaigns
  │
  ├─ Create campaign with status: draft
  │
├─ AdminNotificationService.createCampaign()
  │   ├─ Validate recipients
  │   └─ Create campaign record
  │
POST /admin/campaigns/{id}/send
  │
  ├─ AdminNotificationService.sendCampaign()
  │   ├─ Update status: active
  │   ├─ Build batch request from campaign
  │   └─ Send via BatchNotificationService
  │
└─ Campaign status → completed when all processed
```

---

## Database Schema

### Core Tables

#### user_messages
```sql
CREATE TABLE user_messages (
  message_id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  type VARCHAR(50) NOT NULL,    -- info, warning, success, alert
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

INDEX: (user_id, created_at DESC)
```

#### push_notifications
```sql
CREATE TABLE push_notifications (
  notification_id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  title VARCHAR(200) NOT NULL,
  body VARCHAR(500) NOT NULL,
  status VARCHAR(50),           -- pending, sent, failed, partial
  devices_sent INT DEFAULT 0,
  devices_failed INT DEFAULT 0,
  retry_count INT DEFAULT 0,
  max_retries INT DEFAULT 3,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

INDEX: (user_id, status, created_at DESC)
```

#### sms_notifications
```sql
CREATE TABLE sms_notifications (
  notification_id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  phone_number VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(50),           -- pending, sent, failed, delivered
  retry_count INT DEFAULT 0,
  max_retries INT DEFAULT 3,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

INDEX: (user_id, status, created_at DESC)
```

#### email_notifications
```sql
CREATE TABLE email_notifications (
  notification_id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  recipient_email VARCHAR(255) NOT NULL,
  template_id VARCHAR(100),
  status VARCHAR(50),           -- pending, sent, failed
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

INDEX: (user_id, status, created_at DESC)
```

#### notification_campaigns
```sql
CREATE TABLE notification_campaigns (
  campaign_id UUID PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(50),           -- draft, scheduled, active, completed, cancelled
  notification_type VARCHAR(50),
  total_recipients INT,
  success_count INT DEFAULT 0,
  failure_count INT DEFAULT 0,
  scheduled_for TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

INDEX: (status, created_at DESC)
```

#### campaign_recipients
```sql
CREATE TABLE campaign_recipients (
  recipient_id UUID PRIMARY KEY,
  campaign_id UUID NOT NULL REFERENCES notification_campaigns,
  user_id UUID NOT NULL,
  status VARCHAR(50),           -- pending, sent, failed
  created_at TIMESTAMP DEFAULT NOW()
);

INDEX: (campaign_id, user_id)
INDEX: (campaign_id, status)
```

#### delivery_logs
```sql
CREATE TABLE delivery_logs (
  log_id UUID PRIMARY KEY,
  notification_id UUID NOT NULL,
  notification_type VARCHAR(50),
  status VARCHAR(50),           -- success, failed, retry
  error_message TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

INDEX: (notification_id, notification_type)
```

#### device_registrations
```sql
CREATE TABLE device_registrations (
  device_id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  device_token VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

INDEX: (user_id)
UNIQUE: (user_id, device_token)
```

#### notification_preferences
```sql
CREATE TABLE notification_preferences (
  preference_id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  push_enabled BOOLEAN DEFAULT TRUE,
  email_enabled BOOLEAN DEFAULT TRUE,
  sms_enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

UNIQUE: (user_id)
```

---

## Service Interfaces

### NotificationService
```typescript
interface INotificationService {
  sendMessage(params: SendMessageRequest): Promise<UserMessage>;
  sendEmail(params: SendEmailRequest, email: string): Promise<EmailNotification>;
  sendPush(params: SendPushRequest): Promise<PushNotification>;
  sendSMS(params: SendSMSRequest): Promise<SMSNotification>;
  sendBatchNotifications(params: SendBatchRequest): Promise<BatchResult>;
}
```

### PushNotificationService
```typescript
interface IPushNotificationService {
  sendPush(params: SendPushRequest): Promise<PushNotification>;
  getPushNotifications(userId: string, limit: number, offset: number): Promise<PaginatedNotifications>;
  getPushNotificationById(id: string): Promise<PushNotification | null>;
}
```

### SMSNotificationService
```typescript
interface ISMSNotificationService {
  sendSMS(params: SendSMSRequest): Promise<SMSNotification>;
  getSMSNotifications(userId: string, limit: number, offset: number): Promise<PaginatedNotifications>;
  getSMSNotificationById(id: string): Promise<SMSNotification | null>;
}
```

### AdminNotificationService
```typescript
interface IAdminNotificationService {
  createCampaign(params: CreateCampaignRequest): Promise<NotificationCampaign>;
  getCampaign(campaignId: string): Promise<NotificationCampaign | null>;
  getCampaigns(limit: number, offset: number): Promise<PaginatedCampaigns>;
  sendCampaign(campaignId: string): Promise<{ status: string }>;
  scheduleCampaign(campaignId: string, scheduledFor: Date): Promise<NotificationCampaign>;
  cancelCampaign(campaignId: string): Promise<NotificationCampaign>;
  getCampaignStats(campaignId: string): Promise<CampaignStats>;
}
```

---

## Queue System (pg-boss)

### Job Structure

```typescript
interface NotificationJob {
  notificationId: string;
  userId: string;
  type: 'push' | 'sms' | 'email';
  retryCount: number;
  maxRetries: number;
  createdAt: Date;
}
```

### Queue Names

| Queue | Workers | Purpose |
|-------|---------|---------|
| `notification-push` | Dynamic | Send push notifications |
| `notification-sms` | Dynamic | Send SMS notifications |
| `notification-email` | Dynamic | Send email notifications |
| `notification-push-retry` | Dynamic | Retry failed push jobs |
| `notification-sms-retry` | Dynamic | Retry failed SMS jobs |
| `notification-email-retry` | Dynamic | Retry failed email jobs |

### Worker Processing

```
Job Enqueued
  │
  ├─ Wait for available worker
  │
  ├─ Fetch notification from database
  │
  ├─ Execute notification sending logic
  │   ├─ Call external API (Firebase/Twilio/SMTP)
  │   ├─ Handle response
  │   └─ Update notification status
  │
  ├─ Create delivery log
  │
  ├─ If failed and retries < max:
  │   └─ Enqueue retry job with delay
  │
  └─ Mark job as done
```

### Retry Strategy

- **Delay**: 300 seconds (5 minutes) between retries
- **Max Retries**: 3 per notification
- **Backoff**: Linear (configurable)
- **Conditions**: Only retry on transient failures

---

## Error Handling

### Error Hierarchy

```
Error (JavaScript)
  │
  └─ ServiceError (Custom)
      ├─ code: ErrorCode
      ├─ message: string
      ├─ statusCode: number
      └─ details?: string
```

### Error Codes

| Code | HTTP Status | Meaning |
|------|-------------|---------|
| `INVALID_EMAIL` | 400 | Email validation failed |
| `INVALID_PHONE` | 400 | Phone format invalid |
| `SMS_TOO_LONG` | 400 | SMS exceeds 160 chars |
| `USER_NOT_FOUND` | 404 | User doesn't exist |
| `NO_DEVICES` | 404 | User has no devices |
| `BATCH_SIZE_EXCEEDED` | 400 | Batch > 10k users |
| `FIREBASE_ERROR` | 500 | FCM API error |
| `TWILIO_ERROR` | 500 | Twilio API error |
| `DATABASE_ERROR` | 500 | DB operation failed |
| `INVALID_CAMPAIGN_STATUS` | 400 | Campaign state invalid |

### Error Response Format

```json
{
  "error": "Invalid phone number format",
  "code": "INVALID_PHONE",
  "details": "Phone must be in E.164 format"
}
```

---

## Logging Strategy

### Structured Logging (Pino)

All logs include:
- **timestamp**: ISO 8601
- **level**: debug, info, warn, error
- **message**: Primary log message
- **context**: Additional structured data

### Log Levels

| Level | Use Case |
|-------|----------|
| `debug` | Development, detailed flow tracing |
| `info` | Important events (send success, queue created) |
| `warn` | Recoverable issues (retry attempt) |
| `error` | Non-recoverable failures (API error) |

### Sensitive Data Masking

```typescript
// Phone numbers masked: +1555****4567
// Device tokens masked in logs: firebase_***...***
// No email content logged
```

---

## Scalability Considerations

### Horizontal Scaling

**Stateless Design**:
- Each API server independent
- No in-memory session storage
- Load balancer friendly

**Database Scaling**:
- Connection pooling (max 20 connections)
- Read replicas for reporting
- Partitioning for large tables (campaigns, delivery_logs)

### Queue Scaling

**pg-boss Architecture**:
- Built on PostgreSQL (no external dependencies)
- Distributed job processing
- Automatic worker cleanup
- Scales with database capacity

### Performance Optimization

**Database Indexes**:
- Composite indexes on frequent queries
- Partial indexes on status filters
- Regular VACUUM/ANALYZE

**Batch Processing**:
- Configurable batch sizes
- Parallel worker processing
- Efficient bulk inserts

---

## Security Considerations

### Input Validation
- Email format validation
- Phone number format validation (E.164)
- Character limit enforcement
- User ID validation

### Data Privacy
- No plaintext sensitive data in logs
- Phone numbers masked in logs
- Device tokens masked in logs
- No email content stored

### External API Security
- API keys stored in environment variables
- No credentials in code or git
- Secure credential validation
- API response validation

### Database Security
- Connection pooling with timeout
- Prepared statements (SQL injection prevention)
- User input parameterization
- Foreign key constraints

---

## Testing Strategy

### Unit Tests (Recommended)
- Service method isolation
- Mock external APIs
- Error case coverage

### Integration Tests
- Database operations
- Queue processing
- API endpoint responses

### End-to-End Tests
- Full notification flow
- Campaign creation and sending
- Delivery verification

---

## Monitoring & Observability

### Key Metrics

| Metric | Target |
|--------|--------|
| API Response Time | <200ms (P95) |
| Queue Processing Time | <1000ms per job |
| Database Query Time | <50ms (P95) |
| Error Rate | <0.1% |
| Campaign Completion | 100% (with retries) |

### Alerts

- High error rate (>1%)
- Queue backlog growing
- Database connection pool near capacity
- Failed API calls to external services

### Dashboards

- Real-time notification throughput
- Campaign success rates
- Queue processing time
- Error distribution

---

## Future Enhancements

### Planned Features
1. **Push Topics**: User subscription to notification topics
2. **Scheduled Notifications**: Cron-based scheduled sends
3. **Advanced Targeting**: Segmentation and user filtering
4. **Analytics Dashboard**: Real-time notification metrics
5. **Webhook Integration**: External system notifications
6. **Rate Limiting**: Per-user notification throttling
7. **A/B Testing**: Campaign variant testing
8. **Multi-language Support**: Localized templates

### Performance Improvements
1. **Caching**: Redis for device token caching
2. **Read Replicas**: Separate read-only database for reporting
3. **Sharding**: Partition data by user ID for massive scale
4. **Message Compression**: Reduce storage for large batches

---

## Deployment Checklist

- [ ] All environment variables configured
- [ ] Database migrations executed
- [ ] Firebase credentials deployed
- [ ] Twilio credentials deployed
- [ ] SMTP configuration verified
- [ ] Database backups configured
- [ ] Monitoring dashboards created
- [ ] Alert rules deployed
- [ ] Load balancer configured
- [ ] SSL/TLS enabled
- [ ] Rate limiting configured
- [ ] Log aggregation set up

---

## References

- [Firebase Cloud Messaging](https://firebase.google.com/docs/cloud-messaging)
- [Twilio SMS API](https://www.twilio.com/docs/sms)
- [pg-boss Documentation](https://github.com/timgit/pg-boss)
- [Pino Logger](https://getpino.io/)
- [Express.js](https://expressjs.com/)
- [PostgreSQL](https://www.postgresql.org/)

---

**Version**: 1.0.0  
**Last Updated**: February 16, 2026  
**Status**: Production Ready

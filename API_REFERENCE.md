# Notification Service - API Reference

**Version**: 1.0.0  
**Base URL**: `http://localhost:3004/api/notifications`  
**Authentication**: *(add authentication as needed)*

## Table of Contents
- [User Endpoints](#user-endpoints)
- [Admin Endpoints](#admin-endpoints)
- [Error Codes](#error-codes)
- [Examples](#examples)

---

## User Endpoints

### Send In-Game Message
Send an in-game notification to a user.

```http
POST /send-message
```

**Request Body:**
```json
{
  "userId": "uuid-string",
  "type": "string (info|warning|success|alert)",
  "title": "string (max 255 chars)",
  "body": "string (max 1000 chars)",
  "data": {
    "key": "value"
  }
}
```

**Response (200 OK):**
```json
{
  "messageId": "uuid-string",
  "userId": "uuid-string",
  "type": "info",
  "title": "Welcome",
  "body": "Welcome to Arcane Fortune!",
  "created_at": "2026-02-16T14:30:00Z"
}
```

**Error Responses:**
- `400 Bad Request` - Missing required fields
- `500 Internal Server Error` - Database error

---

### Send Email
Send an email notification using predefined templates.

```http
POST /send-email
```

**Request Body:**
```json
{
  "userId": "uuid-string",
  "templateId": "string (password_reset|promotional|reward_notification)",
  "recipientEmail": "email@example.com",
  "variables": {
    "username": "PlayerName",
    "resetUrl": "https://example.com/reset",
    "rewardAmount": "500"
  }
}
```

**Available Templates:**
| Template | Variables | Usage |
|----------|-----------|-------|
| `password_reset` | `username`, `resetUrl` | Account recovery |
| `promotional` | `username`, `title`, `message` | Marketing campaigns |
| `reward_notification` | `username`, `rewardAmount` | Reward delivery |

**Response (200 OK):**
```json
{
  "emailId": "uuid-string",
  "userId": "uuid-string",
  "recipientEmail": "player@example.com",
  "templateId": "password_reset",
  "status": "sent",
  "created_at": "2026-02-16T14:30:00Z"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid email or missing required fields
- `500 Internal Server Error` - SMTP error or database error

---

### Send Push Notification
Send a push notification via Firebase Cloud Messaging.

```http
POST /send-push
```

**Request Body:**
```json
{
  "userId": "uuid-string",
  "title": "string (max 200 chars)",
  "body": "string (max 500 chars)",
  "data": {
    "key": "value"
  }
}
```

**Response (200 OK):**
```json
{
  "notificationId": "uuid-string",
  "userId": "uuid-string",
  "title": "Achievement Unlocked",
  "body": "You earned a new badge!",
  "status": "sent",
  "devicesSent": 2,
  "devicesFailed": 0,
  "created_at": "2026-02-16T14:30:00Z"
}
```

**Status Values:**
- `pending` - Queued for sending
- `sent` - Successfully sent to devices
- `failed` - All attempts failed
- `partial` - Sent to some devices, failed on others

**Error Responses:**
- `400 Bad Request` - Missing required fields
- `404 Not Found` - User has no registered devices
- `500 Internal Server Error` - Firebase error

---

### Send SMS Notification
Send an SMS notification via Twilio.

```http
POST /send-sms
```

**Request Body:**
```json
{
  "userId": "uuid-string",
  "phoneNumber": "+1-555-123-4567",
  "message": "string (max 160 chars for single SMS)"
}
```

**Response (200 OK):**
```json
{
  "notificationId": "uuid-string",
  "userId": "uuid-string",
  "phoneNumber": "+1555****4567",
  "message": "Your verification code is 123456",
  "status": "sent",
  "created_at": "2026-02-16T14:30:00Z"
}
```

**Phone Number Format:**
- Required: E.164 format (e.g., `+1-555-123-4567` or `+441632960000`)
- Stored as masked in logs for privacy

**Message Limits:**
- Max 160 characters per SMS
- Longer messages will be rejected with error

**Status Values:**
- `pending` - Queued for sending
- `sent` - Successfully sent
- `failed` - Sending failed
- `delivered` - Delivery confirmed (requires callback setup)

**Error Responses:**
- `400 Bad Request` - Invalid phone format or message too long
- `500 Internal Server Error` - Twilio API error

---

### Send Batch Notifications
Send notifications to multiple users in a single request.

```http
POST /send-batch
```

**Request Body:**
```json
{
  "userIds": ["uuid1", "uuid2", "uuid3"],
  "notificationType": "message|email|push|sms",
  "payload": {
    "type": "info",
    "title": "System Announcement",
    "body": "Maintenance window scheduled"
  },
  "phoneNumbers": {
    "uuid1": "+1-555-111-1111",
    "uuid2": "+1-555-222-2222"
  }
}
```

**Request Parameters:**
| Parameter | Type | Required | Notes |
|-----------|------|----------|-------|
| `userIds` | string[] | Yes | Max 10,000 users per batch |
| `notificationType` | string | Yes | message, email, push, or sms |
| `payload` | object | Yes | Type-specific notification data |
| `phoneNumbers` | object | No | Required for SMS, maps userId → phone |

**Response (200 OK):**
```json
{
  "batchId": "uuid-string",
  "totalUsers": 3,
  "successful": 3,
  "failed": 0,
  "results": [
    {
      "userId": "uuid1",
      "status": "success",
      "notificationId": "notif-uuid1"
    },
    {
      "userId": "uuid2",
      "status": "success",
      "notificationId": "notif-uuid2"
    },
    {
      "userId": "uuid3",
      "status": "success",
      "notificationId": "notif-uuid3"
    }
  ],
  "created_at": "2026-02-16T14:30:00Z"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid batch (>10k users, missing data)
- `500 Internal Server Error` - Processing error

---

### Get User Messages
Retrieve all in-game messages for a user.

```http
GET /messages/{userId}?limit=20&offset=0
```

**Query Parameters:**
| Parameter | Type | Default | Notes |
|-----------|------|---------|-------|
| `limit` | integer | 20 | Max messages per page |
| `offset` | integer | 0 | Pagination offset |

**Response (200 OK):**
```json
{
  "messages": [
    {
      "messageId": "uuid-string",
      "userId": "uuid-string",
      "type": "info",
      "title": "Welcome Back",
      "body": "You have 5 daily rewards waiting",
      "isRead": false,
      "created_at": "2026-02-16T14:30:00Z"
    }
  ],
  "total": 42,
  "limit": 20,
  "offset": 0
}
```

**Error Responses:**
- `404 Not Found` - User not found
- `500 Internal Server Error` - Database error

---

### Get Push Notifications
Retrieve push notifications sent to a user.

```http
GET /push/{userId}?limit=20&offset=0
```

**Query Parameters:**
| Parameter | Type | Default |
|-----------|------|---------|
| `limit` | integer | 20 |
| `offset` | integer | 0 |

**Response (200 OK):**
```json
{
  "notifications": [
    {
      "notificationId": "uuid-string",
      "userId": "uuid-string",
      "title": "Achievement Unlocked",
      "body": "You earned the Dragon Slayer badge!",
      "status": "sent",
      "retryCount": 0,
      "created_at": "2026-02-16T14:30:00Z"
    }
  ],
  "total": 15,
  "limit": 20,
  "offset": 0
}
```

---

### Check Push Notification Status
Get detailed status of a specific push notification.

```http
GET /push/{notificationId}/status
```

**Response (200 OK):**
```json
{
  "notificationId": "uuid-string",
  "userId": "uuid-string",
  "status": "sent",
  "devicesSent": 2,
  "devicesFailed": 0,
  "retryCount": 0,
  "maxRetries": 3,
  "created_at": "2026-02-16T14:30:00Z",
  "lastRetryAt": null
}
```

---

### Get SMS Notifications
Retrieve SMS notifications sent to a user.

```http
GET /sms/{userId}?limit=20&offset=0
```

**Query Parameters:**
| Parameter | Type | Default |
|-----------|------|---------|
| `limit` | integer | 20 |
| `offset` | integer | 0 |

**Response (200 OK):**
```json
{
  "notifications": [
    {
      "notificationId": "uuid-string",
      "userId": "uuid-string",
      "phoneNumber": "+1555****4567",
      "message": "Your verification code is 123456",
      "status": "sent",
      "created_at": "2026-02-16T14:30:00Z"
    }
  ],
  "total": 8,
  "limit": 20,
  "offset": 0
}
```

---

### Check SMS Notification Status
Get detailed status of a specific SMS notification.

```http
GET /sms/{notificationId}/status
```

**Response (200 OK):**
```json
{
  "notificationId": "uuid-string",
  "userId": "uuid-string",
  "phoneNumber": "+1555****4567",
  "message": "Your verification code is 123456",
  "status": "delivered",
  "created_at": "2026-02-16T14:30:00Z",
  "deliveredAt": "2026-02-16T14:31:00Z"
}
```

---

## Admin Endpoints

### Create Campaign
Create a new notification campaign.

```http
POST /admin/campaigns
```

**Request Body:**
```json
{
  "name": "Spring Season Launch",
  "description": "Announce new content",
  "targetUserIds": ["uuid1", "uuid2", "uuid3"],
  "notificationType": "push|email|sms|message",
  "payload": {
    "title": "New Content Available",
    "body": "Spring Season has begun!"
  },
  "phoneNumbers": {
    "uuid1": "+1-555-111-1111"
  },
  "maxRetries": 3
}
```

**Response (201 Created):**
```json
{
  "campaignId": "uuid-string",
  "name": "Spring Season Launch",
  "status": "draft",
  "totalRecipients": 3,
  "created_at": "2026-02-16T14:30:00Z"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid payload or missing fields
- `500 Internal Server Error` - Database error

---

### List Campaigns
Retrieve all campaigns with pagination.

```http
GET /admin/campaigns?status=draft&limit=20&offset=0
```

**Query Parameters:**
| Parameter | Type | Options |
|-----------|------|---------|
| `status` | string | draft, scheduled, active, completed, cancelled |
| `limit` | integer | 1-100 (default 20) |
| `offset` | integer | Default 0 |

**Response (200 OK):**
```json
{
  "campaigns": [
    {
      "campaignId": "uuid1",
      "name": "Spring Season Launch",
      "status": "draft",
      "totalRecipients": 1000,
      "successCount": 0,
      "created_at": "2026-02-16T14:30:00Z"
    }
  ],
  "total": 5,
  "limit": 20,
  "offset": 0
}
```

---

### Get Campaign Details
Retrieve detailed information about a campaign.

```http
GET /admin/campaigns/{campaignId}
```

**Response (200 OK):**
```json
{
  "campaignId": "uuid-string",
  "name": "Spring Season Launch",
  "description": "Announce new content",
  "status": "draft",
  "notificationType": "push",
  "totalRecipients": 1000,
  "successCount": 0,
  "failureCount": 0,
  "maxRetries": 3,
  "payload": {
    "title": "New Content Available",
    "body": "Spring Season has begun!"
  },
  "created_at": "2026-02-16T14:30:00Z",
  "scheduledFor": null
}
```

---

### Send Campaign
Send a campaign immediately to all recipients.

```http
POST /admin/campaigns/{campaignId}/send
```

**Response (200 OK):**
```json
{
  "campaignId": "uuid-string",
  "status": "active",
  "totalRecipients": 1000,
  "sentCount": 0,
  "message": "Campaign sent to queue for processing"
}
```

**Error Responses:**
- `404 Not Found` - Campaign not found
- `400 Bad Request` - Campaign already sent or cancelled
- `500 Internal Server Error` - Processing error

---

### Schedule Campaign
Schedule a campaign to send at a future time.

```http
POST /admin/campaigns/{campaignId}/schedule
```

**Request Body:**
```json
{
  "scheduledFor": "2026-02-20T10:00:00Z"
}
```

**Request Parameters:**
| Parameter | Type | Required | Notes |
|-----------|------|----------|-------|
| `scheduledFor` | ISO 8601 timestamp | Yes | Must be in the future |

**Response (200 OK):**
```json
{
  "campaignId": "uuid-string",
  "status": "scheduled",
  "scheduledFor": "2026-02-20T10:00:00Z",
  "message": "Campaign scheduled successfully"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid date or date in past
- `404 Not Found` - Campaign not found

---

### Cancel Campaign
Cancel a campaign before it's sent.

```http
POST /admin/campaigns/{campaignId}/cancel
```

**Response (200 OK):**
```json
{
  "campaignId": "uuid-string",
  "status": "cancelled",
  "message": "Campaign cancelled successfully"
}
```

**Error Responses:**
- `400 Bad Request` - Campaign already sent or completed
- `404 Not Found` - Campaign not found

---

### Get Campaign Statistics
Retrieve delivery statistics for a campaign.

```http
GET /admin/campaigns/{campaignId}/stats
```

**Response (200 OK):**
```json
{
  "campaignId": "uuid-string",
  "name": "Spring Season Launch",
  "totalRecipients": 1000,
  "successCount": 950,
  "failureCount": 50,
  "successRate": "95.0%",
  "status": "completed",
  "created_at": "2026-02-16T14:30:00Z",
  "completedAt": "2026-02-16T14:35:00Z",
  "duration": "5 minutes"
}
```

---

## Error Codes

### HTTP Status Codes

| Code | Meaning | Example |
|------|---------|---------|
| `200` | OK | Request successful |
| `201` | Created | Resource created successfully |
| `400` | Bad Request | Invalid input, validation failed |
| `404` | Not Found | User, campaign, or notification not found |
| `500` | Server Error | Internal error, database issue |

### Service Error Codes

| Code | Message | Resolution |
|------|---------|-----------|
| `INVALID_EMAIL` | Email address is invalid | Provide valid email format |
| `INVALID_PHONE` | Phone number format incorrect | Use E.164 format (+1-555-1234567) |
| `SMS_TOO_LONG` | Message exceeds 160 characters | Reduce message length |
| `USER_NOT_FOUND` | User ID doesn't exist | Verify user ID |
| `NO_DEVICES` | User has no registered devices | Register device before sending push |
| `BATCH_SIZE_EXCEEDED` | Batch exceeds 10,000 users | Split into smaller batches |
| `FIREBASE_ERROR` | Firebase API error | Check credentials and service status |
| `TWILIO_ERROR` | Twilio API error | Check credentials and account balance |
| `DATABASE_ERROR` | Database operation failed | Retry or contact support |
| `INVALID_CAMPAIGN_STATUS` | Campaign cannot be sent in current state | Check campaign status |

### Error Response Format

```json
{
  "error": "string",
  "code": "string",
  "details": "string (optional)"
}
```

**Example:**
```json
{
  "error": "Invalid phone number format",
  "code": "INVALID_PHONE",
  "details": "Phone must be in E.164 format (e.g., +1-555-123-4567)"
}
```

---

## Examples

### Example 1: Send Welcome Message

**Request:**
```bash
curl -X POST http://localhost:3004/api/notifications/send-message \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "type": "info",
    "title": "Welcome to Arcane Fortune",
    "body": "Your journey begins now!",
    "data": { "tier": "beginner" }
  }'
```

**Response:**
```json
{
  "messageId": "650e8400-e29b-41d4-a716-446655440001",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "type": "info",
  "title": "Welcome to Arcane Fortune",
  "body": "Your journey begins now!",
  "created_at": "2026-02-16T14:30:00.000Z"
}
```

### Example 2: Send Promotional Email

**Request:**
```bash
curl -X POST http://localhost:3004/api/notifications/send-email \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "templateId": "promotional",
    "recipientEmail": "player@example.com",
    "variables": {
      "username": "DragonSlayer99",
      "title": "Valentine''s Day Special",
      "message": "Get 50% off all cosmetics!"
    }
  }'
```

### Example 3: Send Batch Notifications

**Request:**
```bash
curl -X POST http://localhost:3004/api/notifications/send-batch \
  -H "Content-Type: application/json" \
  -d '{
    "userIds": [
      "550e8400-e29b-41d4-a716-446655440000",
      "550e8400-e29b-41d4-a716-446655440001",
      "550e8400-e29b-41d4-a716-446655440002"
    ],
    "notificationType": "push",
    "payload": {
      "title": "Server Maintenance",
      "body": "Servers will be down for 2 hours starting 10 PM EST"
    }
  }'
```

### Example 4: Create and Send Campaign

**Step 1: Create Campaign**
```bash
curl -X POST http://localhost:3004/api/notifications/admin/campaigns \
  -H "Content-Type: application/json" \
  -d '{
    "name": "New Expansion Announcement",
    "description": "Announce the new Desert Realm expansion",
    "targetUserIds": ["user1", "user2", "user3"],
    "notificationType": "push",
    "payload": {
      "title": "New Expansion: Desert Realm",
      "body": "Explore ancient temples and hidden treasures"
    }
  }'
```

**Step 2: Send Campaign**
```bash
curl -X POST http://localhost:3004/api/notifications/admin/campaigns/{campaignId}/send
```

### Example 5: Schedule Campaign

**Request:**
```bash
curl -X POST http://localhost:3004/api/notifications/admin/campaigns/{campaignId}/schedule \
  -H "Content-Type: application/json" \
  -d '{
    "scheduledFor": "2026-02-20T10:00:00Z"
  }'
```

---

## Environment Setup

### Required Environment Variables

```env
# Database
DB_HOST=localhost
DB_PORT=5436
DB_NAME=arcane_notifications
DB_USER=postgres
DB_PASSWORD=postgres

# Firebase (Push Notifications)
FIREBASE_CREDENTIALS_PATH=/path/to/firebase-credentials.json

# Twilio (SMS)
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+1234567890

# Email (SMTP)
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=optional
SMTP_PASSWORD=optional
EMAIL_FROM=noreply@arcanefortune.com

# Service
PORT=3004
LOG_LEVEL=info
```

### Firebase Setup

1. Download credentials from Google Cloud Console
2. Set `FIREBASE_CREDENTIALS_PATH` to the JSON file location
3. Ensure credentials include admin SDK permissions

### Twilio Setup

1. Get credentials from Twilio Console
2. Set `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN`
3. Set `TWILIO_PHONE_NUMBER` to your Twilio number

---

## Rate Limiting & Quotas

| Operation | Limit | Notes |
|-----------|-------|-------|
| Batch Send | 10,000 users/request | Split larger batches |
| SMS Length | 160 characters | Longer messages rejected |
| Message Queue | Unlimited (disk-bound) | Processed by pg-boss |
| Campaigns | Unlimited | Limited only by database |

---

## Support & Troubleshooting

### Common Issues

**Q: Push notifications not delivering**
- Ensure user has registered device tokens
- Check Firebase credentials are valid
- Verify user notification preferences allow push

**Q: SMS fails with invalid format**
- Phone numbers must be E.164 format: `+[country_code][number]`
- Example: `+1-555-123-4567`

**Q: Campaign takes long to complete**
- Large batches (>10k) may take several minutes
- Check `pg-boss` queue status in database
- Monitor `notification_queue_workers`

---

**Last Updated**: February 16, 2026  
**API Version**: 1.0.0

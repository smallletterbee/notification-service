# Notification Service - Setup & Configuration Guide

**Version**: 1.0.0  
**Last Updated**: February 16, 2026  

## Table of Contents
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Database Setup](#database-setup)
- [Service Configuration](#service-configuration)
- [Firebase Setup](#firebase-setup)
- [Twilio Setup](#twilio-setup)
- [Email Configuration](#email-configuration)
- [Running the Service](#running-the-service)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

### System Requirements
- Node.js 16.x or higher
- PostgreSQL 10.x or higher
- npm or yarn package manager

### External Services (Optional but Recommended)
- **Firebase Cloud Messaging** (for push notifications)
- **Twilio** (for SMS notifications)
- **SMTP Server** (for email, can use local MailHog for development)

### Development Tools
- curl or Postman (for testing API)
- Docker (optional, for PostgreSQL/MailHog if not installed locally)

---

## Installation

### 1. Clone/Navigate to Project
```bash
cd /home/ubuntu/dev/notification-service
```

### 2. Install Dependencies
```bash
npm install
```

This installs:
- `express` - REST API framework
- `pg` - PostgreSQL driver
- `firebase-admin` - Firebase Cloud Messaging
- `twilio` - SMS service
- `pg-boss` - Job queue system
- `pino` - Logging
- And others (see package.json)

### 3. Verify Installation
```bash
npm run build
```

Should complete with no TypeScript errors.

---

## Database Setup

### PostgreSQL Installation (if needed)

**On macOS (with Homebrew):**
```bash
brew install postgresql
brew services start postgresql
```

**On Ubuntu/Debian:**
```bash
sudo apt-get install postgresql postgresql-contrib
sudo systemctl start postgresql
```

**Using Docker:**
```bash
docker run --name postgres-notifications \
  -e POSTGRES_DB=arcane_notifications \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5436:5432 \
  -d postgres:15-alpine
```

### 2. Create Database

**Connection String Format:**
```
postgresql://postgres:postgres@localhost:5436/arcane_notifications
```

**Create Database and User:**
```bash
psql -U postgres -h localhost -p 5436 -c "CREATE DATABASE arcane_notifications;"
psql -U postgres -h localhost -p 5436 -c "CREATE USER app_user WITH PASSWORD 'app_password';"
psql -U postgres -h localhost -p 5436 -c "GRANT ALL PRIVILEGES ON DATABASE arcane_notifications TO app_user;"
```

### 3. Verify Connection
```bash
psql -h localhost -p 5436 -U postgres -d arcane_notifications -c "SELECT 1"
```

Expected output: `?column?\n----------\n1`

### Database Schema

Migrations run automatically on service start, creating these tables:

| Table | Purpose | Records |
|-------|---------|---------|
| `user_messages` | In-game notifications | Millions |
| `email_notifications` | Email delivery tracking | Millions |
| `push_notifications` | FCM delivery tracking | Millions |
| `sms_notifications` | SMS delivery tracking | Hundreds of thousands |
| `delivery_logs` | Unified delivery status | Millions |
| `notification_campaigns` | Campaign metadata | Thousands |
| `campaign_recipients` | Campaign recipient mapping | Millions |
| `device_registrations` | User device tokens | Millions |
| `notification_preferences` | User notification settings | Millions |

---

## Service Configuration

### 1. Create .env File

Copy from environment template:
```bash
cd /home/ubuntu/dev/notification-service
cp .env.example .env
```

Or create manually:
```bash
cat > .env << 'EOF'
# Database
DB_HOST=localhost
DB_PORT=5436
DB_NAME=arcane_notifications
DB_USER=postgres
DB_PASSWORD=postgres

# Firebase (Optional - required for push notifications)
FIREBASE_CREDENTIALS_PATH=/path/to/firebase-credentials.json

# Twilio (Optional - required for SMS)
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=

# Email (SMTP)
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=noreply@arcanefortune.com

# Service
PORT=3004
LOG_LEVEL=info
EOF
```

### 2. Configure Database Connection

**Option A: Local PostgreSQL**
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=arcane_notifications
DB_USER=postgres
DB_PASSWORD=postgres
```

**Option B: Remote PostgreSQL**
```env
DB_HOST=db.example.com
DB_PORT=5432
DB_NAME=notifications
DB_USER=app_user
DB_PASSWORD=secure_password
```

**Option C: Connection String (advanced)**
Update `src/db/database.ts`:
```typescript
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});
```

### 3. Verify Configuration

```bash
npm run build
npm run dev
```

Should output:
```
Starting Notification Service...
✓ Database connection established
✓ Database migrations completed
✓ Notification Service running on port 3004
```

---

## Firebase Setup

### Prerequisites
- Google Cloud account
- GCP project created
- Firebase enabled on project

### Step 1: Create Service Account

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project
3. Navigate to **Service Accounts** (IAM → Service Accounts)
4. Click **Create Service Account**
   - Name: `notification-service`
   - Description: `Service account for sending push notifications`
5. Grant Role: **Firebase Admin SDK Administrator Service Agent**
6. Create Key (JSON) → Download JSON file

### Step 2: Store Credentials

Save the JSON file:
```bash
mkdir -p ~/.config/firebase
mv ~/Downloads/firebase-credentials.json ~/.config/firebase/
chmod 600 ~/.config/firebase/firebase-credentials.json
```

### Step 3: Configure Environment

Update `.env`:
```env
FIREBASE_CREDENTIALS_PATH=/home/username/.config/firebase/firebase-credentials.json
```

Or use full path:
```bash
cd /home/ubuntu/dev/notification-service
export FIREBASE_CREDENTIALS_PATH="/home/ubuntu/.config/firebase/firebase-credentials.json"
```

### Step 4: Verify Firebase Connection

Create `test-firebase.js`:
```javascript
const admin = require('firebase-admin');
const serviceAccount = require(process.env.FIREBASE_CREDENTIALS_PATH);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

console.log('✓ Firebase initialized successfully');
process.exit(0);
```

Run:
```bash
node test-firebase.js
```

### Firebase Configuration Reference

**Project Credentials** (in JSON file):
```json
{
  "type": "service_account",
  "project_id": "your-project-id",
  "private_key_id": "key-id",
  "private_key": "-----BEGIN PRIVATE KEY-----...",
  "client_email": "notification-service@project.iam.gserviceaccount.com",
  "client_id": "123456789",
  "auth_uri": "https://accounts.google.com/o/oauth2/auth",
  "token_uri": "https://oauth2.googleapis.com/token"
}
```

---

## Twilio Setup

### Prerequisites
- Twilio account ([sign up free](https://www.twilio.com/try-twilio))
- Verified phone number (for sending SMS)

### Step 1: Get Credentials

1. Go to [Twilio Console](https://www.twilio.com/console)
2. Find your **Account SID** and **Auth Token**
3. Note your **Twilio Phone Number** (e.g., +1-555-123-4567)

### Step 2: Configure Environment

Update `.env`:
```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1-555-123-4567
```

### Step 3: Verify Credentials

Create `test-twilio.js`:
```javascript
const twilio = require('twilio');

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

client.api.accounts.list()
  .then(accounts => {
    console.log('✓ Twilio credentials valid');
    console.log('Account:', accounts[0].friendlyName);
    process.exit(0);
  })
  .catch(err => {
    console.error('✗ Twilio error:', err.message);
    process.exit(1);
  });
```

Run:
```bash
node test-twilio.js
```

### Twilio Pricing & Quotas

| Feature | Cost | Limits |
|---------|------|--------|
| SMS (US) | $0.0075 per message | 1 SMS = 160 chars |
| SMS (International) | Varies | Up to 160 chars per SMS |
| Free Trial | $15 credit | Limited to verified numbers |

**Phone Number Formats:**
- US: `+1-555-123-4567`
- UK: `+44-1632-960000`
- Format required: E.164 (`+` followed by country code and number)

---

## Email Configuration

### Option 1: Local MailHog (Development)

MailHog captures all emails locally - perfect for testing.

**Using Docker:**
```bash
docker run --name mailhog -p 1025:1025 -p 8025:8025 -d mailhog/mailhog
```

**Configuration:**
```env
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=noreply@arcanefortune.com
```

**View Emails:**
Open http://localhost:8025 in browser

### Option 2: Local Maildev (Alternative)

```bash
npm install -g maildev
maildev --smtp 1025 --web 1080
```

**Configuration:**
```env
SMTP_HOST=localhost
SMTP_PORT=1025
```

**View Emails:**
Open http://localhost:1080

### Option 3: Gmail (Production)

⚠️ Gmail doesn't support direct SMTP anymore. Use:
- **Gmail App Password** (for accounts with 2FA)
- **SendGrid** (recommended)
- **AWS SES** (alternative)

### Option 4: SendGrid (Recommended)

1. Create [SendGrid account](https://sendgrid.com/)
2. Generate API key
3. Configure:

```env
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASSWORD=SG.your_api_key_here
EMAIL_FROM=notifications@arcanefortune.com
```

### Option 5: AWS SES

1. Verify email domain in AWS SES
2. Generate SMTP credentials
3. Configure:

```env
SMTP_HOST=email-smtp.region.amazonaws.com
SMTP_PORT=587
SMTP_USER=AKIA... (Access Key ID)
SMTP_PASSWORD=... (Secret)
EMAIL_FROM=notifications@arcanefortune.com
```

### Testing Email Configuration

Create `test-email.js`:
```javascript
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  auth: process.env.SMTP_USER ? {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD
  } : undefined
});

transporter.verify((error, success) => {
  if (error) {
    console.error('✗ Email config error:', error.message);
    process.exit(1);
  } else {
    console.log('✓ Email configuration valid');
    process.exit(0);
  }
});
```

Run:
```bash
node test-email.js
```

---

## Running the Service

### Development Mode

With auto-reload on file changes:
```bash
npm run dev
```

Output should show:
```
Starting Notification Service...
✓ Database connection established
✓ Database migrations completed
✓ Notification Service running on port 3004
✓ Features:
  - In-game messages
  - Email notifications
  - Push notifications (FCM)
  - SMS notifications (Twilio)
  - Batch sending
  - Notification campaigns
  - Delivery tracking
```

### Production Mode

Build first, then run:
```bash
npm run build
npm start
```

### With PM2 (Recommended)

```bash
npm install -g pm2

pm2 start dist/index.js --name "notification-service"
pm2 logs notification-service
pm2 save
pm2 startup
```

### With Docker

**Create Dockerfile:**
```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --production

COPY dist ./dist

EXPOSE 3004

CMD ["node", "dist/index.js"]
```

**Build:**
```bash
npm run build
docker build -t notification-service .
```

**Run:**
```bash
docker run -p 3004:3004 \
  -e DB_HOST=host.docker.internal \
  -e DB_PORT=5432 \
  -e DB_NAME=arcane_notifications \
  -e DB_USER=postgres \
  -e DB_PASSWORD=postgres \
  notification-service
```

---

## Health Check

### Verify Service is Running

```bash
curl http://localhost:3004/api/notifications/health
```

Expected response:
```json
{
  "status": "healthy",
  "database": "connected",
  "timestamp": "2026-02-16T14:30:00Z"
}
```

### Check Service Logs

**Development:**
```bash
npm run dev  # Logs appear in terminal
```

**With PM2:**
```bash
pm2 logs notification-service
```

**With Docker:**
```bash
docker logs container-id
```

---

## Testing

### Run Test Suite

```bash
npm run test
```

Or manually:
```bash
ts-node src/test.ts
```

### Manual API Testing

**Send Message:**
```bash
curl -X POST http://localhost:3004/api/notifications/send-message \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "test-user-123",
    "type": "info",
    "title": "Test",
    "body": "This is a test message"
  }'
```

**Get Messages:**
```bash
curl http://localhost:3004/api/notifications/messages/test-user-123
```

---

## Troubleshooting

### Issue: Database Connection Failed

**Error:**
```
Error: connect ECONNREFUSED 127.0.0.1:5436
```

**Solutions:**
1. Check PostgreSQL is running:
   ```bash
   psql --version
   ```

2. Verify connection string in `.env`:
   ```bash
   cat .env | grep DB_
   ```

3. Test connection:
   ```bash
   psql -h localhost -p 5436 -U postgres -c "SELECT 1"
   ```

4. Start PostgreSQL:
   ```bash
   # macOS
   brew services start postgresql
   
   # Linux
   sudo systemctl start postgresql
   
   # Docker
   docker start postgres-notifications
   ```

### Issue: Firebase Credentials Not Found

**Error:**
```
Error: ENOENT: no such file or directory, open 'undefined/firebase-credentials.json'
```

**Solution:**
```bash
# Check env variable
echo $FIREBASE_CREDENTIALS_PATH

# Set it
export FIREBASE_CREDENTIALS_PATH="/path/to/firebase-credentials.json"

# Or add to .env
echo "FIREBASE_CREDENTIALS_PATH=/path/to/firebase-credentials.json" >> .env
```

### Issue: Twilio SMS Fails

**Error:**
```
Invalid phone number format
```

**Solution:**
- Phone must be E.164 format: `+[country-code][number]`
- Example: `+1-555-123-4567`
- No spaces, dashes, or parentheses except standard E.164

### Issue: Email Not Sending

**Error:**
```
Error: connect ECONNREFUSED 127.0.0.1:1025
```

**Solutions:**
1. Start MailHog:
   ```bash
   docker run -p 1025:1025 -p 8025:8025 mailhog/mailhog
   ```

2. Check SMTP config:
   ```bash
   cat .env | grep SMTP_
   ```

3. Verify port is correct (1025 for MailHog, 587 for production)

### Issue: Service Crashes on Startup

**Check logs:**
```bash
npm run dev 2>&1 | head -50
```

**Common causes:**
- Database not running
- Port already in use
- Missing environment variables
- Type errors in code

**Fix:**
```bash
# Kill process on port 3004
lsof -ti:3004 | xargs kill -9

# Check environment
env | grep -E "DB_|FIREBASE|TWILIO|SMTP"

# Try again
npm run dev
```

### Issue: Build Errors

**Error:**
```
tsc: error TS2307: Cannot find module 'firebase-admin'
```

**Solution:**
```bash
npm install
npm run build
```

---

## Performance Tuning

### Database Connection Pool

Adjust in `src/db/database.ts`:
```typescript
const pool = new Pool({
  max: 20,              // Max connections
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
```

### Queue Processing

Adjust worker concurrency in `src/services/notification-queue-service.ts`:
```typescript
// Adjust batch sizes
{ batchSize: 10 }  // Process 10 jobs at a time
```

### Logging Level

Change in `.env`:
```env
LOG_LEVEL=debug   # More verbose
LOG_LEVEL=info    # Default
LOG_LEVEL=warn    # Less verbose
```

---

## Security Checklist

- [ ] Database password changed from default
- [ ] Firebase credentials stored securely (not in git)
- [ ] Twilio API keys stored securely (not in git)
- [ ] SMTP passwords stored securely (not in git)
- [ ] `.env` file added to `.gitignore`
- [ ] Service runs with minimal permissions
- [ ] HTTPS enabled (reverse proxy recommended for production)
- [ ] Database backups configured
- [ ] Monitoring and alerting set up

---

## Next Steps

1. **Deploy to Staging:** Test with real Firebase/Twilio accounts
2. **Monitor Performance:** Track queue processing times, error rates
3. **Set Up Alerts:** Notify on failed notifications or high error rates
4. **Schedule Backups:** Daily database backups
5. **Plan Scaling:** Consider load balancing for high volume

---

**Version**: 1.0.0  
**Last Updated**: February 16, 2026

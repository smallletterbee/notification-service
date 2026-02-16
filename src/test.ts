import http from 'http';
import { v4 as uuidv4 } from 'uuid';

const BASE_URL = 'http://localhost:3004';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];
let testUserId: string;
let testMessageId: string;
let testDeviceToken: string;

function test(name: string, fn: () => Promise<void>) {
  return async () => {
    try {
      await fn();
      results.push({ name, passed: true });
      console.log(`✓ ${name}`);
    } catch (error) {
      results.push({
        name,
        passed: false,
        error: error instanceof Error ? error.message : String(error),
      });
      console.log(`✗ ${name}`);
      console.log(`  Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
}

function request(
  method: string,
  path: string,
  data?: unknown
): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options: http.RequestOptions = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    const req = http.request(url, options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          resolve({ status: res.statusCode || 500, body: parsed });
        } catch {
          resolve({ status: res.statusCode || 500, body: body });
        }
      });
    });

    req.on('error', reject);
    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function runTests() {
  console.log('\n🧪 Starting Notification Service Tests...\n');

  testUserId = uuidv4();
  testDeviceToken = `device-token-${uuidv4()}`;

  const tests = [
    test('Health check endpoint returns 200', async () => {
      const res = await request('GET', '/api/notifications/health');
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { status: string };
      if (body.status !== 'ok') throw new Error(`Expected status 'ok', got '${body.status}'`);
    }),

    test('Send message creates notification', async () => {
      const res = await request('POST', '/api/notifications/send-message', {
        userId: testUserId,
        type: 'reward',
        title: 'Congratulations!',
        body: 'You earned 100 credits',
        data: { credits: 100 },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { notificationId: string; sent: boolean };
      if (!body.notificationId) throw new Error('No notificationId returned');
      if (!body.sent) throw new Error('Message not sent');
      testMessageId = body.notificationId;
    }),

    test('Send message without userId returns 400', async () => {
      const res = await request('POST', '/api/notifications/send-message', {
        type: 'alert',
        title: 'Test',
        body: 'Test body',
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    }),

    test('Send message without title returns 400', async () => {
      const res = await request('POST', '/api/notifications/send-message', {
        userId: testUserId,
        type: 'alert',
        body: 'Test body',
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    }),

    test('Get user messages returns paginated list', async () => {
      const res = await request('GET', `/api/notifications/messages/${testUserId}`);
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { messages: unknown[]; total: number; page: number; limit: number };
      if (!Array.isArray(body.messages)) throw new Error('Messages is not an array');
      if (body.messages.length === 0) throw new Error('Expected at least one message');
      if (body.total < 1) throw new Error('Expected total >= 1');
      if (body.page !== 1) throw new Error('Expected page 1');
    }),

    test('Get user messages with pagination', async () => {
      const res = await request('GET', `/api/notifications/messages/${testUserId}?page=1&limit=10`);
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { messages: unknown[]; limit: number };
      if (body.limit !== 10) throw new Error('Expected limit 10');
    }),

    test('Mark message as read', async () => {
      const res = await request('PUT', `/api/notifications/messages/${testMessageId}/read`);
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { success: boolean };
      if (!body.success) throw new Error('Expected success true');
    }),

    test('Mark non-existent message as read returns 404', async () => {
      const fakeId = uuidv4();
      const res = await request('PUT', `/api/notifications/messages/${fakeId}/read`);
      if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
    }),

    test('Send email with valid template', async () => {
      const res = await request('POST', '/api/notifications/send-email', {
        userId: testUserId,
        templateId: 'welcome',
        recipientEmail: 'test@example.com',
        variables: { username: 'TestPlayer' },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { success: boolean; messageId: string };
      if (!body.success) throw new Error('Expected success true');
      if (!body.messageId) throw new Error('No messageId returned');
    }),

    test('Send email without recipientEmail returns 400', async () => {
      const res = await request('POST', '/api/notifications/send-email', {
        userId: testUserId,
        templateId: 'welcome',
        variables: { username: 'TestPlayer' },
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    }),

    test('Send email with invalid template returns 400', async () => {
      const res = await request('POST', '/api/notifications/send-email', {
        userId: testUserId,
        templateId: 'nonexistent',
        recipientEmail: 'test@example.com',
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    }),

    test('Register device with valid data', async () => {
      const res = await request('POST', '/api/notifications/device/register', {
        userId: testUserId,
        deviceToken: testDeviceToken,
        type: 'ios',
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { success: boolean };
      if (!body.success) throw new Error('Expected success true');
    }),

    test('Register device without userId returns 400', async () => {
      const res = await request('POST', '/api/notifications/device/register', {
        deviceToken: 'some-token',
        type: 'android',
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    }),

    test('Register device with invalid type returns 400', async () => {
      const res = await request('POST', '/api/notifications/device/register', {
        userId: testUserId,
        deviceToken: 'some-token',
        type: 'invalid',
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    }),

    test('Unregister device', async () => {
      const res = await request('POST', '/api/notifications/device/unregister', {
        userId: testUserId,
        deviceToken: testDeviceToken,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { success: boolean };
      if (!body.success) throw new Error('Expected success true');
    }),

    test('Get notification preferences', async () => {
      const res = await request('GET', `/api/notifications/preferences/${testUserId}`);
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { preferences: { email_enabled: boolean; push_enabled: boolean; sms_enabled: boolean } };
      if (!body.preferences) throw new Error('No preferences returned');
      if (typeof body.preferences.email_enabled !== 'boolean')
        throw new Error('email_enabled is not boolean');
      if (typeof body.preferences.push_enabled !== 'boolean')
        throw new Error('push_enabled is not boolean');
      if (typeof body.preferences.sms_enabled !== 'boolean')
        throw new Error('sms_enabled is not boolean');
    }),

    test('Update notification preferences', async () => {
      const res = await request('PUT', `/api/notifications/preferences/${testUserId}`, {
        email_enabled: false,
        push_enabled: true,
        sms_enabled: false,
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { success: boolean };
      if (!body.success) throw new Error('Expected success true');
    }),

    test('Updated preferences persisted correctly', async () => {
      const res = await request('GET', `/api/notifications/preferences/${testUserId}`);
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { preferences: { email_enabled: boolean; push_enabled: boolean; sms_enabled: boolean } };
      if (body.preferences.email_enabled !== false)
        throw new Error('email_enabled should be false');
      if (body.preferences.push_enabled !== true)
        throw new Error('push_enabled should be true');
      if (body.preferences.sms_enabled !== false)
        throw new Error('sms_enabled should be false');
    }),

    test('Send multiple messages for same user', async () => {
      for (let i = 0; i < 3; i++) {
        await request('POST', '/api/notifications/send-message', {
          userId: testUserId,
          type: 'info',
          title: `Message ${i + 1}`,
          body: `Body ${i + 1}`,
        });
      }
      const res = await request('GET', `/api/notifications/messages/${testUserId}`);
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { messages: unknown[]; total: number };
      if (body.messages.length < 4) throw new Error('Expected at least 4 messages');
    }),

    test('Messages ordered by created_at DESC', async () => {
      const res = await request('GET', `/api/notifications/messages/${testUserId}`);
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { messages: { created_at: string }[] };
      for (let i = 1; i < body.messages.length; i++) {
        const prev = new Date(body.messages[i - 1].created_at);
        const curr = new Date(body.messages[i].created_at);
        if (prev < curr) throw new Error('Messages not ordered by created_at DESC');
      }
    }),

    test('Database persists data correctly', async () => {
      const newUserId = uuidv4();
      await request('POST', '/api/notifications/send-message', {
        userId: newUserId,
        type: 'test',
        title: 'Persistence Test',
        body: 'Testing persistence',
      });
      const res = await request('GET', `/api/notifications/messages/${newUserId}`);
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = res.body as { messages: { title: string }[] };
      if (body.messages[0].title !== 'Persistence Test')
        throw new Error('Data not persisted correctly');
    }),

    test('Email with password_reset template', async () => {
      const res = await request('POST', '/api/notifications/send-email', {
        userId: testUserId,
        templateId: 'password_reset',
        recipientEmail: 'test@example.com',
        variables: { username: 'TestPlayer', resetUrl: 'https://example.com/reset' },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    }),

    test('Email with promotional template', async () => {
      const res = await request('POST', '/api/notifications/send-email', {
        userId: testUserId,
        templateId: 'promotional',
        recipientEmail: 'test@example.com',
        variables: { username: 'TestPlayer', title: 'Special Offer', message: 'Get 50% off!' },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    }),

    test('Email with reward_notification template', async () => {
      const res = await request('POST', '/api/notifications/send-email', {
        userId: testUserId,
        templateId: 'reward_notification',
        recipientEmail: 'test@example.com',
        variables: { username: 'TestPlayer', rewardAmount: '500' },
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    }),
  ];

  for (const testFn of tests) {
    await testFn();
  }

  console.log('\n📊 Test Summary:\n');
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`Total: ${results.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    console.log('\n❌ Failed tests:');
    results
      .filter((r) => !r.passed)
      .forEach((r) => {
        console.log(`  - ${r.name}`);
        if (r.error) console.log(`    ${r.error}`);
      });
    process.exit(1);
  } else {
    console.log('\n✅ All tests passed!');
    process.exit(0);
  }
}

runTests().catch((error) => {
  console.error('Test runner error:', error);
  process.exit(1);
});

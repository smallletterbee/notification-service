import express from 'express';
import dotenv from 'dotenv';
import { runMigrations } from './db/migrations';
import { healthCheck } from './db/database';
import notificationRoutes from './api/notification-routes';
import extendedRoutes from './api/extended-notification-routes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3004;

app.use(express.json());

app.use('/api/notifications', notificationRoutes);
app.use('/api/notifications', extendedRoutes);

async function startServer() {
  try {
    console.log('Starting Notification Service...');

    const dbHealthy = await healthCheck();
    if (!dbHealthy) {
      throw new Error('Database health check failed');
    }
    console.log('✓ Database connection established');

    await runMigrations();
    console.log('✓ Database migrations completed');

    app.listen(PORT, () => {
      console.log(`✓ Notification Service running on port ${PORT}`);
      console.log(`Health check available at http://localhost:${PORT}/api/notifications/health`);
      console.log('✓ Features:');
      console.log('  - In-game messages');
      console.log('  - Email notifications');
      console.log('  - Push notifications (FCM)');
      console.log('  - SMS notifications (Twilio)');
      console.log('  - Batch sending');
      console.log('  - Notification campaigns');
      console.log('  - Delivery tracking');
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

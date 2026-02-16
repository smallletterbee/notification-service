import { Router, Request, Response } from 'express';
import { NotificationService } from '../services/notification-service';
import { ServiceError } from '../types/errors';

const router = Router();
const notificationService = new NotificationService();

router.post('/send-message', async (req: Request, res: Response) => {
  try {
    const { userId, type, title, body, data } = req.body;
    const result = await notificationService.sendMessage({
      userId,
      type,
      title,
      body,
      data,
    });
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.post('/send-email', async (req: Request, res: Response) => {
  try {
    const { userId, templateId, variables, recipientEmail } = req.body;

    if (!recipientEmail) {
      res.status(400).json({ error: 'Recipient email is required' });
      return;
    }

    const result = await notificationService.sendEmail(
      { userId, templateId, variables },
      recipientEmail
    );
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.post('/device/register', async (req: Request, res: Response) => {
  try {
    const { userId, deviceToken, type } = req.body;
    const result = await notificationService.registerDevice({
      userId,
      deviceToken,
      type,
    });
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.post('/device/unregister', async (req: Request, res: Response) => {
  try {
    const { userId, deviceToken } = req.body;
    const result = await notificationService.unregisterDevice({
      userId,
      deviceToken,
    });
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/messages/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const result = await notificationService.getUserMessages(userId, page, limit);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.put('/messages/:messageId/read', async (req: Request, res: Response) => {
  try {
    const { messageId } = req.params;
    const result = await notificationService.markMessageAsRead(messageId);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/preferences/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const result = await notificationService.getNotificationPreferences(userId);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.put('/preferences/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { email_enabled, push_enabled, sms_enabled } = req.body;
    const result = await notificationService.updateNotificationPreferences(userId, {
      email_enabled,
      push_enabled,
      sms_enabled,
    });
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/health', async (req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

function handleError(error: unknown, res: Response): void {
  if (error instanceof ServiceError) {
    res.status(error.statusCode).json({
      error: error.message,
      code: error.code,
    });
  } else {
    console.error('Unexpected error:', error);
    res.status(500).json({
      error: 'Internal server error',
    });
  }
}

export default router;

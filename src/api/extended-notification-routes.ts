import { Router, Request, Response } from 'express';
import { NotificationService } from '../services/notification-service';
import { PushNotificationService } from '../services/push-notification-service';
import { SMSNotificationService } from '../services/sms-notification-service';
import { BatchNotificationService } from '../services/batch-notification-service';
import { AdminNotificationService } from '../services/admin-notification-service';
import { ServiceError } from '../types/errors';

const router = Router();
const notificationService = new NotificationService();
const pushService = new PushNotificationService();
const smsService = new SMSNotificationService();
const batchService = new BatchNotificationService();
const adminService = new AdminNotificationService();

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

router.post('/send-push', async (req: Request, res: Response) => {
  try {
    const { userId, title, body, data } = req.body;
    const result = await notificationService.sendPush({
      userId,
      title,
      body,
      data,
    });
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.post('/send-sms', async (req: Request, res: Response) => {
  try {
    const { userId, phoneNumber, body } = req.body;

    if (!phoneNumber) {
      res.status(400).json({ error: 'Phone number is required' });
      return;
    }

    const result = await notificationService.sendSMS({
      userId,
      phoneNumber,
      body,
    });
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.post('/send-batch', async (req: Request, res: Response) => {
  try {
    const request = req.body;
    const result = await notificationService.sendBatchNotifications(request);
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

router.get('/push/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const result = await pushService.getPushNotifications(userId, page, limit);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/push/:notificationId/status', async (req: Request, res: Response) => {
  try {
    const { notificationId } = req.params;
    const result = await pushService.getPushNotificationById(notificationId);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/sms/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const result = await smsService.getSMSNotifications(userId, page, limit);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/sms/:notificationId/status', async (req: Request, res: Response) => {
  try {
    const { notificationId } = req.params;
    const result = await smsService.getSMSNotificationById(notificationId);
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

router.post('/admin/campaigns', async (req: Request, res: Response) => {
  try {
    const { name, description, campaign_type, target_segment, template_id, template_variables } = req.body;
    const createdBy = req.headers['x-user-id'] as string || 'system';

    const result = await adminService.createCampaign(
      {
        name,
        description,
        campaign_type,
        target_segment,
        template_id,
        template_variables,
      },
      createdBy
    );
    res.status(201).json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/admin/campaigns', async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const result = await adminService.getCampaigns(page, limit);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/admin/campaigns/:campaignId', async (req: Request, res: Response) => {
  try {
    const { campaignId } = req.params;
    const result = await adminService.getCampaign(campaignId);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.post('/admin/campaigns/:campaignId/send', async (req: Request, res: Response) => {
  try {
    const { campaignId } = req.params;
    const { recipientIds } = req.body;

    const result = await adminService.sendCampaign(campaignId, recipientIds);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.post('/admin/campaigns/:campaignId/schedule', async (req: Request, res: Response) => {
  try {
    const { campaignId } = req.params;
    const { scheduledAt, recipientIds } = req.body;

    const result = await adminService.scheduleCampaign(
      campaignId,
      new Date(scheduledAt),
      recipientIds
    );
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.post('/admin/campaigns/:campaignId/cancel', async (req: Request, res: Response) => {
  try {
    const { campaignId } = req.params;
    const result = await adminService.cancelCampaign(campaignId);
    res.json(result);
  } catch (error) {
    handleError(error, res);
  }
});

router.get('/admin/campaigns/:campaignId/stats', async (req: Request, res: Response) => {
  try {
    const { campaignId } = req.params;
    const result = await adminService.getCampaignStats(campaignId);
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

import { NotificationRepository } from '../repositories/notification-repository';
import {
  NotificationCampaign,
  CreateCampaignRequest,
  SendBatchNotificationRequest,
} from '../types/notification-types';
import { BatchNotificationService } from './batch-notification-service';
import { ServiceError, ErrorCodes } from '../types/errors';
import { Logger } from './logger';
import { v4 as uuidv4 } from 'uuid';

const logger = new Logger('AdminNotificationService');

export class AdminNotificationService {
  private repository: NotificationRepository;
  private batchService: BatchNotificationService;

  constructor() {
    this.repository = new NotificationRepository();
    this.batchService = new BatchNotificationService();
  }

  async createCampaign(
    request: CreateCampaignRequest,
    createdBy: string
  ): Promise<NotificationCampaign> {
    this.validateCreateCampaignRequest(request);

    logger.info('Creating notification campaign', {
      name: request.name,
      type: request.campaign_type,
      createdBy,
    });

    const campaign = await this.repository.createCampaign({
      name: request.name,
      description: request.description,
      campaign_type: request.campaign_type,
      target_segment: request.target_segment,
      template_id: request.template_id,
      template_variables: request.template_variables,
      created_by: createdBy,
    });

    return campaign;
  }

  async getCampaign(campaignId: string): Promise<NotificationCampaign> {
    const campaign = await this.repository.getCampaignById(campaignId);
    if (!campaign) {
      throw new ServiceError(ErrorCodes.NOT_FOUND, 'Campaign not found', 404);
    }
    return campaign;
  }

  async getCampaigns(page: number = 1, limit: number = 20): Promise<{
    campaigns: NotificationCampaign[];
    total: number;
    page: number;
    limit: number;
  }> {
    const offset = (page - 1) * limit;
    return this.repository.getCampaigns(limit, offset);
  }

  async sendCampaign(
    campaignId: string,
    recipientIds: string[]
  ): Promise<{
    campaignId: string;
    sentCount: number;
    failedCount: number;
    scheduledAt: Date;
  }> {
    const campaign = await this.getCampaign(campaignId);

    if (campaign.status !== 'draft' && campaign.status !== 'scheduled') {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        `Campaign cannot be sent from ${campaign.status} status`,
        400
      );
    }

    if (recipientIds.length === 0) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'At least one recipient is required',
        400
      );
    }

    logger.info('Sending notification campaign', {
      campaignId,
      campaignName: campaign.name,
      type: campaign.campaign_type,
      recipientCount: recipientIds.length,
    });

    const batchRequest = this.buildBatchRequest(campaign, recipientIds);

    try {
      const result = await this.batchService.sendBatchNotifications(batchRequest);

      await this.repository.updateCampaignStatus(
        campaignId,
        'sent',
        result.sentCount,
        result.failedCount
      );

      for (const recipientId of recipientIds) {
        await this.repository.addCampaignRecipient(campaignId, recipientId);
      }

      logger.info('Campaign sent successfully', {
        campaignId,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
      });

      return {
        campaignId,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
        scheduledAt: new Date(),
      };
    } catch (error) {
      logger.error('Failed to send campaign', error, { campaignId });
      throw error;
    }
  }

  async scheduleCampaign(
    campaignId: string,
    scheduledAt: Date,
    recipientIds: string[]
  ): Promise<NotificationCampaign> {
    const campaign = await this.getCampaign(campaignId);

    if (campaign.status !== 'draft') {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Only draft campaigns can be scheduled',
        400
      );
    }

    if (scheduledAt <= new Date()) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Scheduled time must be in the future',
        400
      );
    }

    logger.info('Scheduling notification campaign', {
      campaignId,
      scheduledAt,
      recipientCount: recipientIds.length,
    });

    await this.repository.updateCampaignStatus(campaignId, 'scheduled');

    return this.getCampaign(campaignId);
  }

  async cancelCampaign(campaignId: string): Promise<NotificationCampaign> {
    const campaign = await this.getCampaign(campaignId);

    if (campaign.status === 'sent' || campaign.status === 'cancelled') {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        `Campaign cannot be cancelled from ${campaign.status} status`,
        400
      );
    }

    logger.info('Cancelling notification campaign', { campaignId });

    await this.repository.updateCampaignStatus(campaignId, 'cancelled');

    return this.getCampaign(campaignId);
  }

  async getCampaignStats(campaignId: string): Promise<{
    campaignId: string;
    name: string;
    type: string;
    status: string;
    totalRecipients: number;
    sentCount: number;
    failedCount: number;
    successRate: number;
    createdAt: Date;
    sentAt: Date | null;
  }> {
    const campaign = await this.getCampaign(campaignId);
    const recipients = await this.repository.getCampaignRecipients(campaignId);

    const successRate =
      recipients.length > 0 ? (campaign.sent_count / recipients.length) * 100 : 0;

    return {
      campaignId,
      name: campaign.name,
      type: campaign.campaign_type,
      status: campaign.status,
      totalRecipients: recipients.length,
      sentCount: campaign.sent_count,
      failedCount: campaign.failed_count,
      successRate,
      createdAt: campaign.created_at,
      sentAt: campaign.sent_at,
    };
  }

  private buildBatchRequest(
    campaign: NotificationCampaign,
    recipientIds: string[]
  ): SendBatchNotificationRequest {
    const baseRequest: SendBatchNotificationRequest = {
      userIds: recipientIds,
      type: campaign.campaign_type === 'multi' ? 'email' : (campaign.campaign_type as 'email' | 'push' | 'sms'),
    };

    switch (campaign.campaign_type) {
      case 'email':
      case 'multi':
        return {
          ...baseRequest,
          type: 'email',
          emailTemplate: {
            templateId: campaign.template_id || 'promotional',
            variables: campaign.template_variables || {},
          },
        };

      case 'push':
        return {
          ...baseRequest,
          type: 'push',
          pushPayload: {
            title: campaign.name,
            body: campaign.description || 'Check this out!',
            data: campaign.template_variables || {},
          },
        };

      case 'sms':
        return {
          ...baseRequest,
          type: 'sms',
          smsPayload: {
            body: campaign.description || campaign.name,
          },
        };

      default:
        throw new Error(`Unsupported campaign type: ${campaign.campaign_type}`);
    }
  }

  private validateCreateCampaignRequest(request: CreateCampaignRequest): void {
    if (!request.name) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Campaign name is required', 400);
    }

    if (!request.campaign_type) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Campaign type is required', 400);
    }

    if (!['email', 'push', 'sms', 'multi'].includes(request.campaign_type)) {
      throw new ServiceError(ErrorCodes.INVALID_INPUT, 'Invalid campaign type', 400);
    }

    if (request.campaign_type === 'email' && !request.template_id) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Template ID is required for email campaigns',
        400
      );
    }

    if (request.name.length > 255) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        'Campaign name must be 255 characters or less',
        400
      );
    }
  }
}

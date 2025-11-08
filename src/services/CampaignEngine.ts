import { AppDataSource } from '../config/data-source';
import { Campaign, CampaignStatus, Recipient, CampaignStats, CampaignSettings } from '../models/Campaign';
import { Template } from '../models/Template';
import { ICampaignEngine, PhoneNumberData, ExcelParseResult } from '../interfaces/whatsapp.interface';
import { CreateCampaignDto, UpdateCampaignDto, AddPhoneNumbersDto } from '../dtos';
import { ExcelParser } from '../utils/ExcelParser';
import { TemplateManager } from './TemplateManager';
import { WhatsAppService } from './WhatsAppService';
import { campaignQueue } from '../config/redis';
import { Repository } from 'typeorm';
import { Job, Worker } from 'bullmq';

export class CampaignEngine implements ICampaignEngine {
  private campaignRepository: Repository<Campaign>;
  private templateRepository: Repository<Template>;
  private excelParser: ExcelParser;
  private templateManager: TemplateManager;
  private whatsappService: WhatsAppService;
  private campaignWorker?: Worker;

  constructor() {
    this.campaignRepository = AppDataSource.getRepository(Campaign);
    this.templateRepository = AppDataSource.getRepository(Template);
    this.excelParser = new ExcelParser();
    this.templateManager = new TemplateManager();
    this.whatsappService = new WhatsAppService();
    
    this.initializeCampaignWorker();
  }

  private initializeCampaignWorker(): void {
    this.campaignWorker = new Worker('campaign-messages', async (job: Job) => {
      return await this.processCampaignJob(job);
    }, {
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        username: process.env.REDIS_USERNAME || undefined,
        password: process.env.REDIS_PASSWORD || undefined,
        db: parseInt(process.env.REDIS_DB || '0'),
      },
      concurrency: 5, // Process up to 5 jobs concurrently

    });

    this.campaignWorker.on('completed', (job) => {
      console.log(`✅ Campaign job ${job.id} completed`);
    });

    this.campaignWorker.on('failed', (job, err) => {
      console.error(`❌ Campaign job ${job?.id} failed:`, err);
    });

    console.log('📢 Campaign worker initialized');
  }

  async createCampaign(userId: string, campaignDto: CreateCampaignDto): Promise<Campaign> {
    // Validate template exists and belongs to user
    const template = await this.templateRepository.findOne({
      where: { id: campaignDto.templateId, userId }
    });

    if (!template) {
      throw new Error('Template not found or does not belong to user');
    }

    // Set default campaign settings
    const defaultSettings: CampaignSettings = {
      batchSize: parseInt(process.env.CAMPAIGN_BATCH_SIZE || '50'),
      delayBetweenMessages: parseInt(process.env.CAMPAIGN_DELAY_MS || '2000'),
      maxRetries: 3,
      retryDelay: 5000,
      skipInvalidNumbers: true,
      skipDuplicates: true,
      timeZone: 'UTC'
    };

    const settings = { ...defaultSettings, ...campaignDto.settings };

    // Initialize campaign stats
    const initialStats: CampaignStats = {
      total: 0,
      pending: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      progress: 0,
      successRate: 0
    };

    // Create campaign entity
    const campaign = this.campaignRepository.create({
      userId,
      templateId: campaignDto.templateId,
      name: campaignDto.name,
      description: campaignDto.description,
      status: CampaignStatus.DRAFT,
      recipients: campaignDto.recipients?.map(r => ({
        phoneNumber: r.phoneNumber,
        variables: r.variables,
        status: 'pending' as const,
        retryCount: 0
      })) || [],
      stats: initialStats,
      settings,
      scheduledAt: campaignDto.scheduledAt ? new Date(campaignDto.scheduledAt) : undefined,
      sourceType: campaignDto.sourceType || 'manual',
      sourceFileName: campaignDto.sourceFileName
    });

    const savedCampaign = await this.campaignRepository.save(campaign);
    console.log(`✅ Campaign created: ${savedCampaign.name} (${savedCampaign.id})`);
    
    return savedCampaign;
  }

  async uploadExcelData(campaignId: string, file: Buffer, options?: any): Promise<ExcelParseResult> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!campaign) {
      throw new Error('Campaign not found');
    }

    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new Error('Cannot upload data to non-draft campaign');
    }

    // Parse Excel file
    const parseOptions = {
      phoneColumn: options?.phoneColumn || 'Phone',
      variableMapping: options?.variableMapping || {},
      skipHeader: options?.skipHeader !== false
    };

    const parseResult = await this.excelParser.parseFile(file, parseOptions);

    // Convert parsed data to recipients
    const recipients: Recipient[] = [];
    for (let i = 0; i < parseResult.phoneNumbers.length; i++) {
      recipients.push({
        phoneNumber: parseResult.phoneNumbers[i],
        variables: parseResult.variables[i] || {},
        status: 'pending',
        retryCount: 0
      });
    }

    // Update campaign with recipients
    campaign.recipients = recipients;
    campaign.sourceType = 'excel';
    campaign.sourceFileName = options?.fileName || 'uploaded_file.xlsx';
    campaign.updateStats();

    await this.campaignRepository.save(campaign);

    console.log(`📊 Excel data uploaded to campaign ${campaignId}: ${recipients.length} recipients`);
    return parseResult;
  }

  async addPhoneNumbers(campaignId: string, numbers: PhoneNumberData[]): Promise<void> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!campaign) {
      throw new Error('Campaign not found');
    }

    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new Error('Cannot add numbers to non-draft campaign');
    }

    // Convert to recipients and add to existing ones
    const newRecipients: Recipient[] = numbers.map(num => ({
      phoneNumber: num.phoneNumber,
      variables: num.variables,
      status: 'pending',
      retryCount: 0
    }));

    campaign.recipients = [...campaign.recipients, ...newRecipients];
    
    // Remove duplicates if setting is enabled
    if (campaign.settings.skipDuplicates) {
      const seen = new Set<string>();
      campaign.recipients = campaign.recipients.filter(recipient => {
        if (seen.has(recipient.phoneNumber)) {
          return false;
        }
        seen.add(recipient.phoneNumber);
        return true;
      });
    }

    campaign.updateStats();
    await this.campaignRepository.save(campaign);

    console.log(`📞 Added ${newRecipients.length} phone numbers to campaign ${campaignId}`);
  }

  async runCampaign(campaignId: string): Promise<void> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!campaign) {
      throw new Error('Campaign not found');
    }

    if (!campaign.canStart()) {
      throw new Error(`Cannot start campaign in ${campaign.status} status`);
    }

    if (campaign.recipients.length === 0) {
      throw new Error('Campaign has no recipients');
    }

    // Check if scheduled for future
    if (campaign.scheduledAt && campaign.scheduledAt > new Date()) {
      campaign.status = CampaignStatus.SCHEDULED;
      await this.campaignRepository.save(campaign);
      
      // Schedule the campaign job
      await campaignQueue.add(
        'scheduled-campaign',
        { campaignId },
        { delay: campaign.scheduledAt.getTime() - Date.now() }
      );
      
      console.log(`⏰ Campaign ${campaignId} scheduled for ${campaign.scheduledAt}`);
      return;
    }

    // Start campaign immediately
    await this.startCampaignExecution(campaign);
  }

  private async startCampaignExecution(campaign: Campaign): Promise<void> {
    // Update campaign status
    campaign.status = CampaignStatus.RUNNING;
    campaign.startedAt = new Date();
    
    // Calculate batches
    const batchSize = campaign.settings.batchSize;
    const totalBatches = Math.ceil(campaign.recipients.length / batchSize);
    campaign.totalBatches = totalBatches;
    campaign.currentBatch = 0;

    await this.campaignRepository.save(campaign);

    // Create batch jobs
    for (let i = 0; i < totalBatches; i++) {
      const startIndex = i * batchSize;
      const endIndex = Math.min(startIndex + batchSize, campaign.recipients.length);
      const batchRecipients = campaign.recipients.slice(startIndex, endIndex);

      const jobData = {
        campaignId: campaign.id,
        batchNumber: i + 1,
        recipients: batchRecipients,
        templateId: campaign.templateId,
        userId: campaign.userId
      };

      // Add delay between batches
      const delay = i * campaign.settings.delayBetweenMessages;
      
      await campaignQueue.add('campaign-batch', jobData, {
        delay,
        attempts: campaign.settings.maxRetries,
        backoff: {
          type: 'exponential',
          delay: campaign.settings.retryDelay
        }
      });
    }

    // Store job ID for tracking
    campaign.jobId = `campaign-${campaign.id}`;
    await this.campaignRepository.save(campaign);

    console.log(`🚀 Campaign ${campaign.id} started with ${totalBatches} batches`);

    // Emit campaign start event
    try {
      const signalRService = (global as any).signalRService;
      if (signalRService) {
        await signalRService.emitCampaignProgress(campaign.userId, campaign.id, {
          campaignId: campaign.id,
          total: campaign.stats.total,
          sent: campaign.stats.sent,
          delivered: campaign.stats.delivered,
          read: campaign.stats.read,
          failed: campaign.stats.failed,
          progress: campaign.stats.progress,
          currentBatch: campaign.currentBatch,
          totalBatches: campaign.totalBatches
        });
      }
    } catch (error) {
      console.error('Failed to emit campaign start event:', error);
    }
  }

  async pauseCampaign(campaignId: string): Promise<void> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!campaign) {
      throw new Error('Campaign not found');
    }

    if (!campaign.canPause()) {
      throw new Error(`Cannot pause campaign in ${campaign.status} status`);
    }

    // Update campaign status
    campaign.status = CampaignStatus.PAUSED;
    campaign.pausedAt = new Date();
    await this.campaignRepository.save(campaign);

    // Pause pending jobs (BullMQ doesn't have direct pause, so we'll handle this in job processing)
    console.log(`⏸️ Campaign ${campaignId} paused`);
  }

  async resumeCampaign(campaignId: string): Promise<void> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!campaign) {
      throw new Error('Campaign not found');
    }

    if (!campaign.canResume()) {
      throw new Error(`Cannot resume campaign in ${campaign.status} status`);
    }

    // Update campaign status
    campaign.status = CampaignStatus.RUNNING;
    campaign.pausedAt = undefined;
    await this.campaignRepository.save(campaign);

    console.log(`▶️ Campaign ${campaignId} resumed`);
  }

  async getCampaignStats(campaignId: string): Promise<CampaignStats> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!campaign) {
      throw new Error('Campaign not found');
    }

    // Refresh stats from current recipients
    campaign.updateStats();
    await this.campaignRepository.save(campaign);

    return campaign.stats;
  }

  private async processCampaignJob(job: Job): Promise<any> {
    const { campaignId, batchNumber, recipients, templateId, userId } = job.data;

    try {
      console.log(`📤 Processing campaign batch ${batchNumber} for campaign ${campaignId}`);

      // Check if campaign is still running
      const campaign = await this.campaignRepository.findOne({
        where: { id: campaignId }
      });

      if (!campaign) {
        throw new Error('Campaign not found');
      }

      if (campaign.status === CampaignStatus.PAUSED) {
        console.log(`⏸️ Campaign ${campaignId} is paused, skipping batch ${batchNumber}`);
        return { skipped: true, reason: 'Campaign paused' };
      }

      if (campaign.status === CampaignStatus.CANCELLED) {
        console.log(`❌ Campaign ${campaignId} is cancelled, skipping batch ${batchNumber}`);
        return { skipped: true, reason: 'Campaign cancelled' };
      }

      // Get template for rendering
      const template = await this.templateRepository.findOne({
        where: { id: templateId }
      });

      if (!template) {
        throw new Error('Template not found');
      }

      const results = [];
      let successCount = 0;
      let failureCount = 0;

      // Process each recipient in the batch
      for (const recipient of recipients) {
        try {
          // Render template with recipient variables
          const renderedTemplate = await this.templateManager.renderTemplate(templateId, recipient.variables);

          // Send message via WhatsApp
          const result = await this.whatsappService.sendMessage(
            userId,
            recipient.phoneNumber,
            renderedTemplate.body
          );

          if (result.success) {
            successCount++;
            recipient.status = 'sent';
            recipient.sentAt = new Date();
          } else {
            failureCount++;
            recipient.status = 'failed';
            recipient.error = result.message;
          }

          results.push({
            phoneNumber: recipient.phoneNumber,
            status: recipient.status,
            error: recipient.error
          });

          // Add delay between messages in the same batch
          if (campaign.settings.delayBetweenMessages > 0) {
            await new Promise(resolve => setTimeout(resolve, campaign.settings.delayBetweenMessages));
          }

        } catch (error) {
          failureCount++;
          recipient.status = 'failed';
          recipient.error = String(error);
          
          results.push({
            phoneNumber: recipient.phoneNumber,
            status: 'failed',
            error: String(error)
          });

          console.error(`Failed to send message to ${recipient.phoneNumber}:`, error);
        }
      }

      // Update campaign with batch results
      await this.updateCampaignProgress(campaignId, batchNumber, recipients);

      console.log(`✅ Batch ${batchNumber} completed: ${successCount} sent, ${failureCount} failed`);

      return {
        batchNumber,
        totalRecipients: recipients.length,
        successCount,
        failureCount,
        results
      };

    } catch (error) {
      console.error(`❌ Campaign batch ${batchNumber} failed:`, error);
      throw error;
    }
  }

  private async updateCampaignProgress(campaignId: string, batchNumber: number, recipients: Recipient[]): Promise<void> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!campaign) return;

    // Update recipients in campaign
    for (const updatedRecipient of recipients) {
      const index = campaign.recipients.findIndex(r => r.phoneNumber === updatedRecipient.phoneNumber);
      if (index !== -1) {
        campaign.recipients[index] = updatedRecipient;
      }
    }

    // Update batch progress
    campaign.currentBatch = Math.max(campaign.currentBatch, batchNumber);

    // Update stats
    campaign.updateStats();

    // Check if campaign is completed
    if (campaign.currentBatch >= campaign.totalBatches) {
      campaign.status = CampaignStatus.COMPLETED;
      campaign.completedAt = new Date();
    }

    await this.campaignRepository.save(campaign);

    // Emit progress update
    try {
      const signalRService = (global as any).signalRService;
      if (signalRService) {
        await signalRService.emitCampaignProgress(campaign.userId, campaign.id, {
          campaignId: campaign.id,
          total: campaign.stats.total,
          sent: campaign.stats.sent,
          delivered: campaign.stats.delivered,
          read: campaign.stats.read,
          failed: campaign.stats.failed,
          progress: campaign.stats.progress,
          currentBatch: campaign.currentBatch,
          totalBatches: campaign.totalBatches
        });
      }
    } catch (error) {
      console.error('Failed to emit campaign progress:', error);
    }
  }

  async getCampaign(campaignId: string): Promise<Campaign | null> {
    return await this.campaignRepository.findOne({
      where: { id: campaignId }
    });
  }

  async listCampaigns(userId: string, filters?: any): Promise<Campaign[]> {
    const queryBuilder = this.campaignRepository.createQueryBuilder('campaign')
      .where('campaign.userId = :userId', { userId });

    if (filters?.status) {
      queryBuilder.andWhere('campaign.status = :status', { status: filters.status });
    }

    if (filters?.templateId) {
      queryBuilder.andWhere('campaign.templateId = :templateId', { templateId: filters.templateId });
    }

    if (filters?.search) {
      queryBuilder.andWhere(
        '(campaign.name ILIKE :search OR campaign.description ILIKE :search)',
        { search: `%${filters.search}%` }
      );
    }

    queryBuilder.orderBy('campaign.createdAt', 'DESC');

    if (filters?.limit) {
      queryBuilder.limit(filters.limit);
    }

    if (filters?.offset) {
      queryBuilder.offset(filters.offset);
    }

    return await queryBuilder.getMany();
  }

  async cancelCampaign(campaignId: string): Promise<void> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!campaign) {
      throw new Error('Campaign not found');
    }

    if (!campaign.canCancel()) {
      throw new Error(`Cannot cancel campaign in ${campaign.status} status`);
    }

    campaign.status = CampaignStatus.CANCELLED;
    await this.campaignRepository.save(campaign);

    console.log(`❌ Campaign ${campaignId} cancelled`);
  }

  async duplicateCampaign(campaignId: string, newName: string): Promise<Campaign> {
    const originalCampaign = await this.campaignRepository.findOne({
      where: { id: campaignId }
    });

    if (!originalCampaign) {
      throw new Error('Campaign not found');
    }

    const duplicateDto: CreateCampaignDto = {
      name: newName,
      templateId: originalCampaign.templateId,
      description: originalCampaign.description,
      recipients: originalCampaign.recipients.map(r => ({
        phoneNumber: r.phoneNumber,
        variables: r.variables
      })),
      settings: originalCampaign.settings
    };

    return await this.createCampaign(originalCampaign.userId, duplicateDto);
  }

  // Cleanup method to be called on application shutdown
  async shutdown(): Promise<void> {
    if (this.campaignWorker) {
      await this.campaignWorker.close();
      console.log('📢 Campaign worker shut down');
    }
  }
}
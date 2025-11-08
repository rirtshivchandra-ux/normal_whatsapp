import { AppDataSource } from '../../config/data-source';
import { CampaignEngine } from '../../services/CampaignEngine';
import { TemplateManager } from '../../services/TemplateManager';
import { ExcelParser } from '../../utils/ExcelParser';
import { Campaign, CampaignStatus } from '../../models/Campaign';
import { Template, TemplateType } from '../../models/Template';
import { CreateCampaignDto } from '../../dtos/campaign.dto';
import { CreateTemplateDto } from '../../dtos/template.dto';

// Mock WhatsAppService
jest.mock('../../services/WhatsAppService', () => {
  return {
    WhatsAppService: jest.fn().mockImplementation(() => ({
      sendMessage: jest.fn().mockResolvedValue({ success: true, message: 'Message sent' })
    }))
  };
});

// Mock Redis and BullMQ
jest.mock('../../config/redis', () => ({
  campaignQueue: {
    add: jest.fn().mockResolvedValue({ id: 'job-123' })
  },
  redisClient: {
    setex: jest.fn(),
    get: jest.fn(),
    del: jest.fn()
  }
}));

describe('Campaign Workflow Integration Tests', () => {
  let campaignEngine: CampaignEngine;
  let templateManager: TemplateManager;
  let testUserId: string;
  let testTemplate: Template;
  let testCampaign: Campaign;

  beforeAll(async () => {
    // Initialize test database connection
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
  });

  beforeEach(async () => {
    campaignEngine = new CampaignEngine();
    templateManager = new TemplateManager();
    testUserId = 'test-user-123';

    // Create a test template
    const templateDto: CreateTemplateDto = {
      name: 'Test Template',
      type: TemplateType.TEXT,
      body: 'Hello {{name}}, your order {{orderId}} is ready!',
      description: 'Test template for integration tests'
    };

    testTemplate = await templateManager.createTemplate(testUserId, templateDto);
  });

  afterEach(async () => {
    // Cleanup test data
    if (testCampaign) {
      await AppDataSource.getRepository(Campaign).delete(testCampaign.id);
    }
    if (testTemplate) {
      await AppDataSource.getRepository(Template).delete(testTemplate.id);
    }
  });

  afterAll(async () => {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  });

  describe('Complete Campaign Workflow', () => {
    it('should create, populate, and execute a campaign successfully', async () => {
      // Step 1: Create campaign
      const campaignDto: CreateCampaignDto = {
        name: 'Test Campaign',
        templateId: testTemplate.id,
        description: 'Integration test campaign'
      };

      testCampaign = await campaignEngine.createCampaign(testUserId, campaignDto);

      expect(testCampaign).toBeDefined();
      expect(testCampaign.name).toBe('Test Campaign');
      expect(testCampaign.status).toBe(CampaignStatus.DRAFT);
      expect(testCampaign.templateId).toBe(testTemplate.id);

      // Step 2: Add phone numbers
      const phoneNumbers = [
        { phoneNumber: '+1234567890', variables: { name: 'John Doe', orderId: '12345' } },
        { phoneNumber: '+0987654321', variables: { name: 'Jane Smith', orderId: '67890' } }
      ];

      await campaignEngine.addPhoneNumbers(testCampaign.id, phoneNumbers);

      // Verify recipients were added
      const updatedCampaign = await campaignEngine.getCampaign(testCampaign.id);
      expect(updatedCampaign?.recipients).toHaveLength(2);
      expect(updatedCampaign?.stats.total).toBe(2);
      expect(updatedCampaign?.stats.pending).toBe(2);

      // Step 3: Run campaign
      await campaignEngine.runCampaign(testCampaign.id);

      // Verify campaign status changed
      const runningCampaign = await campaignEngine.getCampaign(testCampaign.id);
      expect(runningCampaign?.status).toBe(CampaignStatus.RUNNING);
      expect(runningCampaign?.startedAt).toBeDefined();
    });

    it('should handle Excel upload and campaign creation workflow', async () => {
      // Create test Excel data
      const csvContent = 'Name,Phone,OrderId\nJohn Doe,+1234567890,12345\nJane Smith,+0987654321,67890';
      const csvBuffer = Buffer.from(csvContent, 'utf-8');

      // Step 1: Create campaign
      const campaignDto: CreateCampaignDto = {
        name: 'Excel Campaign',
        templateId: testTemplate.id,
        description: 'Campaign from Excel upload'
      };

      testCampaign = await campaignEngine.createCampaign(testUserId, campaignDto);

      // Step 2: Upload Excel data
      const parseResult = await campaignEngine.uploadExcelData(testCampaign.id, csvBuffer, {
        phoneColumn: 'Phone',
        variableMapping: {
          'Name': 'name',
          'OrderId': 'orderId'
        }
      });

      expect(parseResult.totalRows).toBe(2);
      expect(parseResult.validRows).toBe(2);
      expect(parseResult.phoneNumbers).toHaveLength(2);

      // Verify campaign was updated
      const updatedCampaign = await campaignEngine.getCampaign(testCampaign.id);
      expect(updatedCampaign?.recipients).toHaveLength(2);
      expect(updatedCampaign?.sourceType).toBe('excel');
    });

    it('should handle campaign pause and resume workflow', async () => {
      // Create and populate campaign
      const campaignDto: CreateCampaignDto = {
        name: 'Pause Resume Test',
        templateId: testTemplate.id
      };

      testCampaign = await campaignEngine.createCampaign(testUserId, campaignDto);

      await campaignEngine.addPhoneNumbers(testCampaign.id, [
        { phoneNumber: '+1234567890', variables: { name: 'Test', orderId: '123' } }
      ]);

      // Start campaign
      await campaignEngine.runCampaign(testCampaign.id);
      
      let campaign = await campaignEngine.getCampaign(testCampaign.id);
      expect(campaign?.status).toBe(CampaignStatus.RUNNING);

      // Pause campaign
      await campaignEngine.pauseCampaign(testCampaign.id);
      
      campaign = await campaignEngine.getCampaign(testCampaign.id);
      expect(campaign?.status).toBe(CampaignStatus.PAUSED);
      expect(campaign?.pausedAt).toBeDefined();

      // Resume campaign
      await campaignEngine.resumeCampaign(testCampaign.id);
      
      campaign = await campaignEngine.getCampaign(testCampaign.id);
      expect(campaign?.status).toBe(CampaignStatus.RUNNING);
      expect(campaign?.pausedAt).toBeUndefined();
    });

    it('should handle campaign statistics tracking', async () => {
      // Create campaign with recipients
      const campaignDto: CreateCampaignDto = {
        name: 'Stats Test Campaign',
        templateId: testTemplate.id
      };

      testCampaign = await campaignEngine.createCampaign(testUserId, campaignDto);

      await campaignEngine.addPhoneNumbers(testCampaign.id, [
        { phoneNumber: '+1234567890', variables: { name: 'User1', orderId: '001' } },
        { phoneNumber: '+0987654321', variables: { name: 'User2', orderId: '002' } },
        { phoneNumber: '+1122334455', variables: { name: 'User3', orderId: '003' } }
      ]);

      // Get initial stats
      const initialStats = await campaignEngine.getCampaignStats(testCampaign.id);
      expect(initialStats.total).toBe(3);
      expect(initialStats.pending).toBe(3);
      expect(initialStats.sent).toBe(0);
      expect(initialStats.progress).toBe(0);

      // Simulate some messages being sent by updating recipients
      const campaign = await campaignEngine.getCampaign(testCampaign.id);
      if (campaign) {
        campaign.recipients[0].status = 'sent';
        campaign.recipients[0].sentAt = new Date();
        campaign.recipients[1].status = 'delivered';
        campaign.recipients[1].sentAt = new Date();
        campaign.recipients[1].deliveredAt = new Date();
        
        campaign.updateStats();
        await AppDataSource.getRepository(Campaign).save(campaign);
      }

      // Get updated stats
      const updatedStats = await campaignEngine.getCampaignStats(testCampaign.id);
      expect(updatedStats.sent).toBe(1);
      expect(updatedStats.delivered).toBe(1);
      expect(updatedStats.pending).toBe(1);
      expect(updatedStats.progress).toBeGreaterThan(0);
      expect(updatedStats.successRate).toBeGreaterThan(0);
    });
  });

  describe('Error Handling in Campaign Workflow', () => {
    it('should handle invalid template ID', async () => {
      const campaignDto: CreateCampaignDto = {
        name: 'Invalid Template Campaign',
        templateId: 'non-existent-template-id'
      };

      await expect(campaignEngine.createCampaign(testUserId, campaignDto))
        .rejects.toThrow('Template not found');
    });

    it('should handle campaign state validation', async () => {
      // Create campaign
      const campaignDto: CreateCampaignDto = {
        name: 'State Test Campaign',
        templateId: testTemplate.id
      };

      testCampaign = await campaignEngine.createCampaign(testUserId, campaignDto);

      // Try to pause a draft campaign (should fail)
      await expect(campaignEngine.pauseCampaign(testCampaign.id))
        .rejects.toThrow('Cannot pause campaign');

      // Try to run campaign without recipients (should fail)
      await expect(campaignEngine.runCampaign(testCampaign.id))
        .rejects.toThrow('Campaign has no recipients');
    });

    it('should handle duplicate phone numbers when skipDuplicates is enabled', async () => {
      const campaignDto: CreateCampaignDto = {
        name: 'Duplicate Test Campaign',
        templateId: testTemplate.id,
        settings: {
          skipDuplicates: true
        }
      };

      testCampaign = await campaignEngine.createCampaign(testUserId, campaignDto);

      // Add phone numbers with duplicates
      const phoneNumbers = [
        { phoneNumber: '+1234567890', variables: { name: 'John', orderId: '123' } },
        { phoneNumber: '+1234567890', variables: { name: 'John Duplicate', orderId: '456' } },
        { phoneNumber: '+0987654321', variables: { name: 'Jane', orderId: '789' } }
      ];

      await campaignEngine.addPhoneNumbers(testCampaign.id, phoneNumbers);

      const campaign = await campaignEngine.getCampaign(testCampaign.id);
      expect(campaign?.recipients).toHaveLength(2); // Duplicates should be removed
    });
  });

  describe('Template Integration with Campaigns', () => {
    it('should render template variables correctly in campaign context', async () => {
      // Create campaign
      const campaignDto: CreateCampaignDto = {
        name: 'Template Rendering Test',
        templateId: testTemplate.id
      };

      testCampaign = await campaignEngine.createCampaign(testUserId, campaignDto);

      // Add recipient with variables
      await campaignEngine.addPhoneNumbers(testCampaign.id, [
        { phoneNumber: '+1234567890', variables: { name: 'Alice', orderId: 'ORD-001' } }
      ]);

      // Test template rendering
      const rendered = await templateManager.renderTemplate(testTemplate.id, {
        name: 'Alice',
        orderId: 'ORD-001'
      });

      expect(rendered.body).toBe('Hello Alice, your order ORD-001 is ready!');
      expect(rendered.variables).toEqual({ name: 'Alice', orderId: 'ORD-001' });
    });

    it('should handle missing template variables gracefully', async () => {
      // Try to render template with missing variables
      await expect(templateManager.renderTemplate(testTemplate.id, { name: 'Alice' }))
        .rejects.toThrow('Missing required variables: orderId');
    });
  });
});
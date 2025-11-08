import request from 'supertest';
import { AppDataSource } from '../../config/data-source';
import app from '../../app';
import jwt from 'jsonwebtoken';
import { User } from '../../models/User';
import { Template } from '../../models/Template';
import { Campaign } from '../../models/Campaign';
import { WhatsAppSession } from '../../models/WhatsAppSession';

// Mock external services
jest.mock('../../services/WhatsAppService');
jest.mock('../../config/redis', () => ({
  campaignQueue: {
    add: jest.fn().mockResolvedValue({ id: 'job-123' })
  },
  redisClient: {
    setex: jest.fn(),
    get: jest.fn(),
    del: jest.fn(),
    ping: jest.fn().mockResolvedValue('PONG')
  }
}));

describe('API Endpoints E2E Tests', () => {
  let testUser: User;
  let authToken: string;
  let testTemplate: Template;
  let testCampaign: Campaign;

  beforeAll(async () => {
    // Initialize database
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }

    // Create test user
    const userRepo = AppDataSource.getRepository(User);
    testUser = userRepo.create({
      tenantId: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Test User',
      email: 'test@example.com',
      phoneNumber: '+1234567890',
      password: 'hashedpassword'
    });
    await userRepo.save(testUser);

    // Generate auth token
    authToken = jwt.sign(
      { userId: testUser.id, email: testUser.email },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '1h' }
    );
  });

  afterAll(async () => {
    // Cleanup test data
    if (testCampaign) {
      await AppDataSource.getRepository(Campaign).delete(testCampaign.id);
    }
    if (testTemplate) {
      await AppDataSource.getRepository(Template).delete(testTemplate.id);
    }
    if (testUser) {
      await AppDataSource.getRepository(User).delete(testUser.id);
    }

    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  });

  describe('Health Check Endpoints', () => {
    it('GET /ping should return server status', async () => {
      const response = await request(app)
        .get('/ping')
        .expect(200);

      expect(response.body.status).toBe('OK');
      expect(response.body.message).toBe('Server is running');
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.uptime).toBeDefined();
    });

    it('GET /health should return comprehensive health check', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body.status).toBeDefined();
      expect(response.body.checks).toBeDefined();
      expect(response.body.checks.database).toBeDefined();
      expect(response.body.checks.redis).toBeDefined();
      expect(response.body.uptime).toBeDefined();
    });

    it('GET /metrics should return system metrics', async () => {
      const response = await request(app)
        .get('/metrics')
        .expect(200);

      expect(response.body.timestamp).toBeDefined();
      expect(response.body.memory).toBeDefined();
      expect(response.body.whatsapp).toBeDefined();
      expect(response.body.campaigns).toBeDefined();
    });
  });

  describe('WhatsApp Session Management API', () => {
    it('POST /api/wa/login should create WhatsApp session', async () => {
      const response = await request(app)
        .post('/api/wa/login')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          userId: testUser.id,
          deviceName: 'Test Device',
          platform: 'Test Platform'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.userId).toBe(testUser.id);
      expect(response.body.data.sessionId).toBeDefined();
    });

    it('GET /api/wa/status/:userId should return session status', async () => {
      const response = await request(app)
        .get(`/api/wa/status/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.userId).toBe(testUser.id);
    });

    it('GET /api/wa/qr/:userId should return QR code if available', async () => {
      const response = await request(app)
        .get(`/api/wa/qr/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`);

      // QR might not be available immediately, so accept both 200 and 202
      expect([200, 202, 404]).toContain(response.status);
      expect(response.body.success).toBeDefined();
    });

    it('POST /api/wa/send/:userId should send text message', async () => {
      const response = await request(app)
        .post(`/api/wa/send/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          phoneNumber: '+1234567890',
          message: 'Test message'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Message sent successfully');
    });

    it('POST /api/wa/media/:userId should send media message', async () => {
      const response = await request(app)
        .post(`/api/wa/media/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          phoneNumber: '+1234567890',
          media: {
            type: 'image',
            url: 'https://example.com/image.jpg',
            caption: 'Test image'
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Media sent successfully');
    });

    it('POST /api/wa/interactive/:userId should send interactive message', async () => {
      const response = await request(app)
        .post(`/api/wa/interactive/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          phoneNumber: '+1234567890',
          interactive: {
            type: 'buttons',
            body: { text: 'Choose an option:' },
            action: {
              buttons: [
                { reply: { id: 'btn1', title: 'Option 1' } },
                { reply: { id: 'btn2', title: 'Option 2' } }
              ]
            }
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Interactive message sent successfully');
    });

    it('DELETE /api/wa/logout/:userId should disconnect session', async () => {
      const response = await request(app)
        .delete(`/api/wa/logout/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Session disconnected successfully');
    });
  });

  describe('Template Management API', () => {
    it('POST /api/templates/:userId should create template', async () => {
      const response = await request(app)
        .post(`/api/templates/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Test Template',
          type: 'text',
          body: 'Hello {{name}}, your order {{orderId}} is ready!',
          description: 'Test template for API testing'
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Test Template');
      expect(response.body.data.variables).toContain('name');
      expect(response.body.data.variables).toContain('orderId');

      testTemplate = response.body.data;
    });

    it('GET /api/templates/:userId should list templates', async () => {
      const response = await request(app)
        .get(`/api/templates/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.count).toBeGreaterThan(0);
    });

    it('GET /api/templates/:userId/:templateId should get single template', async () => {
      const response = await request(app)
        .get(`/api/templates/${testUser.id}/${testTemplate.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(testTemplate.id);
      expect(response.body.data.name).toBe('Test Template');
    });

    it('PUT /api/templates/:userId/:templateId should update template', async () => {
      const response = await request(app)
        .put(`/api/templates/${testUser.id}/${testTemplate.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Updated Test Template',
          description: 'Updated description'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Updated Test Template');
    });

    it('POST /api/templates/:userId/:templateId/render should render template', async () => {
      const response = await request(app)
        .post(`/api/templates/${testUser.id}/${testTemplate.id}/render`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          variables: {
            name: 'John Doe',
            orderId: '12345'
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.body).toBe('Hello John Doe, your order 12345 is ready!');
    });

    it('POST /api/templates/:userId/:templateId/preview should preview template', async () => {
      const response = await request(app)
        .post(`/api/templates/${testUser.id}/${testTemplate.id}/preview`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sampleData: [
            { name: 'Alice', orderId: 'A001' },
            { name: 'Bob', orderId: 'B002' }
          ]
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.samples).toHaveLength(2);
      expect(response.body.data.samples[0].rendered.body).toBe('Hello Alice, your order A001 is ready!');
    });
  });

  describe('Campaign Management API', () => {
    it('POST /api/campaigns/:userId should create campaign', async () => {
      const response = await request(app)
        .post(`/api/campaigns/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Test Campaign',
          templateId: testTemplate.id,
          description: 'API test campaign'
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Test Campaign');
      expect(response.body.data.templateId).toBe(testTemplate.id);
      expect(response.body.data.status).toBe('draft');

      testCampaign = response.body.data;
    });

    it('GET /api/campaigns/:userId should list campaigns', async () => {
      const response = await request(app)
        .get(`/api/campaigns/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.count).toBeGreaterThan(0);
    });

    it('GET /api/campaigns/:userId/:campaignId should get single campaign', async () => {
      const response = await request(app)
        .get(`/api/campaigns/${testUser.id}/${testCampaign.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(testCampaign.id);
      expect(response.body.data.name).toBe('Test Campaign');
    });

    it('POST /api/campaigns/:userId/:campaignId/numbers should add phone numbers', async () => {
      const response = await request(app)
        .post(`/api/campaigns/${testUser.id}/${testCampaign.id}/numbers`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          recipients: [
            { phoneNumber: '+1234567890', variables: { name: 'John', orderId: '001' } },
            { phoneNumber: '+0987654321', variables: { name: 'Jane', orderId: '002' } }
          ]
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Phone numbers added successfully');
    });

    it('GET /api/campaigns/:userId/:campaignId/stats should get campaign statistics', async () => {
      const response = await request(app)
        .get(`/api/campaigns/${testUser.id}/${testCampaign.id}/stats`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBeGreaterThan(0);
      expect(response.body.data.pending).toBeDefined();
      expect(response.body.data.progress).toBeDefined();
    });

    it('POST /api/campaigns/:userId/:campaignId/run should start campaign', async () => {
      const response = await request(app)
        .post(`/api/campaigns/${testUser.id}/${testCampaign.id}/run`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Campaign started successfully');
    });

    it('POST /api/campaigns/:userId/:campaignId/pause should pause campaign', async () => {
      const response = await request(app)
        .post(`/api/campaigns/${testUser.id}/${testCampaign.id}/pause`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Campaign paused successfully');
    });

    it('POST /api/campaigns/:userId/:campaignId/resume should resume campaign', async () => {
      const response = await request(app)
        .post(`/api/campaigns/${testUser.id}/${testCampaign.id}/resume`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Campaign resumed successfully');
    });
  });

  describe('Data Retrieval API', () => {
    it('GET /api/contacts/:userId should list contacts', async () => {
      const response = await request(app)
        .get(`/api/contacts/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.pagination).toBeDefined();
    });

    it('GET /api/messages/:userId should list messages', async () => {
      const response = await request(app)
        .get(`/api/messages/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.pagination).toBeDefined();
    });

    it('GET /api/messages/:userId/stats should get message statistics', async () => {
      const response = await request(app)
        .get(`/api/messages/${testUser.id}/stats`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBeDefined();
      expect(response.body.data.sent).toBeDefined();
      expect(response.body.data.received).toBeDefined();
    });
  });

  describe('Error Handling and Validation', () => {
    it('should return 401 for requests without authentication', async () => {
      const response = await request(app)
        .get(`/api/templates/${testUser.id}`)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.type).toBe('AUTHENTICATION_ERROR');
    });

    it('should return 400 for invalid request data', async () => {
      const response = await request(app)
        .post(`/api/templates/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: '', // Invalid: empty name
          type: 'invalid_type', // Invalid: wrong type
          body: '' // Invalid: empty body
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Validation failed');
      expect(response.body.errors).toBeDefined();
    });

    it('should return 404 for non-existent resources', async () => {
      const response = await request(app)
        .get(`/api/templates/${testUser.id}/non-existent-id`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Template not found');
    });

    it('should handle rate limiting', async () => {
      // Make multiple rapid requests to trigger rate limiting
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(
          request(app)
            .get(`/api/templates/${testUser.id}`)
            .set('Authorization', `Bearer ${authToken}`)
        );
      }

      const responses = await Promise.all(promises);
      
      // At least some requests should succeed
      const successfulRequests = responses.filter(r => r.status === 200);
      expect(successfulRequests.length).toBeGreaterThan(0);
    });

    it('should validate phone number format', async () => {
      const response = await request(app)
        .post(`/api/wa/send/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          phoneNumber: 'invalid-phone',
          message: 'Test message'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Validation failed');
    });

    it('should handle file upload validation', async () => {
      const response = await request(app)
        .post(`/api/campaigns/${testUser.id}/${testCampaign.id}/upload`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', Buffer.from('invalid file content'), 'test.txt')
        .field('phoneColumn', 'Phone')
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('Security Features', () => {
    it('should include security headers in responses', async () => {
      const response = await request(app)
        .get('/ping')
        .expect(200);

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['x-xss-protection']).toBe('1; mode=block');
      expect(response.headers['x-powered-by']).toBeUndefined();
    });

    it('should handle CORS properly', async () => {
      const response = await request(app)
        .options('/api/templates/test-user')
        .set('Origin', 'http://localhost:3000')
        .set('Access-Control-Request-Method', 'GET')
        .expect(204);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
    });

    it('should sanitize input to prevent XSS', async () => {
      const maliciousInput = '<script>alert("xss")</script>';
      
      const response = await request(app)
        .post(`/api/templates/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: maliciousInput,
          type: 'text',
          body: 'Test body'
        })
        .expect(201);

      expect(response.body.data.name).not.toContain('<script>');
    });

    it('should prevent SQL injection attempts', async () => {
      const sqlInjection = "'; DROP TABLE templates; --";
      
      const response = await request(app)
        .get(`/api/templates/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .query({ search: sqlInjection })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toContain('malicious input');
    });
  });

  describe('Performance and Reliability', () => {
    it('should handle concurrent requests efficiently', async () => {
      const startTime = Date.now();
      
      const promises = [];
      for (let i = 0; i < 5; i++) {
        promises.push(
          request(app)
            .get(`/api/templates/${testUser.id}`)
            .set('Authorization', `Bearer ${authToken}`)
        );
      }

      const responses = await Promise.all(promises);
      const endTime = Date.now();
      
      // All requests should succeed
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });

      // Should complete within reasonable time (5 seconds for 5 concurrent requests)
      expect(endTime - startTime).toBeLessThan(5000);
    });

    it('should handle large request payloads', async () => {
      const largeRecipientList = [];
      for (let i = 0; i < 100; i++) {
        largeRecipientList.push({
          phoneNumber: `+123456789${i.toString().padStart(2, '0')}`,
          variables: { name: `User${i}`, orderId: `ORD${i}` }
        });
      }

      const response = await request(app)
        .post(`/api/campaigns/${testUser.id}/${testCampaign.id}/numbers`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ recipients: largeRecipientList })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should provide consistent response format', async () => {
      const endpoints = [
        `/api/templates/${testUser.id}`,
        `/api/campaigns/${testUser.id}`,
        `/api/contacts/${testUser.id}`,
        `/api/messages/${testUser.id}`
      ];

      for (const endpoint of endpoints) {
        const response = await request(app)
          .get(endpoint)
          .set('Authorization', `Bearer ${authToken}`)
          .expect(200);

        expect(response.body).toHaveProperty('success');
        expect(response.body).toHaveProperty('message');
        expect(response.body).toHaveProperty('data');
        expect(response.body.success).toBe(true);
      }
    });
  });
});
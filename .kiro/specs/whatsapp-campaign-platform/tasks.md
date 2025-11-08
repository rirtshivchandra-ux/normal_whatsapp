# Implementation Plan

- [x] 1. Set up project dependencies and core infrastructure


  - Install required packages: @whiskeysockets/baileys, @microsoft/signalr, bullmq, redis, exceljs, papaparse
  - Configure TypeORM entities and migrations for new data models
  - Set up Redis connection and BullMQ queue configuration
  - _Requirements: 1.1, 7.1_

- [ ] 2. Implement core data models and entities
  - [x] 2.1 Create WhatsAppSession entity with TypeORM decorators


    - Define entity fields: userId, connectionState, lastConnected, metadata
    - Add proper indexes and constraints for performance
    - _Requirements: 1.1, 1.3_

  - [x] 2.2 Create Message entity for storing all message types


    - Define fields: id, userId, messageId, type, from, to, content, status, timestamp, campaignId
    - Implement JSON column for flexible content storage
    - _Requirements: 2.1, 2.2, 2.3, 6.4_

  - [x] 2.3 Create Template entity for message templates


    - Define fields: id, userId, name, type, body, variables, mediaUrl, interactiveData
    - Add validation for template syntax and variable placeholders
    - _Requirements: 4.1, 4.2, 4.3_

  - [x] 2.4 Create Campaign entity for bulk messaging campaigns


    - Define fields: id, userId, templateId, name, status, recipients, stats, scheduledAt, createdAt
    - Implement JSON columns for recipients and statistics
    - _Requirements: 5.1, 5.5_

  - [x] 2.5 Create Contact and Group entities for WhatsApp data sync


    - Define Contact entity: id, userId, phoneNumber, name, profilePicture, lastSeen
    - Define Group entity: id, userId, groupId, subject, description, participants
    - _Requirements: 6.1, 6.2, 6.3_

- [ ] 3. Implement Session Manager for WhatsApp authentication
  - [x] 3.1 Create SessionManager service class



    - Implement createSession method with Baileys useMultiFileAuthState
    - Create session registry with in-memory and Redis backup storage

    - _Requirements: 1.1, 1.2_

  - [ ] 3.2 Implement QR code generation and management
    - Generate QR codes for new sessions and expose via API

    - Handle QR code expiry and regeneration logic
    - _Requirements: 1.2_

  - [x] 3.3 Add session persistence and auto-reconnection

    - Load existing sessions from disk on application startup
    - Implement automatic reconnection with exponential backoff
    - _Requirements: 1.4, 1.5_

  - [x] 3.4 Create session status monitoring


    - Track connection states and emit status updates via SignalR
    - Implement session cleanup and resource management
    - _Requirements: 1.5, 3.1_



- [ ] 4. Implement core WhatsApp Service using Baileys
  - [ ] 4.1 Create WhatsAppService class with message sending capabilities
    - Implement sendTextMessage method with phone number validation
    - Implement sendMediaMessage method supporting all media types


    - Implement sendInteractiveMessage method for buttons and lists
    - _Requirements: 2.1, 2.2, 2.4_

  - [ ] 4.2 Add incoming message handling and event processing
    - Process messages.upsert events and normalize message data
    - Handle messages.update events for delivery and read receipts


    - Process presence.update, chats.update, contacts.update events
    - _Requirements: 2.5, 3.2, 3.3_


  - [ ] 4.3 Implement WhatsApp data synchronization
    - Create syncChats method to retrieve all chat conversations
    - Create syncContacts method to retrieve contact information
    - Create syncGroups method to retrieve group data and participants
    - Create syncHistory method for historical message retrieval
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_


- [ ] 5. Implement SignalR Hub for real-time communication
  - [ ] 5.1 Create SignalRService class and hub configuration
    - Set up SignalR hub with user-based connection grouping
    - Implement connection authentication and user identification


    - _Requirements: 3.1_

  - [ ] 5.2 Add real-time event emission methods
    - Implement emitSessionUpdate for connection status changes


    - Implement emitNewMessage for incoming and outgoing messages
    - Implement emitMessageStatus for delivery and read receipts
    - Implement emitContactUpdate and emitGroupUpdate for data changes
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ] 5.3 Add campaign and sync progress broadcasting
    - Implement emitCampaignProgress for bulk messaging status
    - Implement emitSyncProgress for synchronization operations
    - _Requirements: 3.5, 3.5_

- [x] 6. Implement Template Manager for message templates


  - [ ] 6.1 Create TemplateManager service class
    - Implement createTemplate method with validation
    - Implement updateTemplate, deleteTemplate, getTemplate methods
    - Implement listTemplates method with filtering and pagination

    - _Requirements: 4.1, 4.2, 4.3_

  - [ ] 6.2 Add template rendering and variable substitution
    - Implement renderTemplate method with variable replacement
    - Add template syntax validation and variable extraction



    - Implement previewTemplate method for testing with sample data
    - _Requirements: 4.4, 4.5_

  - [x] 6.3 Write unit tests for template functionality


    - Test template creation and validation logic
    - Test variable substitution with various data types
    - Test template preview generation
    - _Requirements: 4.1, 4.2, 4.4, 4.5_


- [ ] 7. Implement Excel Parser for campaign data processing
  - [ ] 7.1 Create ExcelParser utility class
    - Implement parseFile method supporting .xlsx and .csv formats
    - Add phone number validation in E.164 format

    - Implement duplicate removal and data cleaning
    - _Requirements: 5.1, 5.2_

  - [ ] 7.2 Add variable mapping and data transformation
    - Implement mapVariables method for Excel column to template variable mapping
    - Add data type validation and conversion


    - Implement generatePreview method for campaign preview
    - _Requirements: 5.2, 5.3_

  - [ ] 7.3 Write unit tests for Excel parsing functionality
    - Test file parsing with various Excel/CSV formats

    - Test phone number validation and formatting
    - Test variable mapping and data transformation
    - _Requirements: 5.1, 5.2, 5.3_

- [x] 8. Implement Campaign Engine for bulk messaging




  - [ ] 8.1 Create CampaignEngine service class
    - Implement createCampaign method with template validation
    - Implement uploadExcelData and addPhoneNumbers methods
    - Add campaign validation and recipient processing


    - _Requirements: 5.1, 5.2_

  - [ ] 8.2 Add campaign execution and queue processing
    - Implement runCampaign method with BullMQ job creation
    - Create campaign worker for processing message sends in batches
    - Add configurable delays and rate limiting to prevent WhatsApp bans
    - _Requirements: 5.4, 5.5_





  - [ ] 8.3 Implement campaign control and monitoring
    - Implement pauseCampaign and resumeCampaign methods
    - Add campaign statistics tracking and real-time updates
    - Implement getCampaignStats method with detailed metrics
    - _Requirements: 5.5_

- [-] 9. Create REST API controllers and routes

  - [ ] 9.1 Implement WhatsApp session management endpoints
    - POST /api/wa/login for starting new WhatsApp sessions
    - GET /api/wa/qr/:userId for retrieving QR codes
    - GET /api/wa/status/:userId for checking session connection status
    - DELETE /api/wa/logout/:userId for session logout and cleanup
    - _Requirements: 7.1_

  - [ ] 9.2 Implement messaging endpoints
    - POST /api/wa/send/:userId for sending text messages
    - POST /api/wa/media/:userId for sending media messages
    - POST /api/wa/interactive/:userId for sending interactive messages
    - _Requirements: 7.2_

  - [ ] 9.3 Implement template management endpoints
    - POST /api/templates/:userId for creating message templates
    - GET /api/templates/:userId for listing templates
    - PUT /api/templates/:userId/:templateId for updating templates
    - DELETE /api/templates/:userId/:templateId for deleting templates
    - POST /api/templates/:userId/:templateId/preview for template preview
    - _Requirements: 7.3_

  - [ ] 9.4 Implement campaign management endpoints
    - POST /api/campaigns/:userId for creating campaigns
    - POST /api/campaigns/:userId/:campaignId/upload for Excel file upload
    - POST /api/campaigns/:userId/:campaignId/numbers for adding phone numbers
    - POST /api/campaigns/:userId/:campaignId/run for starting campaigns
    - POST /api/campaigns/:userId/:campaignId/pause and /resume for campaign control
    - GET /api/campaigns/:userId/:campaignId for campaign details and statistics
    - GET /api/campaigns/:userId for listing all campaigns
    - _Requirements: 7.4_

  - [ ] 9.5 Implement synchronization and data retrieval endpoints
    - POST /api/wa/sync/history/:userId for syncing historical messages
    - POST /api/wa/sync/contacts/:userId for syncing contacts
    - POST /api/wa/sync/groups/:userId for syncing groups and members
    - GET /api/contacts/:userId for listing and searching contacts
    - GET /api/messages/:userId for retrieving messages by conversation
    - _Requirements: 7.5_

- [ ] 10. Implement error handling and resilience
  - [x] 10.1 Create comprehensive error handling system


    - Implement ErrorHandler class with categorized error processing
    - Add retry mechanisms with exponential backoff for failed operations
    - Implement circuit breaker pattern for external service calls
    - _Requirements: 8.1, 8.2_

  - [x] 10.2 Add logging and monitoring


    - Implement structured logging with correlation IDs
    - Add error severity levels and context information
    - Create monitoring endpoints for system health checks
    - _Requirements: 8.2_

  - [x] 10.3 Implement input validation and security



    - Add comprehensive input validation for all API endpoints
    - Implement rate limiting and abuse prevention mechanisms
    - Add authentication and authorization middleware
    - _Requirements: 8.4_

- [ ] 11. Integration and system testing
  - [x] 11.1 Create integration tests for core workflows


    - Test complete campaign workflow from creation to completion
    - Test WhatsApp session lifecycle management
    - Test real-time event propagation through SignalR
    - _Requirements: All requirements_

  - [x] 11.2 Write end-to-end API tests


    - Test all REST API endpoints with authentication
    - Test file upload and processing functionality
    - Test error handling and edge cases
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

- [ ] 12. Final system integration and deployment preparation
  - [ ] 12.1 Configure application startup and initialization


    - Implement application bootstrap with dependency injection
    - Add configuration management for different environments
    - Set up database migrations and initial data seeding
    - _Requirements: 1.4, 8.3_

  - [ ] 12.2 Add system monitoring and health checks
    - Implement health check endpoints for all services
    - Add metrics collection for performance monitoring
    - Create system status dashboard endpoints
    - _Requirements: 8.3_
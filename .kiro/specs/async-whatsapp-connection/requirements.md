# Asynchronous WhatsApp Connection Requirements

## Introduction

The current WhatsApp integration has a critical issue where connection attempts block HTTP responses, causing ECONNRESET errors and poor user experience. This spec defines requirements for implementing an asynchronous WhatsApp connection system that immediately returns API responses while handling WhatsApp connections in the background.

## Glossary

- **WhatsApp_Service**: The service responsible for managing WhatsApp connections
- **HTTP_Controller**: The REST API controller that handles WhatsApp requests
- **Connection_Manager**: Background service that manages WhatsApp socket connections
- **Session_Store**: File-based storage for WhatsApp session data
- **QR_Generator**: Component responsible for generating WhatsApp QR codes

## Requirements

### Requirement 1: Immediate API Response

**User Story:** As an API client, I want to receive immediate responses from WhatsApp endpoints, so that my application doesn't hang or timeout.

#### Acceptance Criteria

1. WHEN a client calls POST /api/whatsapp/login, THE HTTP_Controller SHALL return a response within 2 seconds
2. WHEN the WhatsApp connection is still establishing, THE HTTP_Controller SHALL return status "connecting" with session information
3. WHEN the API response is sent, THE Connection_Manager SHALL continue WhatsApp connection attempts in the background
4. THE HTTP_Controller SHALL NOT wait for WhatsApp QR code generation before responding
5. THE HTTP_Controller SHALL provide clear instructions for retrieving QR codes asynchronously

### Requirement 2: Background Connection Management

**User Story:** As a system administrator, I want WhatsApp connections to be handled asynchronously, so that they don't block other system operations.

#### Acceptance Criteria

1. WHEN a WhatsApp session is requested, THE Connection_Manager SHALL initiate connection in a separate process
2. WHILE WhatsApp connection is establishing, THE Connection_Manager SHALL update session status in Session_Store
3. WHEN QR code is generated, THE Connection_Manager SHALL store it in Session_Store for later retrieval
4. THE Connection_Manager SHALL handle connection timeouts without affecting HTTP responses
5. THE Connection_Manager SHALL retry failed connections with exponential backoff

### Requirement 3: Asynchronous QR Code Retrieval

**User Story:** As an API client, I want to retrieve QR codes when they're ready, so that I can display them to users for WhatsApp authentication.

#### Acceptance Criteria

1. WHEN a client calls GET /api/whatsapp/qr/:userId, THE HTTP_Controller SHALL return immediately with current QR status
2. IF QR code is available, THE HTTP_Controller SHALL return the QR code string
3. IF QR code is not ready, THE HTTP_Controller SHALL return status "generating" with retry instructions
4. IF no session exists, THE HTTP_Controller SHALL return status "no_session" with creation instructions
5. THE HTTP_Controller SHALL provide estimated time for QR code availability

### Requirement 4: Connection Status Monitoring

**User Story:** As an API client, I want to monitor WhatsApp connection status, so that I can provide real-time feedback to users.

#### Acceptance Criteria

1. WHEN a client calls GET /api/whatsapp/status/:userId, THE HTTP_Controller SHALL return current connection state
2. THE HTTP_Controller SHALL return connection phases: "initializing", "connecting", "qr_ready", "connected", "failed"
3. WHEN connection fails, THE HTTP_Controller SHALL return specific error information and retry suggestions
4. THE HTTP_Controller SHALL return session metadata including creation time and last activity
5. THE HTTP_Controller SHALL indicate if manual intervention is required

### Requirement 5: Error Recovery and Resilience

**User Story:** As a system user, I want the WhatsApp service to recover from connection failures gracefully, so that temporary issues don't require manual intervention.

#### Acceptance Criteria

1. WHEN WhatsApp connection fails, THE Connection_Manager SHALL attempt automatic retry with exponential backoff
2. WHEN rate limiting occurs (405 errors), THE Connection_Manager SHALL pause attempts for appropriate duration
3. WHEN connection is lost, THE Connection_Manager SHALL attempt reconnection while preserving session data
4. THE Connection_Manager SHALL clean up failed sessions after maximum retry attempts
5. THE Connection_Manager SHALL log detailed error information for debugging

### Requirement 6: Session Lifecycle Management

**User Story:** As a system administrator, I want WhatsApp sessions to be managed efficiently, so that system resources are used optimally.

#### Acceptance Criteria

1. WHEN a session is created, THE Session_Store SHALL persist session metadata immediately
2. WHEN a session becomes inactive, THE Connection_Manager SHALL clean up associated resources
3. WHEN multiple sessions exist for a user, THE Connection_Manager SHALL deactivate old sessions
4. THE Session_Store SHALL maintain session history for troubleshooting
5. THE Connection_Manager SHALL implement session timeout and cleanup policies
export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'PayShield Simulated Payment Gateway & Fraud Detection API',
    version: '1.0.0',
    description:
      'REST API for simulated payment processing, double-entry ledger bookkeeping, idempotency, rule-based fraud detection, HMAC webhooks, and transaction reconciliation.'
  },
  servers: [
    {
      url: '/api/v1',
      description: 'API v1'
    }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      },
      apiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key'
      }
    }
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Health check',
        responses: { 200: { description: 'Service healthy' } }
      }
    },
    '/auth/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register customer or merchant user',
        responses: { 201: { description: 'Registered' } }
      }
    },
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Authenticate and receive JWT access token + httpOnly refresh cookie',
        responses: { 200: { description: 'Authenticated' } }
      }
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Rotate refresh token cookie and issue new access token',
        responses: { 200: { description: 'Refreshed' } }
      }
    },
    '/payments/orders': {
      post: {
        tags: ['Payments'],
        summary: 'Create a simulated payment order (supports Idempotency-Key)',
        security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
        responses: { 201: { description: 'Payment order created' } }
      },
      get: {
        tags: ['Payments'],
        summary: 'List payment orders scoped to role',
        security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
        responses: { 200: { description: 'Payment orders list' } }
      }
    },
    '/payments/orders/{orderId}/process': {
      post: {
        tags: ['Payments'],
        summary: 'Process simulated payment with fraud check and double-entry ledger posting',
        security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
        parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Payment processed' } }
      }
    },
    '/payments/orders/{orderId}/cancel': {
      post: {
        tags: ['Payments'],
        summary: 'Cancel CREATED or PENDING payment order',
        security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
        parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Payment order cancelled' } }
      }
    },
    '/payments/transactions': {
      get: {
        tags: ['Payments'],
        summary: 'List transactions with filters and pagination',
        security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
        responses: { 200: { description: 'Transactions list' } }
      }
    },
    '/payments/transactions/{id}': {
      get: {
        tags: ['Payments'],
        summary: 'Get transaction detail, receipt, ledger entries, and fraud alerts',
        security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Transaction detail' } }
      }
    },
    '/refunds/{orderId}': {
      post: {
        tags: ['Refunds'],
        summary: 'Issue full or partial refund with reversing ledger entries',
        security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
        parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Refund processed' } }
      }
    },
    '/fraud/alerts': {
      get: {
        tags: ['Fraud'],
        summary: 'List fraud alerts',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Fraud alerts list' } }
      }
    },
    '/fraud/alerts/{alertId}/review': {
      patch: {
        tags: ['Fraud'],
        summary: 'Admin review decision on a fraud alert',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'alertId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Fraud alert reviewed' } }
      }
    },
    '/webhooks/endpoints': {
      get: {
        tags: ['Webhooks'],
        summary: 'List merchant webhook endpoints',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Endpoints list' } }
      },
      post: {
        tags: ['Webhooks'],
        summary: 'Register webhook endpoint and receive HMAC signing secret',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Endpoint created' } }
      }
    },
    '/analytics': {
      get: {
        tags: ['Analytics'],
        summary: 'Aggregated transaction, refund, and fraud analytics',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Analytics summary' } }
      }
    },
    '/reconciliation/run': {
      post: {
        tags: ['Reconciliation'],
        summary: 'Run payment-to-ledger reconciliation audit (Admin only)',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Reconciliation report created' } }
      }
    }
  }
};

import { z } from 'zod';
import { API_KEY_SCOPES, WEBHOOK_EVENT_TYPES } from '../models/index.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  role: z.enum(['customer', 'merchant']).default('customer'),
  businessName: z.string().trim().min(2).max(150).optional(),
  businessType: z.enum(['ecommerce', 'saas', 'marketplace', 'services', 'other']).optional(),
  website: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(30).optional()
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1)
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email()
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(128)
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  billingAddress: z
    .object({
      line1: z.string().max(200).optional(),
      city: z.string().max(100).optional(),
      country: z.string().max(5).optional(),
      postalCode: z.string().max(20).optional()
    })
    .optional()
});

export const merchantOnboardingSchema = z.object({
  businessName: z.string().trim().min(2).max(150),
  legalName: z.string().trim().min(2).max(150).optional(),
  businessType: z.enum(['ecommerce', 'saas', 'marketplace', 'services', 'other']),
  website: z.string().trim().max(200).optional(),
  supportEmail: z.string().trim().email().optional(),
  settlementCurrency: z.enum(['USD', 'EUR', 'GBP', 'INR']).default('USD')
});

export const createPaymentOrderSchema = z.object({
  merchantId: z.string().trim().optional(),
  amount: z.number().int().positive().max(100000000),
  currency: z.enum(['USD', 'EUR', 'GBP', 'INR']).default('USD'),
  description: z.string().trim().min(1).max(300).default('Simulated payment order'),
  metadata: z.record(z.any()).optional().default({}),
  idempotencyKey: z.string().trim().min(4).max(128).optional()
});

export const processPaymentSchema = z.object({
  paymentMethod: z.enum(['CARD_SIM', 'UPI_SIM', 'BANK_SIM', 'WALLET_SIM']).default('CARD_SIM'),
  cardLast4: z
    .string()
    .regex(/^\d{4}$/)
    .optional()
    .default('4242'),
  simulationOutcome: z
    .enum([
      'AUTO_SUCCESS',
      'FORCE_FAIL',
      'INSUFFICIENT_FUNDS',
      'NETWORK_TIMEOUT',
      'HIGH_RISK_TEST'
    ])
    .default('AUTO_SUCCESS'),
  idempotencyKey: z.string().trim().min(4).max(128).optional()
});

export const cancelPaymentSchema = z.object({
  reason: z.string().trim().min(2).max(300).default('Cancelled by user')
});

export const createRefundSchema = z.object({
  amount: z.number().int().positive().optional(),
  reason: z.string().trim().min(2).max(300).default('Customer refund request'),
  idempotencyKey: z.string().trim().min(4).max(128).optional()
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(100),
  scopes: z.array(z.enum(API_KEY_SCOPES)).min(1).default(['payments:read', 'payments:write', 'refunds:write'])
});

export const createWebhookEndpointSchema = z.object({
  url: z.string().trim().url(),
  description: z.string().trim().max(200).optional().default(''),
  subscribedEvents: z.array(z.enum(WEBHOOK_EVENT_TYPES)).min(1)
});

export const updateWebhookEndpointSchema = z.object({
  url: z.string().trim().url().optional(),
  description: z.string().trim().max(200).optional(),
  subscribedEvents: z.array(z.enum(WEBHOOK_EVENT_TYPES)).min(1).optional(),
  isActive: z.boolean().optional()
});

export const reviewFraudAlertSchema = z.object({
  action: z.enum(['UNDER_REVIEW', 'CONFIRMED_FRAUD', 'FALSE_POSITIVE', 'DISMISSED']),
  notes: z.string().trim().max(500).optional().default('')
});

export const updateFraudRuleSchema = z.object({
  enabled: z.boolean().optional(),
  weight: z.number().int().min(1).max(100).optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  thresholdConfig: z.record(z.any()).optional()
});

export const runReconciliationSchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  notes: z.string().trim().max(500).optional().default('')
});

export const adminUpdateMerchantSchema = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  onboardingStatus: z.enum(['pending', 'submitted', 'verified', 'rejected']).optional(),
  perTransactionLimit: z.number().int().min(100).optional(),
  dailyLimit: z.number().int().min(100).optional(),
  feeBps: z.number().int().min(0).max(2000).optional()
});

export const adminUpdateUserSchema = z.object({
  status: z.enum(['active', 'suspended'])
});

export const walletTopupSchema = z.object({
  amount: z.number().int().min(100).max(10000000),
  currency: z.enum(['USD', 'EUR', 'GBP', 'INR']).default('USD')
});

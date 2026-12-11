export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', code = 'BAD_REQUEST', details = null) {
    super(message, 400, code, details);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details = null) {
    super(message, 422, 'VALIDATION_ERROR', details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', code = 'UNAUTHORIZED') {
    super(message, 401, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Access denied', code = 'FORBIDDEN') {
    super(message, 403, code);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', code = 'NOT_FOUND') {
    super(message, 404, code);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict', code = 'CONFLICT', details = null) {
    super(message, 409, code, details);
  }
}

export class LockedError extends AppError {
  constructor(message = 'Account temporarily locked', code = 'ACCOUNT_LOCKED', details = null) {
    super(message, 423, code, details);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests', code = 'RATE_LIMIT_EXCEEDED') {
    super(message, 429, code);
  }
}

export class InvalidStateTransitionError extends ConflictError {
  constructor(fromStatus, toStatus) {
    super(
      `Invalid payment status transition from ${fromStatus} to ${toStatus}`,
      'INVALID_STATE_TRANSITION',
      { fromStatus, toStatus }
    );
  }
}

export class LedgerImbalanceError extends AppError {
  constructor(debits, credits) {
    super(
      `Double-entry ledger imbalance: debits (${debits}) !== credits (${credits})`,
      500,
      'LEDGER_IMBALANCE',
      { debits, credits }
    );
  }
}

export class InsufficientLedgerBalanceError extends ConflictError {
  constructor(accountCode, currentBalance, requiredAmount) {
    super(
      `Insufficient balance in ledger account ${accountCode}: available ${currentBalance}, required ${requiredAmount}`,
      'INSUFFICIENT_LEDGER_BALANCE',
      { accountCode, currentBalance, requiredAmount }
    );
  }
}

import prisma from '../prisma/client';

const SENSITIVE_KEY_PATTERN = /password|token|otp|secret|apikey|hash|credential/i;

export const sanitizeAuditPayload = (input: unknown): unknown => {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeAuditPayload(item));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeAuditPayload(v);
      }
    }
    return out;
  }
  return input;
};

export interface AuditLogInput {
  userId?: string;
  cooperativeId?: string;
  module: string;
  action: string;
  entity: string;
  recordId?: string;
  details?: string;
  previousData?: unknown;
  newData?: unknown;
  reason?: string;
  ipAddress?: string;
}

export const recordAuditLog = async (input: AuditLogInput): Promise<void> => {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId || null,
        cooperativeId: input.cooperativeId || null,
        module: input.module,
        action: input.action,
        entity: input.entity,
        recordId: input.recordId || null,
        details: input.details || null,
        previousJson:
          input.previousData !== undefined
            ? JSON.stringify(sanitizeAuditPayload(input.previousData))
            : null,
        newJson:
          input.newData !== undefined
            ? JSON.stringify(sanitizeAuditPayload(input.newData))
            : null,
        reason: input.reason || null,
        ipAddress: input.ipAddress || null,
      },
    });
  } catch (err) {
    // Fallback to minimal AuditLog columns if Wave 1 migration has not been applied yet
    try {
      await prisma.auditLog.create({
        data: {
          userId: input.userId || null,
          action: input.action,
          entity: input.entity,
          details: input.details || `${input.module}: ${input.action} ${input.entity}`,
          ipAddress: input.ipAddress || null,
        },
      });
    } catch (innerErr) {
      console.warn('Non-blocking audit log write failed:', innerErr);
    }
  }
};

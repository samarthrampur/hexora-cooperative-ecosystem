/**
 * Bounded retry helper for PostgreSQL Serializable transaction conflicts (Prisma P2034).
 * Never retries non-serialization business errors.
 */
export const withSerializableRetry = async <T>(
  operation: () => Promise<T>,
  maxAttempts = 3
): Promise<T> => {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await operation();
    } catch (err: any) {
      const isSerializationConflict =
        err?.code === 'P2034' ||
        String(err?.message || '').toLowerCase().includes('could not serialize access');
      if (!isSerializationConflict || attempt >= maxAttempts) {
        throw err;
      }
      const jitterMs = 25 + Math.floor(Math.random() * 50) * attempt;
      await new Promise((resolve) => setTimeout(resolve, jitterMs));
    }
  }
};

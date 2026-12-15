import { ZodError } from 'zod'
export class Fault extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export function reject(status: number, message: string): never {
  throw new Fault(status, message)
}
export function failure(e: unknown) {
  const known = e instanceof Fault
  const status = known
    ? e.status
    : e instanceof ZodError || e instanceof SyntaxError
      ? 400
      : (e as { status?: number })?.status === 413
        ? 413
        : 503
  return {
    ok: false as const,
    status,
    error: known
      ? e.message
      : status === 413
        ? 'Payload too large.'
        : status === 400
          ? 'Invalid input. Check the code, length and format.'
          : 'Service unavailable. Try again shortly.',
  }
}

/**
 * Errors that are safe to show to the browser. Anything else becomes a
 * generic 500 so internals never leak.
 */
export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
    public details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "Not found") => new AppError("not_found", what, 404);
export const forbidden = (msg = "Forbidden", code = "forbidden") => new AppError(code, msg, 403);
export const unauthorized = (msg = "Please sign in", code = "unauthorized") => new AppError(code, msg, 401);
export const conflict = (code: string, msg: string, details?: unknown) => new AppError(code, msg, 409, details);

import { Context } from "hono";
import { ZodError } from "zod";
import { AppError } from "../../errors";

export function errorHandler(err: Error, c: Context) {
  if (err instanceof AppError) {
    return c.json(
      {
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      },
      err.status as any
    );
  }

  if (err instanceof ZodError) {
    const issueSummary = err.issues
      .map((issue) => {
        const path = issue.path.length > 0 ? issue.path.join(".") : "field";
        return `${path}: ${issue.message}`;
      })
      .join("; ");
    return c.json(
      {
        error: {
          code: "BAD_REQUEST",
          message: issueSummary ? `Validation failed: ${issueSummary}` : "Validation failed",
          details: err.flatten(),
        },
      },
      400
    );
  }

  console.error("API error:", err);

  return c.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: err.message || "An unexpected error occurred",
      },
    },
    500
  );
}

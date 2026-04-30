import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "ValidationError",
      message: "Invalid request body",
      details: err.flatten().fieldErrors,
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.code ?? "Error",
      message: err.message,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    res.status(503).json({
      error: "ServiceUnavailable",
      message:
        "Database is unreachable. Start PostgreSQL, set DATABASE_URL in backend/.env, then run: npx prisma migrate deploy",
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P1001" || err.code === "P1017") {
      res.status(503).json({
        error: "ServiceUnavailable",
        message:
          "Could not connect to the database. Ensure PostgreSQL is running and DATABASE_URL is correct.",
      });
      return;
    }
  }

  console.error(err);
  const isDev = process.env.NODE_ENV !== "production";
  const publicMessage =
    isDev && err instanceof Error
      ? `Server error: ${err.message}`
      : "Something went wrong";
  res.status(500).json({
    error: "InternalServerError",
    message: publicMessage,
  });
}

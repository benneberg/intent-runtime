import { Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "crypto";
import { Logger } from "./logger.js";

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function adminAuthMiddleware(req: Request, res: Response, next: NextFunction) {
  const adminKey = process.env.ADMIN_API_KEY?.trim();

  if (!adminKey) {
    if (process.env.NODE_ENV === "production") {
      Logger.error("Administrative endpoint blocked: ADMIN_API_KEY is not configured in production", {
        path: req.path,
        method: req.method,
      });
      return res.status(503).json({
        error: "Service Unavailable",
        message: "ADMIN_API_KEY must be configured to enable administrative endpoints in production.",
      });
    }
    return next();
  }

  const authHeader = req.headers["authorization"];
  const customHeader = req.headers["x-admin-key"] as string | undefined;

  let providedKey: string | null = null;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    providedKey = authHeader.slice(7).trim();
  } else if (customHeader) {
    providedKey = customHeader.trim();
  }

  if (!providedKey || !safeCompare(providedKey, adminKey)) {
    Logger.warn("Unauthorized administrative endpoint access attempt", {
      path: req.path,
      method: req.method,
      ip: req.ip,
    });
    return res.status(401).json({
      error: "Unauthorized",
      message: "Valid administrative API key required in Authorization or X-Admin-Key header.",
    });
  }

  next();
}

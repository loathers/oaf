import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { StatusCodes } from "http-status-codes";

function matches(token: string, secret: string) {
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function requireToken(secret: string): RequestHandler {
  return (req, res, next) => {
    const { token } = req.query;
    if (typeof token !== "string" || !token) {
      res.status(StatusCodes.UNAUTHORIZED).json({ error: "No token" });
      return;
    }
    if (!secret || !matches(token, secret)) {
      res.status(StatusCodes.FORBIDDEN).json({ error: "Invalid token" });
      return;
    }
    next();
  };
}

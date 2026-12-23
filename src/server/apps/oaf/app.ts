import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import type { ViteDevServer } from "vite";

import type { Context } from "../../../context.ts";

import { errorHandler } from "../../errorHandler.ts";
import { serveBuiltAssets, spaFallback } from "../../spaFallback.ts";
import { webhooksRouter } from "../../webhooks/index.ts";
import {
  authRouter,
  loginHandler,
  logoutHandler,
  requireAuth,
} from "./routes/auth.ts";
import { dailiesRouter } from "./routes/dailies.ts";
import { messageRouter } from "./routes/message.ts";
import { offersRouter } from "./routes/offers.ts";
import { pilotRouter } from "./routes/pilot.ts";
import { raffleCsvRouter, raffleRouter } from "./routes/raffle.ts";
import { tagsRouter } from "./routes/tags.ts";
import { userRouter } from "./routes/user.ts";
import { verifiedJsonRouter, verifiedRouter } from "./routes/verified.ts";

export function createOafApp(
  viteDevServer: ViteDevServer | null,
  _ctx: Context,
): Express {
  const app = express();

  app
    .use(cors())
    .use(cookieParser())
    .use(viteDevServer ? viteDevServer.middlewares : serveBuiltAssets())
    .use(express.json())
    .get("/favicon.ico", (_req, res) => void res.send())
    // Public data exports
    .use("/verified.json", verifiedJsonRouter)
    .use("/raffle.csv", raffleCsvRouter)
    .use("/webhooks", webhooksRouter)
    // Auth routes
    .get("/login", loginHandler)
    .get("/logout", logoutHandler)
    .use("/api/auth", authRouter)
    // Admin API routes (require auth)
    .use("/api/admin/dailies", requireAuth, dailiesRouter)
    .use("/api/admin/offers", requireAuth, offersRouter)
    .use("/api/admin/pilot", requireAuth, pilotRouter)
    .use("/api/admin/tags", requireAuth, tagsRouter)
    .use("/api/admin/verified", requireAuth, verifiedRouter)
    .use("/api/admin/raffle", requireAuth, raffleRouter)
    // Resource API routes (require auth)
    .use("/api/resources/message", requireAuth, messageRouter)
    .use("/api/resources/user", requireAuth, userRouter)
    // SPA fallback
    .get("*path", spaFallback(viteDevServer, "oaf"))
    .use(errorHandler);

  return app;
}

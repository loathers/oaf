import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import type { ViteDevServer } from "vite";

import type { Context } from "../../../context.ts";

import { errorHandler } from "../../errorHandler.ts";
import { serveBuiltAssets, spaFallback } from "../../spaFallback.ts";
import { webhooksRouter } from "../../webhooks/index.ts";
import { createAuth, logoutHandler } from "./routes/auth.ts";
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
  ctx: Context,
): Express {
  const app = express();
  const { requireAuth, loginHandler, router: authRouter } = createAuth(ctx);

  app
    .use(cors())
    .use(cookieParser())
    .use(viteDevServer ? viteDevServer.middlewares : serveBuiltAssets())
    .use(express.json())
    .get("/favicon.ico", (_req, res) => void res.send())
    // Public data exports
    .use("/verified.json", verifiedJsonRouter(ctx))
    .use("/raffle.csv", raffleCsvRouter(ctx))
    .use("/webhooks", webhooksRouter(ctx))
    // Auth routes
    .get("/login", loginHandler)
    .get("/logout", logoutHandler)
    .use("/api/auth", authRouter)
    // Admin API routes (require auth)
    .use("/api/admin/dailies", requireAuth, dailiesRouter(ctx))
    .use("/api/admin/offers", requireAuth, offersRouter(ctx))
    .use("/api/admin/pilot", requireAuth, pilotRouter(ctx))
    .use("/api/admin/tags", requireAuth, tagsRouter(ctx))
    .use("/api/admin/verified", requireAuth, verifiedRouter(ctx))
    .use("/api/admin/raffle", requireAuth, raffleRouter(ctx))
    // Resource API routes (require auth)
    .use("/api/resources/message", requireAuth, messageRouter(ctx))
    .use("/api/resources/user", requireAuth, userRouter(ctx))
    // SPA fallback
    .get("*path", spaFallback(viteDevServer, "oaf"))
    .use(errorHandler);

  return app;
}

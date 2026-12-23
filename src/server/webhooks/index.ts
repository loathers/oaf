import { Router } from "express";
import type { Context } from "../../context.ts";
import { eggnetRouter } from "./eggnet.ts";
import { requireToken } from "./requireToken.ts";
import { samsaraRouter } from "./samsara.ts";
import { subsRouter } from "./subs.ts";

export function webhooksRouter(ctx: Context) {
  return Router()
    .use(
      "/subsrolling",
      requireToken(ctx.config.SUBS_ROLLING_TOKEN),
      subsRouter(ctx),
    )
    .use("/samsara", requireToken(ctx.config.SAMSARA_TOKEN), samsaraRouter(ctx))
    .use("/eggnet", requireToken(ctx.config.EGGNET_TOKEN), eggnetRouter(ctx));
}

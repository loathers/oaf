import { Router } from "express";

import { config } from "../../config.ts";
import { eggnetRouter } from "./eggnet.ts";
import { requireToken } from "./requireToken.ts";
import { samsaraRouter } from "./samsara.ts";
import { subsRouter } from "./subs.ts";

export const webhooksRouter = Router()
  .use("/subsrolling", requireToken(config.SUBS_ROLLING_TOKEN), subsRouter)
  .use("/samsara", requireToken(config.SAMSARA_TOKEN), samsaraRouter)
  .use("/eggnet", requireToken(config.EGGNET_TOKEN), eggnetRouter);

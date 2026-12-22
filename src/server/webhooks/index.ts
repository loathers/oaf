import { Router } from "express";

import { config } from "../../config.js";
import { eggnetRouter } from "./eggnet.js";
import { requireToken } from "./requireToken.js";
import { samsaraRouter } from "./samsara.js";
import { subsRouter } from "./subs.js";

export const webhooksRouter = Router()
  .use("/subsrolling", requireToken(config.SUBS_ROLLING_TOKEN), subsRouter)
  .use("/samsara", requireToken(config.SAMSARA_TOKEN), samsaraRouter)
  .use("/eggnet", requireToken(config.EGGNET_TOKEN), eggnetRouter);

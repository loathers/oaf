import { type Response, Router } from "express";
import type { Database } from "../../../../clients/database/client.ts";
import type { Context } from "../../../../context.ts";

export type TagsResponse = {
  tags: Awaited<ReturnType<Database["tags"]["getAllTags"]>>;
};

export function tagsRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (_req, res: Response<TagsResponse>) => {
    const tags = await ctx.db.tags.getAllTags();
    res.json({ tags });
  });

  return router;
}

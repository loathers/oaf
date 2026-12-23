import { type Response, Router } from "express";

import { getAllTags } from "../../../../clients/database/tags.ts";

export const tagsRouter = Router();

export type TagsResponse = {
  tags: Awaited<ReturnType<typeof getAllTags>>;
};

tagsRouter.get("/", async (_req, res: Response<TagsResponse>) => {
  const tags = await getAllTags();
  res.json({ tags });
});

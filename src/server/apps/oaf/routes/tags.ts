import { type Response, Router } from "express";
import { database } from "../../../../clients/database/client.ts";

export const tagsRouter = Router();

export type TagsResponse = {
  tags: Awaited<ReturnType<typeof database.tags.getAllTags>>;
};

tagsRouter.get("/", async (_req, res: Response<TagsResponse>) => {
  const tags = await database.tags.getAllTags();
  res.json({ tags });
});

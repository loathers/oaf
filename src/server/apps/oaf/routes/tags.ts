import { Router } from "express";

import { getAllTags } from "../../../../clients/database/tags.js";

export const tagsRouter = Router();

tagsRouter.get("/", async (_req, res) => {
  const tags = await getAllTags();
  res.json({ tags });
});

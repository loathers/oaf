import type { ErrorRequestHandler } from "express";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";

import type { ApiError } from "../utils/json.js";

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof z.ZodError) {
    res
      .status(StatusCodes.BAD_REQUEST)
      .json({ error: z.prettifyError(error) } satisfies ApiError);
    return;
  }

  console.error(`${req.method} ${req.originalUrl} failed:`, error);
  res
    .status(StatusCodes.INTERNAL_SERVER_ERROR)
    .json({ error: "Something went wrong" } satisfies ApiError);
};

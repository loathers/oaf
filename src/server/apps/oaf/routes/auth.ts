import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import type { ApiError } from "../../../../utils/json.js";
import { signToken, verifyToken } from "../../../../utils/jwt.js";

export type User = {
  id: string;
  name: string;
  avatar: string;
};

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

async function getUserFromCookie(req: Request) {
  const token = req.cookies?._session as string | undefined;
  if (!token) return null;
  const payload = await verifyToken<{ user: User }>(token);
  return payload?.user ?? null;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const user = await getUserFromCookie(req);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  req.user = user;
  next();
}

export async function loginHandler(req: Request, res: Response) {
  const token = req.query.token;
  if (!token || typeof token !== "string") {
    res.redirect("/");
    return;
  }

  const payload = await verifyToken<{ data: User }>(token);
  if (!payload) {
    res.redirect("/");
    return;
  }

  const sessionToken = await signToken({ user: payload.data });
  res.cookie("_session", sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
  res.redirect("/admin");
}

export function logoutHandler(_req: Request, res: Response) {
  res.clearCookie("_session", { path: "/" });
  res.redirect("/");
}

export const authRouter = Router();

export type MeResponse = { user: User };

authRouter.get(
  "/me",
  async (req: Request, res: Response<MeResponse | ApiError>) => {
    const user = await getUserFromCookie(req);
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    res.json({ user });
  },
);

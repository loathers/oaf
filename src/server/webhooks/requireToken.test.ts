import type { NextFunction, Request, Response } from "express";
import { describe, expect, test, vi } from "vitest";

import { requireToken } from "./requireToken.js";

function run(secret: string, token: unknown) {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  const next = vi.fn();
  requireToken(secret)(
    { query: { token } } as unknown as Request,
    res as unknown as Response,
    next as NextFunction,
  );
  return { status: res.status.mock.calls[0]?.[0], next };
}

describe("requireToken", () => {
  test("Passes a matching token through", () => {
    const { status, next } = run("hunter2", "hunter2");
    expect(next).toHaveBeenCalled();
    expect(status).toBeUndefined();
  });

  test("Rejects a missing token", () => {
    expect(run("hunter2", undefined).status).toBe(401);
  });

  test("Rejects a repeated token parameter", () => {
    expect(run("hunter2", ["hunter2", "hunter2"]).status).toBe(401);
  });

  test("Rejects a wrong token of the same length", () => {
    expect(run("hunter2", "hunter3").status).toBe(403);
  });

  test("Rejects a wrong token of a different length", () => {
    expect(run("hunter2", "hunter").status).toBe(403);
  });

  test("Rejects everything when no secret is configured", () => {
    const { status, next } = run("", "anything");
    expect(status).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});

import fs from "node:fs/promises";
import path from "node:path";
import express, { type RequestHandler } from "express";
import type { ViteDevServer } from "vite";

export function serveBuiltAssets() {
  return express.static("build/client", { index: false, redirect: false });
}

export function spaFallback(
  viteDevServer: ViteDevServer | null,
  appName: string,
): RequestHandler {
  const devHtmlPath = `src/web/${appName}/index.html`;
  const prodHtmlPath = `build/client/${appName}/index.html`;

  return async (_req, res) => {
    if (viteDevServer) {
      const html = await fs.readFile(path.resolve(devHtmlPath), "utf-8");
      const transformed = await viteDevServer.transformIndexHtml(
        `/${appName}/index.html`,
        html,
      );
      res.set("Content-Type", "text/html").send(transformed);
    } else {
      res.sendFile(path.resolve(prodHtmlPath));
    }
  };
}

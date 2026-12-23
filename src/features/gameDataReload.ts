import type { Context } from "../context.ts";

// New content usually lands around rollover, so pick it up without anyone needing to /rescan.
export function init(ctx: Context) {
  ctx.kol.on("rollover", () => {
    void (async () => {
      await ctx.dol.reload();
      if (!ctx.dol.loaded) {
        await ctx.discord.alert(
          "Game data is unavailable after reloading at rollover",
        );
      }
    })();
  });
}

import { LoathingDate } from "kol.js";
import { type MrStore, MrStoreUrgency } from "kol.js/domains/MrStore";
import type { Context } from "../context.ts";
import { determineIotmMonth } from "../server/webhooks/subs.ts";

const IOTM_CATEGORY_PATTERN = /^.+'s Item-of-the-Month$/;
const IOTY_CATEGORY_PATTERN = /^.+'s Item-of-the-Year$/;

function deriveCategory(category: string): "iotm" | "ioty" | "other" {
  if (IOTM_CATEGORY_PATTERN.test(category)) return "iotm";
  if (IOTY_CATEGORY_PATTERN.test(category)) return "ioty";
  return "other";
}

function getMonthForCategory(category: "iotm" | "ioty" | "other"): Date | null {
  if (category === "iotm") return determineIotmMonth();
  if (category === "ioty")
    return new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
  return null;
}

export async function checkStore(ctx: Context) {
  let items: Awaited<ReturnType<MrStore["getCurrentItems"]>>;
  try {
    items = await ctx.kol.mrStore.getCurrentItems();
  } catch (error) {
    void ctx.discord.alert(
      "checkStore failed to fetch Mr. Store",
      undefined,
      error instanceof Error ? error : undefined,
    );
    return;
  }

  try {
    // An empty fetch is treated as untrustworthy (the API returns {} during
    // rollover) - skip rather than mark every tracked item as removed.
    if (items.length === 0) {
      void ctx.discord.alert(
        "checkStore: store fetch was empty - skipping (possible rollover quirk)",
      );
      return;
    }

    const now = LoathingDate.getRollover();

    const currentNames = new Set<string>();

    for (const item of items) {
      currentNames.add(item.name);

      // Isolate each item so one failure can't abort the whole run (and,
      // crucially, can't skip the removal-detection loop below).
      try {
        const category = deriveCategory(item.category);
        const subscriberItem = category === "iotm";

        // iotms belong to a month; ioty items are always January; permanent
        // ("other") items have no meaningful month.
        const month = getMonthForCategory(category);

        await ctx.db.mrStore.upsertMrStoreItemByName({
          itemName: item.name,
          itemDescid: item.descid,
          itemImage: item.image,
          category,
          month,
          mraCost: item.cost,
          currency: item.currency,
          subscriberItem,
          addedToStore: now,
        });

        // Always clear first so stale predictions are removed, then re-predict if still leaving today
        await ctx.db.mrStore.clearMrStoreItemRemovedFromStore(item.name);
        if (item.urgency === MrStoreUrgency.Today) {
          void ctx.discord.alert(
            `checkStore: predicting removal of "${item.name}" at next rollover`,
          );
          await ctx.db.mrStore.setMrStoreItemRemovedFromStore(
            item.name,
            LoathingDate.getNextRollover(),
          );
        }
      } catch (error) {
        void ctx.discord.alert(
          `checkStore: failed to process "${item.name}"`,
          undefined,
          error instanceof Error ? error : undefined,
        );
      }
    }

    // Mark any previously-tracked items no longer in the store as removed
    const inStore = await ctx.db.mrStore.getMrStoreItemsInStore();
    for (const storeItem of inStore) {
      if (storeItem.itemName && !currentNames.has(storeItem.itemName)) {
        void ctx.discord.alert(
          `checkStore: marking "${storeItem.itemName}" as removed from store`,
        );
        await ctx.db.mrStore.setMrStoreItemRemovedFromStore(
          storeItem.itemName,
          now,
        );
      }
    }
  } catch (error) {
    void ctx.discord.alert(
      "checkStore failed unexpectedly",
      undefined,
      error instanceof Error ? error : undefined,
    );
  }
}

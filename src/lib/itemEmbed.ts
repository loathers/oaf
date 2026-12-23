import { createEmbed } from "../clients/discord.ts";
import type { Context } from "../context.ts";

export async function embedForItem(ctx: Context, id: number) {
  const item = ctx.dol.findItemById(id);
  if (!item) return null;
  const embed = createEmbed();
  embed.setTitle(item.name).setURL(ctx.dol.getWikiLink(item));
  await item.addToEmbed(embed);
  return embed;
}

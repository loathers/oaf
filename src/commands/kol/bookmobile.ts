import {
  type ChatInputCommandInteraction,
  hyperlink,
  SlashCommandBuilder,
} from "discord.js";
import {
  BookmobileNotInTownError,
  BookmobileParseError,
} from "kol.js/domains/Bookmobile";

import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";

export const data = new SlashCommandBuilder()
  .setName("bookmobile")
  .setDescription("Find information about the current bookmobile status");

const numberFormat = new Intl.NumberFormat();

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  await interaction.deferReply();

  try {
    const info = await ctx.kol.bookmobile.visit();

    const embed = createEmbed().setTitle(`The Bookmobile`);

    const item = ctx.dol.findThingByName(info.title);
    let itemInfo = info.title;

    if (item) {
      item.addImageToEmbed(embed);
      const link = ctx.dol.getWikiLink(item);
      if (link) itemInfo = hyperlink(item.name, link);
    }

    embed.addFields([
      { name: "Book", value: itemInfo },
      { name: "Copies left", value: info.copies },
      {
        name: "Current price",
        value: `${numberFormat.format(info.price)} 🥩`,
      },
    ]);

    await interaction.editReply({ content: null, embeds: [embed] });
  } catch (error) {
    if (error instanceof BookmobileNotInTownError) {
      await interaction.editReply("The Bookmobile doesn't seem to be in town!");
      return;
    }
    if (error instanceof BookmobileParseError) {
      await interaction.editReply(
        "I wasn't able to understand what The Bookmobile bro said",
      );
      return;
    }
    throw error;
  }
}

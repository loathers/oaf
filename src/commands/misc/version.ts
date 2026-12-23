import {
  type ChatInputCommandInteraction,
  inlineCode,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import ms from "pretty-ms";

import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";

let START_TIME = 0;

export const data = new SlashCommandBuilder()
  .setName("version")
  .setDescription("Get information on the current version of oaf");

function getVersionEmbed() {
  return createEmbed()
    .setTitle(`${inlineCode("oaf")} Status`)
    .addFields(
      {
        name: "Repository",
        value: "https://github.com/loathers/oaf",
      },
      {
        name: "Uptime",
        value: ms(Date.now() - START_TIME),
      },
    );
}

export async function execute(interaction: ChatInputCommandInteraction) {
  await interaction.reply({
    embeds: [getVersionEmbed()],
    flags: [MessageFlags.Ephemeral],
  });
}

export function init(ctx: Context) {
  START_TIME = Date.now();
  void ctx.discord.alert(`${inlineCode("oaf")} started`);
}

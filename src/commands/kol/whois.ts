import {
  type APIEmbedField,
  AttachmentBuilder,
  bold,
  type ChatInputCommandInteraction,
  hyperlink,
  italic,
  SlashCommandBuilder,
  time,
} from "discord.js";
import type { KoLElement } from "kol.js";
import { database } from "../../clients/database/client.ts";
import { createEmbed, discordClient } from "../../clients/discord.ts";
import { greenboxClient } from "../../clients/greenbox.ts";
import { snapshotClient } from "../../clients/snapshot.ts";
import type { Context } from "../../context.ts";
import { findPlayer, identifyPlayer } from "../../features/identifyPlayer.ts";
import { ELEMENT_EMOJI, formatPlayer } from "../../utils/discord.ts";
import { toMuseumLink, toSamsaraLink } from "../../utils/general.ts";
import { renderSvg } from "../../utils/svg.ts";

function decorateName(name: string, effect: KoLElement | null) {
  if (!effect) return bold(name);
  const emoji = ELEMENT_EMOJI[effect];
  return `${emoji} ${bold(name)} ${emoji}`;
}

export const data = new SlashCommandBuilder()
  .setName("whois")
  .setDescription("Look up information on a given player.")
  .addStringOption((option) =>
    option
      .setName("player")
      .setDescription(
        "The name or id of the KoL player you're looking up, or a mention of a Discord user.",
      )
      .setRequired(true)
      .setMaxLength(30),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const input = interaction.options.getString("player", true);

  await interaction.deferReply();

  const identification = await identifyPlayer(ctx, input);

  if (typeof identification === "string") {
    await interaction.editReply(identification);
    return;
  }

  const player = await identification[0].fetch();
  let knownPlayer = identification[1];

  if (!player) {
    await interaction.editReply(
      "I was unable to fetch this user's profile, sorry.",
    );
    return;
  }

  const astralSpirit = player.level === 0;

  const fields: APIEmbedField[] = [
    { name: "Class", value: player.kolClass || "Unlisted" },
    { name: "Level", value: astralSpirit ? "∞" : player.level.toString() },
  ];

  const isOnline = await player.isOnline();

  if (!astralSpirit) {
    fields.push({
      name: "Ascensions",
      value:
        player.ascensions > 0
          ? hyperlink(
              player.ascensions.toLocaleString(),
              toSamsaraLink(player.id),
            )
          : "0",
    });

    const commendations = (
      [
        ["⭐", player.goldStars],
        ["🌙", player.silverMoons],
        ["🔘", player.bronzeButtons],
      ] as const
    )
      .filter(([, count]) => count > 0)
      .map(([emoji, count]) => `${emoji} ${count.toLocaleString()}`);

    if (commendations.length > 0) {
      fields.push({
        name: "Commendations",
        value: commendations.join(" • "),
      });
    }

    if (player.favoriteFood)
      fields.push({ name: "Favorite Food", value: player.favoriteFood });
    if (player.favoriteBooze)
      fields.push({ name: "Favorite Booze", value: player.favoriteBooze });

    const lastLogin = (() => {
      if (isOnline) return "Currently online";
      if (!player.lastLogin) return null;
      // We don't want to get more specific than days, but the Discord relative time formatter will say silly things
      // Like "8 hours ago" even if that player is logged in right now
      if (player.lastLogin.getDay() === new Date().getDay()) return "Today";
      if (Date.now() - player.lastLogin.getTime() < 1000 * 60 * 60 * 24)
        return "Yesterday";
      return time(player.lastLogin, "R");
    })();
    if (lastLogin) {
      fields.push({ name: "Last Login", value: lastLogin });
    }

    if (player.createdDate)
      fields.push({
        name: "Account Created",
        value: time(player.createdDate, "R"),
      });

    fields.push({
      name: "Display Case",
      value: player.hasDisplayCase
        ? hyperlink("Browse", toMuseumLink(player.id))
        : italic("none"),
    });

    // Save a database hit if we got here by tracking a claimed Discord account in the first place
    if (knownPlayer === null)
      knownPlayer = await findPlayer(ctx, { playerId: player.id });

    // Show different greenboxen services
    const greenboxes = [
      ["Greenbox", await greenboxClient.getInfo(player)] as const,
      ["Snapshot", await snapshotClient.getInfo(player)] as const,
    ].flatMap(([name, info]) => {
      if (!info) return [];
      return [
        `${hyperlink(name, info.link)} (updated ${time(info.date, "R")})`,
      ];
    });

    fields.push({
      name: "Greenboxes",
      value: greenboxes.join(" / ") || italic("none"),
    });
  }

  if (knownPlayer?.raffleWins?.length) {
    const [first, second] = knownPlayer.raffleWins.reduce<[number, number]>(
      (acc, w) => [
        acc[0] + Number(w.place === 1),
        acc[1] + Number(w.place === 2),
      ],
      [0, 0],
    );
    fields.push({
      name: "Raffle Wins",
      value: `${"🥇".repeat(first)}${"🥈".repeat(second)}`,
    });
  }

  // Use this opportunity to either
  // a) learn about a new player for our database, or
  // b) update player names either from name changes or capitalization changes
  await database.players.upsertPlayerInfo(
    player.id,
    player.name,
    player.createdDate,
  );

  if (knownPlayer?.discordId) {
    fields.push({
      name: "Discord",
      value: formatPlayer(knownPlayer),
    });
  }

  // Avatars can come through as a PNG buffer or a URL, react accordingly
  let avatar = player.avatar;
  const files = [];
  if (avatar.includes("<svg")) {
    files.push(
      new AttachmentBuilder(await renderSvg(avatar)).setName("avatar.png"),
    );
    avatar = "attachment://avatar.png";
  }

  const playerEmbed = createEmbed()
    .setTitle(
      `${decorateName(player.name, player.nameEffect)} (#${player.id})${isOnline ? " 📶" : ""}`,
    )
    .setThumbnail(avatar)
    .addFields(fields);

  try {
    await interaction.editReply({
      content: null,
      embeds: [playerEmbed],
      allowedMentions: { users: [] },
      files,
    });
  } catch (error) {
    await discordClient.alert("Unknown error", interaction, error);
    await interaction.editReply(
      "I was unable to fetch this user, sorry. I might be unable to log in!",
    );
  }
}

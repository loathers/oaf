import {
  ActionRowBuilder,
  blockQuote,
  bold,
  ContextMenuCommandBuilder,
  type ContextMenuCommandInteraction,
  DiscordjsError,
  DiscordjsErrorCodes,
  hyperlink,
  InteractionContextType,
  inlineCode,
  type Message,
  MessageFlags,
  ModalBuilder,
  type ModalSubmitInteraction,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import { ApplicationCommandType } from "discord-api-types/v10";
import type { Context } from "../../context.ts";
import { init } from "./tag.ts";

export const data = new ContextMenuCommandBuilder()
  .setContexts(InteractionContextType.Guild)
  .setName("Tag message")
  .setType(ApplicationCommandType.Message);

async function getExistingTagForMessage(ctx: Context, message: Message<true>) {
  return (
    (await ctx.db.tags.findTagByMessage(
      message.guildId,
      message.channelId,
      message.id,
    )) ?? null
  );
}

export async function execute(
  interaction: ContextMenuCommandInteraction,
  ctx: Context,
) {
  if (!interaction.isMessageContextMenuCommand())
    throw new Error(
      "Somehow you're trying to tag something that isn't a message",
    );

  if (!interaction.inCachedGuild()) {
    throw new Error("This can only be done in guild");
  }

  const roleToCompare = await interaction.guild.roles.fetch(
    ctx.config.EXTENDED_TEAM_ROLE_ID,
  );

  if (!roleToCompare) {
    throw new Error("Comparison role does not exist for tagging permissions");
  }

  const highestRole = interaction.member.roles.highest;
  const canPost = interaction.guild.roles.comparePositions(
    highestRole,
    roleToCompare,
  );

  if (canPost < 0) {
    await interaction.reply({
      flags: [MessageFlags.Ephemeral],
      content:
        'This is only available for members with the role "Extended Team" or higher',
    });
    return;
  }

  const customId = `messageTagger-${interaction.targetId}`;

  const existing = await getExistingTagForMessage(
    ctx,
    interaction.targetMessage,
  );

  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle("Tag message");

  const tagName = new ActionRowBuilder<TextInputBuilder>().addComponents(
    new TextInputBuilder()
      .setCustomId("messageTaggerTag")
      .setLabel("Pick a short tag for this message")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setValue(existing?.tag ?? ""),
  );

  const reason = new ActionRowBuilder<TextInputBuilder>().addComponents(
    new TextInputBuilder()
      .setCustomId("messageTaggerReason")
      .setLabel("Context")
      .setPlaceholder("In case it isn't obvious many years from now")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(false)
      .setValue(existing?.reason ?? ""),
  );

  modal.addComponents(tagName, reason);

  await interaction.showModal(modal);

  try {
    const submit = await interaction.awaitModalSubmit({
      filter: (i) => i.customId === customId,
      time: 120_000, // 2 minutes should be fine?
    });

    await handleModal(ctx, interaction.targetMessage, submit);
  } catch (error) {
    if (
      error instanceof DiscordjsError &&
      error.code === DiscordjsErrorCodes.InteractionCollectorError
    ) {
      // User never botherd filling in modal which is not a problem
      return;
    }

    throw error;
  }
}

async function handleModal(
  ctx: Context,
  targetMessage: Message<true>,
  interaction: ModalSubmitInteraction,
) {
  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
  const tag = interaction.fields
    .getTextInputValue("messageTaggerTag")
    .toLowerCase();
  const reason = interaction.fields.getTextInputValue("messageTaggerReason");

  const existing = await getExistingTagForMessage(ctx, targetMessage);

  // A special tag name can be used to delete existing tags
  if (tag === "!delete") {
    if (!existing) {
      await interaction.editReply("This message hasn't got an existing tag");
      return;
    }

    await ctx.db.tags.deleteTag(existing.tag);
    await interaction.editReply(
      `Tag removed from the message that was previously tagged with ${bold(
        existing.tag,
      )}`,
    );
    return;
  }

  // Tag names are unique, error out if in use by another message
  const retagging = existing?.tag !== tag;
  if (retagging && (await ctx.db.tags.findTagByName(tag))) {
    const reasonQuote = reason
      ? ` To save you having to retype, your reason was\n${blockQuote(reason)}`
      : "";
    await interaction.editReply(
      `Tag ${bold(
        tag,
      )} is already in use, so you'll have to try again.${reasonQuote}`,
    );
    return;
  }

  await ctx.db.tags.replaceTag(existing?.tag ?? null, {
    tag,
    reason,
    messageId: targetMessage.id,
    channelId: targetMessage.channelId,
    guildId: targetMessage.guildId,
    createdBy: interaction.user.id,
  });

  // Update cache
  await init(ctx);

  const verb =
    existing && retagging ? `retagged from ${bold(existing.tag)} to` : "tagged";

  await interaction.editReply(
    `A ${hyperlink("message", targetMessage.url)} has been ${verb} ${bold(
      tag,
    )}. From now on, running ${inlineCode(
      `/tag ${tag}`,
    )} will drop a link to this message!`,
  );

  return;
}

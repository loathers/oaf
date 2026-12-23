import {
  type AutocompleteInteraction,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  ContextMenuCommandBuilder,
  type ContextMenuCommandInteraction,
  DiscordAPIError,
  Events,
  type Interaction,
  MessageFlags,
  RESTJSONErrorCodes,
  type RepliableInteraction,
  type SlashCommandBuilder,
} from "discord.js";
import { AuthError, RolloverError } from "kol.js";

import type { Context } from "../context.ts";
import {
  handleIgnoreButton,
  IGNORE_BUTTON_PREFIX,
} from "../features/crowdsource.ts";
import { COMMANDS } from "./index.ts";

type SlashCommand = {
  data: Pick<SlashCommandBuilder, "name" | "toJSON">;
  execute: (
    interaction: ChatInputCommandInteraction,
    ctx: Context,
  ) => Promise<unknown>;
  autocomplete?: (
    interaction: AutocompleteInteraction,
    ctx: Context,
  ) => Promise<unknown>;
  init?: (ctx: Context) => unknown;
};

type ContextMenuCommand = {
  data: ContextMenuCommandBuilder;
  execute: (
    interaction: ContextMenuCommandInteraction,
    ctx: Context,
  ) => Promise<unknown>;
  init?: (ctx: Context) => unknown;
};

export type CommandHandler = SlashCommand | ContextMenuCommand;

function isContextMenuCommand(
  command: CommandHandler,
): command is ContextMenuCommand {
  return command.data instanceof ContextMenuCommandBuilder;
}

function executeCommand(
  command: CommandHandler,
  interaction: Interaction,
  ctx: Context,
) {
  if (isContextMenuCommand(command)) {
    if (interaction.isContextMenuCommand()) {
      return command.execute(interaction, ctx);
    }
  } else if (interaction.isChatInputCommand()) {
    return command.execute(interaction, ctx);
  }
  throw new Error(`/${command.data.name} cannot handle this interaction`);
}

function describeCommandError(error: unknown): {
  reply: string;
  alert: boolean;
  ephemeral: boolean;
} {
  if (error instanceof RolloverError) {
    return {
      reply:
        "Kingdom of Loathing is currently down for its daily rollover (maintenance). This usually takes 3-10 minutes, please try again shortly!",
      alert: false,
      ephemeral: true,
    };
  }

  if (error instanceof AuthError) {
    return {
      reply:
        "I was unable to log in to Kingdom of Loathing. This might be a temporary issue, please try again shortly!",
      alert: true,
      ephemeral: false,
    };
  }

  return {
    reply:
      "OAF recovered from a crash trying to process that command. This has been logged, but poke in #mafia-and-scripting if it keeps happening.",
    alert: true,
    ephemeral: false,
  };
}

const COMMANDS_BY_NAME = new Map(COMMANDS.map((c) => [c.data.name, c]));

async function replyWithError(
  interaction: RepliableInteraction,
  error: unknown,
  ctx: Context,
) {
  const message = describeCommandError(error);
  if (message.alert) {
    await ctx.discord.alert("Recovered from a crash", interaction, error);
  }
  if (interaction.deferred) {
    await interaction.editReply(message.reply);
  } else if (interaction.replied) {
    await interaction.followUp(message.reply);
  } else {
    await interaction.reply({
      content: message.reply,
      ...(message.ephemeral ? { flags: [MessageFlags.Ephemeral] } : {}),
    });
  }
}

const BUTTONS: [
  prefix: string,
  handler: (interaction: ButtonInteraction, ctx: Context) => Promise<void>,
][] = [[IGNORE_BUTTON_PREFIX, handleIgnoreButton]];

export async function handleInteraction(
  interaction: Interaction,
  ctx: Context,
) {
  if (interaction.isButton()) {
    const handler = BUTTONS.find(([prefix]) =>
      interaction.customId.startsWith(prefix),
    )?.[1];
    if (!handler) return;
    try {
      await handler(interaction, ctx);
    } catch (error) {
      await replyWithError(interaction, error, ctx);
    }
    return;
  }

  if ("commandName" in interaction) {
    const command = COMMANDS_BY_NAME.get(interaction.commandName);

    if (!command) {
      await ctx.discord.alert(
        `No command matching ${interaction.commandName} found`,
        interaction,
      );
      if (interaction.isRepliable()) {
        await interaction.reply(
          `Command not recognised. Something has gone wrong here.`,
        );
      }
      return;
    }

    if (
      interaction.isChatInputCommand() ||
      interaction.isContextMenuCommand()
    ) {
      try {
        await executeCommand(command, interaction, ctx);
      } catch (error) {
        await replyWithError(interaction, error, ctx);
      }
      return;
    }

    if (interaction.isAutocomplete()) {
      try {
        if (!isContextMenuCommand(command)) {
          await command.autocomplete?.(interaction, ctx);
        }
      } catch (error) {
        // "Unknown interaction" errors are expected during autocomplete when
        // the user types faster than we can respond or moves on
        if (
          error instanceof DiscordAPIError &&
          error.code === RESTJSONErrorCodes.UnknownInteraction
        ) {
          return;
        }
        await ctx.discord.alert(
          "Encountered error during autocomplete",
          interaction,
          error,
        );
      }
      return;
    }

    return;
  }
}

export async function initCommands(ctx: Context) {
  ctx.discord.on(Events.InteractionCreate, (interaction) => {
    void handleInteraction(interaction, ctx);
  });

  for (const command of COMMANDS) {
    try {
      await command.init?.(ctx);
    } catch (error) {
      console.error(`Init failed for /${command.data.name}:`, error);
    }
  }

  await ctx.discord.registerApplicationCommands(
    COMMANDS.map((c) => c.data.toJSON()),
  );
  console.log(`Loaded ${COMMANDS.length} commands`);
}

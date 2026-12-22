import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  ContextMenuCommandBuilder,
  type ContextMenuCommandInteraction,
  DiscordAPIError,
  Events,
  type Interaction,
  MessageFlags,
  RESTJSONErrorCodes,
  type SlashCommandBuilder,
} from "discord.js";
import { AuthError, RolloverError } from "kol.js";

import { discordClient } from "../clients/discord.js";
import { COMMANDS } from "./index.js";

type SlashCommand = {
  data: Pick<SlashCommandBuilder, "name" | "toJSON">;
  execute: (interaction: ChatInputCommandInteraction) => Promise<unknown>;
  autocomplete?: (interaction: AutocompleteInteraction) => Promise<unknown>;
  init?: () => unknown;
};

type ContextMenuCommand = {
  data: ContextMenuCommandBuilder;
  execute: (interaction: ContextMenuCommandInteraction) => Promise<unknown>;
  init?: () => unknown;
};

export type CommandHandler = SlashCommand | ContextMenuCommand;

function isContextMenuCommand(
  command: CommandHandler,
): command is ContextMenuCommand {
  return command.data instanceof ContextMenuCommandBuilder;
}

function executeCommand(command: CommandHandler, interaction: Interaction) {
  if (isContextMenuCommand(command)) {
    if (interaction.isContextMenuCommand()) return command.execute(interaction);
  } else if (interaction.isChatInputCommand()) {
    return command.execute(interaction);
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

export async function handleInteraction(interaction: Interaction) {
  if ("commandName" in interaction) {
    const command = COMMANDS_BY_NAME.get(interaction.commandName);

    if (!command) {
      await discordClient.alert(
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
        await executeCommand(command, interaction);
      } catch (error) {
        const message = describeCommandError(error);
        if (message.alert) {
          await discordClient.alert(
            "Recovered from a crash",
            interaction,
            error,
          );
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
      return;
    }

    if (interaction.isAutocomplete()) {
      try {
        if (!isContextMenuCommand(command)) {
          await command.autocomplete?.(interaction);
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
        await discordClient.alert(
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

export async function initCommands() {
  for (const command of COMMANDS) {
    try {
      await command.init?.();
    } catch (error) {
      console.error(`Init failed for /${command.data.name}:`, error);
    }
  }

  discordClient.on(Events.InteractionCreate, (interaction) => {
    void handleInteraction(interaction);
  });

  await discordClient.registerApplicationCommands(
    COMMANDS.map((c) => c.data.toJSON()),
  );
  console.log(`Loaded ${COMMANDS.length} commands`);
}

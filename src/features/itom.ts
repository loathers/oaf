import {
  DiscordAPIError,
  Events,
  type Message,
  RESTJSONErrorCodes,
} from "discord.js";
import unidecode from "unidecode";
import type { Context } from "../context.ts";
import { getRandom, lowercaseLeadingLetter } from "../utils/general.ts";

const ITOM_MATCHER = /(?:\W|^)(ito(m|y)s?)(?:[^a-z]|$)/i;

const joiners = [
  "Also",
  "And by the way",
  "Unrelatedly",
  "Relatedly",
  "In addition",
  "Plus",
];

async function onMessage(ctx: Context, message: Message) {
  if (message.author.bot) return;
  if (!message.channel.isSendable()) return;
  const member = message.member;
  if (!member) return;

  const replies: string[] = [];

  const content = unidecode(message.content).trim().toLowerCase();

  if (content.match(ITOM_MATCHER)) {
    try {
      await message.react("<:minusone:748016030357520464>");
    } catch (error) {
      if (!(error instanceof DiscordAPIError)) throw error;
      if (error.code !== RESTJSONErrorCodes.ReactionWasBlocked) {
        return void (await ctx.discord.alert(
          `Tried to :minusone: a message containing the forbidden string by ${message.author.toString()}; received error ${error}.`,
        ));
      }

      replies.push(
        `How ${getRandom(["embarrassing", "gauche", "passé", "foolhardy"])}! It's actually spelled "iotm."`,
      );
    }
  }

  if (content.includes("you can buy")) {
    if (content.includes("you can buy a salad glove")) {
      replies.push("You can buy an iPod.");
    } else {
      replies.push(`You can buy a salad glove${getRandom(["!", "?"])}`);
    }
  }

  if (replies.length) {
    return void (await message.reply(
      replies
        .map((str, index) => (index ? lowercaseLeadingLetter(str) : str))
        .join(` ${getRandom(joiners)}, `),
    ));
  }
}

export function init(ctx: Context) {
  ctx.discord.on(
    Events.MessageCreate,
    (message) => void onMessage(ctx, message),
  );
}

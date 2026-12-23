import {
  type Attachment,
  ChannelType,
  DiscordAPIError,
  EmbedBuilder,
  Events,
  type Guild,
  type GuildBasedChannel,
  type GuildTextBasedChannel,
  hyperlink,
  type Message,
  type MessageCreateOptions,
  type MessageReaction,
  MessageReferenceType,
  type MessageSnapshot,
  type OmitPartialGroupDMChannel,
  type PartialMessage,
  type PartialMessageReaction,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  type Sticker,
} from "discord.js";

import type { StarboardMessage } from "../clients/database/types.ts";
import type { Context } from "../context.ts";
import { isAtLeastRole } from "../utils/discord.ts";

// Reactions are matched by emoji name rather than snowflake so the feature
// survives the emoji being deleted and re-uploaded.
const PLUS_ONE = "plusone";
const PLUS_FOUR = "plus_four";
const VOTE_EMOJIS = [PLUS_ONE, PLUS_FOUR];
const MINUS_ONE = "minusone";

// Messages older than this can't newly reach the starboard, so nobody can
// necro-react their way in. Unstarring an old message is still allowed.
const MAX_MESSAGE_AGE = 30 * 24 * 60 * 60 * 1000;

const DESCRIPTION_LIMIT = 4000;
const FIELD_LIMIT = 1024;
const REPLY_PREVIEW_LIMIT = 100;

// Discord's attachment URLs are signed and expire, so we re-upload images we
// want to keep. Anything bigger than the default upload limit stays a link.
export const MAX_REUPLOAD_SIZE = 8 * 1024 * 1024;

export function parseExcludedChannelIds(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0),
  );
}

export function truncate(text: string, max: number) {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

type Voter = {
  id: string;
  bot: boolean;
};

const JUMP_LINK =
  /https:\/\/(?:\w+\.)?discord(?:app)?\.com\/channels\/(\w+)\/(\w+)\/(\w+)/g;

function linkCandidates({
  content,
  embeds,
  components,
}: Pick<Message, "content" | "embeds" | "components">) {
  const buttonUrls = components.flatMap((row) =>
    "components" in row
      ? row.components.flatMap((c) => ("url" in c && c.url ? [c.url] : []))
      : [],
  );
  return [
    ...buttonUrls,
    content,
    ...embeds.flatMap((embed) => [
      embed.url ?? "",
      ...embed.fields.map((field) => field.value),
      embed.description ?? "",
    ]),
  ];
}

export function findJumpLink(
  post: Pick<Message, "content" | "embeds" | "components">,
  ourGuildId: string,
) {
  for (const text of linkCandidates(post)) {
    for (const [, guildId, channelId, messageId] of text.matchAll(JUMP_LINK)) {
      if (guildId !== ourGuildId) continue;
      return { sourceChannelId: channelId, sourceMessageId: messageId };
    }
  }
  return null;
}

export function countStars(voters: Voter[], authorId: string) {
  const counted = new Set(
    voters.filter((v) => !v.bot && v.id !== authorId).map((v) => v.id),
  );
  return counted.size;
}

type StarboardAction = "post" | "edit" | "replace" | "delete" | "nothing";

export type ExistingStarboardMessage = Pick<
  StarboardMessage,
  "starboardMessageId" | "score" | "suppressed" | "adopted"
>;

export function decideAction({
  score,
  threshold,
  vetoed,
  existing,
}: {
  score: number;
  threshold: number;
  vetoed: boolean;
  existing: ExistingStarboardMessage | undefined;
}): StarboardAction {
  if (existing?.suppressed) return "nothing";

  const posted = existing?.starboardMessageId ?? null;

  if (vetoed || score < threshold) {
    return posted ? "delete" : "nothing";
  }

  if (!posted) return "post";
  if (existing?.adopted) return "replace";

  return score === existing?.score ? "nothing" : "edit";
}

export type StarboardAttachment = {
  name: string;
  url: string;
  size: number;
  contentType: string | null;
};

export type StarboardSource = {
  url: string;
  authorName: string;
  authorAvatarUrl: string;
  content: string;
  createdAt: Date;
  attachments: StarboardAttachment[];
  embedImageUrl: string | null;
  stickerName: string | null;
  stickerUrl: string | null;
  replyPreview: { authorName: string; content: string; url: string } | null;
  forwarded: boolean;
};

type StarboardRender = {
  score: number;
  content: string;
  author: { name: string; iconURL: string };
  description: string;
  timestamp: Date;
  imageUrl: string | null;
  // The filename to re-upload imageUrl under, when we want the post to own a
  // copy rather than link one that will expire.
  reuploadName: string | null;
  fields: { name: string; value: string }[];
};

function describeReply(source: StarboardSource) {
  if (!source.replyPreview) return null;
  const { authorName, content, url } = source.replyPreview;
  const preview = truncate(content.replaceAll("\n", " "), REPLY_PREVIEW_LIMIT);
  return `> ${hyperlink(`replying to ${authorName}`, url)}: ${preview}`;
}

function pickImage(source: StarboardSource) {
  const image = source.attachments.find((a) =>
    a.contentType?.startsWith("image/"),
  );

  if (image) {
    return {
      imageUrl: image.url,
      reuploadName: image.size <= MAX_REUPLOAD_SIZE ? image.name : null,
      remaining: source.attachments.filter((a) => a !== image),
    };
  }

  return {
    imageUrl: source.embedImageUrl ?? source.stickerUrl,
    reuploadName: null,
    remaining: source.attachments,
  };
}

function describeAttachments(attachments: StarboardAttachment[]) {
  if (attachments.length === 0) return [];

  return [
    {
      name: "Attachments",
      value: truncate(
        attachments.map((a) => hyperlink(a.name, a.url)).join("\n"),
        FIELD_LIMIT,
      ),
    },
  ];
}

export function hasRenderableContent(source: StarboardSource) {
  return Boolean(
    source.content ||
      source.attachments.length > 0 ||
      source.embedImageUrl ||
      source.stickerName,
  );
}

export function describeCountLine(emoji: string, score: number, url: string) {
  // The bare URL is deliberate: Discord unfurls a message link into a
  // channel-name chip, which doubles as the jump link
  return `${emoji} **${score}** | ${url}`;
}

export function describeStarboardPost(
  source: StarboardSource,
  { emoji, score }: { emoji: string; score: number },
): StarboardRender {
  const lines: string[] = [];

  const reply = describeReply(source);
  if (reply) lines.push(reply);
  if (source.forwarded) lines.push("*Forwarded:*");
  if (source.content) lines.push(source.content);
  if (source.stickerName) lines.push(`*Sticker: ${source.stickerName}*`);

  const image = pickImage(source);

  return {
    score,
    content: describeCountLine(emoji, score, source.url),
    author: { name: source.authorName, iconURL: source.authorAvatarUrl },
    description: truncate(lines.join("\n"), DESCRIPTION_LIMIT),
    timestamp: source.createdAt,
    imageUrl: image.imageUrl,
    reuploadName: image.reuploadName,
    fields: describeAttachments(image.remaining),
  };
}

const FALLBACK_EMOJI = "⭐";

const MISSING_ACCESS_CODES = [
  RESTJSONErrorCodes.MissingAccess,
  RESTJSONErrorCodes.MissingPermissions,
  RESTJSONErrorCodes.CannotExecuteActionOnThisChannelType,
];

let excludedChannelIds = new Set<string>();
let starboardChannel: GuildTextBasedChannel | null = null;

// One alert per channel per process, so being locked out of a busy channel
// can't flood #alerts
const alertedChannelIds = new Set<string>();

function isDiscordError(error: unknown, code: number) {
  return error instanceof DiscordAPIError && error.code === code;
}

function isMissingAccess(error: unknown) {
  return MISSING_ACCESS_CODES.some((code) => isDiscordError(error, code));
}

async function alertOncePerChannel(
  ctx: Context,
  channelId: string,
  error: unknown,
) {
  if (alertedChannelIds.has(channelId)) return;
  alertedChannelIds.add(channelId);
  await ctx.discord.alert(
    `Starboard: missing access to channel ${channelId}`,
    undefined,
    error,
  );
}

function isRelevantEmoji(name: string | null) {
  const lowered = name?.toLowerCase();
  return lowered === MINUS_ONE || VOTE_EMOJIS.some((name) => name === lowered);
}

// Threads inherit their parent's eligibility, otherwise excluding a channel is
// trivially bypassed by starting a thread in it.
function getGoverningChannel(channel: GuildBasedChannel) {
  if (channel.isThread()) return channel.parent ?? channel;
  return channel;
}

function isPubliclyVisible(channel: GuildBasedChannel, guild: Guild) {
  return Boolean(
    channel
      .permissionsFor(guild.roles.everyone)
      ?.has(PermissionFlagsBits.ViewChannel),
  );
}

function isEligibleChannel(
  ctx: Context,
  channel: GuildBasedChannel,
  guild: Guild,
) {
  if (channel.type === ChannelType.PrivateThread) return false;

  const governing = getGoverningChannel(channel);

  // Governing rather than the channel itself, so threads people start off a
  // starboard post don't get mirrored back into it
  if (governing.id === ctx.config.STARBOARD_CHANNEL_ID) return false;
  if (excludedChannelIds.has(channel.id)) return false;
  if (excludedChannelIds.has(governing.id)) return false;
  if (!isPubliclyVisible(governing, guild)) return false;
  if ("nsfw" in governing && governing.nsfw) return false;

  return true;
}

function toStarboardAttachment(attachment: Attachment): StarboardAttachment {
  return {
    name: attachment.name,
    url: attachment.url,
    size: attachment.size,
    contentType: attachment.contentType,
  };
}

async function describeReplyPreview(message: Message) {
  if (message.reference?.type !== MessageReferenceType.Default) return null;

  try {
    const parent = await message.fetchReference();
    return {
      authorName: parent.member?.displayName ?? parent.author.username,
      content: parent.content,
      url: parent.url,
    };
  } catch {
    return null;
  }
}

// A forward carries no content of its own - everything visible lives in the
// snapshot.
function getSnapshot(message: Message): MessageSnapshot | null {
  if (message.reference?.type !== MessageReferenceType.Forward) return null;
  return message.messageSnapshots.first() ?? null;
}

async function toStarboardSource(message: Message): Promise<StarboardSource> {
  const snapshot = getSnapshot(message);
  const body = snapshot ?? message;

  const attachments = [...body.attachments.values()].map(toStarboardAttachment);
  const sticker: Sticker | undefined = body.stickers.first();
  const [embed] = body.embeds;

  return {
    url: message.url,
    authorName: message.member?.displayName ?? message.author.username,
    authorAvatarUrl:
      message.member?.displayAvatarURL() ?? message.author.displayAvatarURL(),
    content: body.content ?? "",
    createdAt: message.createdAt,
    attachments,
    embedImageUrl: embed?.image?.url ?? embed?.thumbnail?.url ?? null,
    stickerName: sticker?.name ?? null,
    stickerUrl: sticker?.url ?? null,
    replyPreview: await describeReplyPreview(message),
    forwarded: snapshot !== null,
  };
}

// Deliberately not createEmbed() - that appends the standard contribute
// footer, and a mirrored post should look like the message it mirrors.
function toEmbed(render: StarboardRender, imageUrl: string | null) {
  const embed = new EmbedBuilder()
    .setColor(0xffd700)
    .setAuthor(render.author)
    .setDescription(render.description || null)
    .setTimestamp(render.timestamp);

  if (imageUrl) embed.setImage(imageUrl);
  if (render.fields.length > 0) embed.addFields(render.fields);

  return embed;
}

function toMessageOptions(render: StarboardRender): MessageCreateOptions {
  const { imageUrl, reuploadName } = render;

  return {
    content: render.content,
    embeds: [
      toEmbed(render, reuploadName ? `attachment://${reuploadName}` : imageUrl),
    ],
    ...(reuploadName && imageUrl
      ? { files: [{ attachment: imageUrl, name: reuploadName }] }
      : {}),
    allowedMentions: { parse: [] },
  };
}

async function fetchAllReactors(reaction: MessageReaction) {
  const voters: Voter[] = [];
  let after: string | undefined;

  for (;;) {
    const page = await reaction.users.fetch({ limit: 100, after });
    for (const user of page.values()) {
      voters.push({ id: user.id, bot: user.bot });
    }
    if (page.size < 100) return voters;
    after = page.lastKey();
  }
}

// reaction.count can't be trusted: it is null on partials, and _patch only ever
// fills it in when unset, so a cached count drifts across missed events. The
// reactor list is authoritative, and we need it anyway to drop bots and the
// author's own star.
async function collectVoters(message: Message, emojiNames: string[]) {
  // Several entries can share a name if the emoji was re-uploaded, or if
  // someone reacted with a same-named emoji from another guild
  const reactions = [...message.reactions.cache.values()].filter((reaction) =>
    emojiNames.some((n) => n === reaction.emoji.name?.toLowerCase()),
  );

  const voters = await Promise.all(reactions.map(fetchAllReactors));
  return voters.flat().filter((voter) => !voter.bot);
}

async function isVetoed(ctx: Context, message: Message, guild: Guild) {
  for (const detractor of await collectVoters(message, [MINUS_ONE])) {
    if (
      await isAtLeastRole(guild, detractor.id, ctx.config.EXTENDED_TEAM_ROLE_ID)
    ) {
      return true;
    }
  }

  return false;
}

function getEmoji(guild: Guild) {
  return (
    guild.emojis.cache
      .find((e) => e.name?.toLowerCase() === PLUS_ONE)
      ?.toString() ?? FALLBACK_EMOJI
  );
}

const ownDeletions = new Set<string>();

async function deleteStarboardPost(starboardMessageId: string) {
  if (!starboardChannel) return;

  ownDeletions.add(starboardMessageId);
  try {
    await starboardChannel.messages.delete(starboardMessageId);
  } catch (error) {
    ownDeletions.delete(starboardMessageId);
    if (!isDiscordError(error, RESTJSONErrorCodes.UnknownMessage)) throw error;
  }
}

async function removeStarboardPost(
  ctx: Context,
  sourceMessageId: string,
  starboardMessageId: string,
) {
  await ctx.db.starboard.releaseStarboardMessage(sourceMessageId);
  await deleteStarboardPost(starboardMessageId);
}

async function post(ctx: Context, message: Message, render: StarboardRender) {
  if (!starboardChannel) return;

  const claimed = await ctx.db.starboard.claimStarboardMessage({
    sourceMessageId: message.id,
    sourceChannelId: message.channelId,
  });

  if (!claimed) return;

  const sent = await send(starboardChannel, render);

  try {
    // The row going missing means the source was deleted while we were
    // sending, so the post mirrors something that isn't there any more
    const recorded = await ctx.db.starboard.setStarboardPost(
      message.id,
      sent.id,
      render.score,
    );
    if (!recorded) await deleteStarboardPost(sent.id);
  } catch (error) {
    // Nothing records the post, so hand the claim back and take the post down
    // rather than strand it where no later evaluation can reach it
    await removeStarboardPost(ctx, message.id, sent.id);
    throw error;
  }
}

async function send(channel: GuildTextBasedChannel, render: StarboardRender) {
  try {
    return await channel.send(toMessageOptions(render));
  } catch (error) {
    if (!render.reuploadName) throw error;
    // Re-uploading the image failed, so hotlink it instead and accept that the
    // signed URL will eventually expire
    return await channel.send(
      toMessageOptions({ ...render, reuploadName: null }),
    );
  }
}

async function edit(
  ctx: Context,
  sourceMessageId: string,
  starboardMessageId: string,
  content: string,
  score: number,
) {
  if (!starboardChannel) return;

  try {
    await starboardChannel.messages.edit(starboardMessageId, { content });
    await ctx.db.starboard.setStarboardScore(sourceMessageId, score);
  } catch (error) {
    if (!isDiscordError(error, RESTJSONErrorCodes.UnknownMessage)) throw error;
    await ctx.db.starboard.suppressStarboardMessage(sourceMessageId);
  }
}

async function createStarboardPost(
  ctx: Context,
  message: Message,
  guild: Guild,
  score: number,
  replacing = false,
) {
  if (!replacing && Date.now() - message.createdTimestamp > MAX_MESSAGE_AGE) {
    return;
  }

  const source = await toStarboardSource(message);
  if (!hasRenderableContent(source)) return;

  await post(
    ctx,
    message,
    describeStarboardPost(source, { emoji: getEmoji(guild), score }),
  );
}

async function evaluateMessage(
  ctx: Context,
  channel: GuildTextBasedChannel,
  id: string,
) {
  const guild = channel.guild;

  // Read first: a suppressed message can never be posted again, and the ones
  // adopted from the previous starboard bot are exactly the popular messages
  // that keep attracting reactions
  const existing = await ctx.db.starboard.findStarboardMessage(id);
  if (existing?.suppressed) return;

  const message = await channel.messages.fetch({ message: id, force: true });
  if (message.system) return;

  const threshold = ctx.config.STARBOARD_THRESHOLD;
  const score = countStars(
    await collectVoters(message, VOTE_EMOJIS),
    message.author.id,
  );

  // Below the threshold the outcome is the same either way, so don't pay for
  // the detractor list and a member lookup each
  const vetoed =
    score >= threshold ? await isVetoed(ctx, message, guild) : false;

  switch (decideAction({ score, threshold, vetoed, existing })) {
    case "post":
      await createStarboardPost(ctx, message, guild, score);
      return;

    // Only the count can have changed - a starred message's content is
    // deliberately never refreshed - so patch that and leave the embed be
    case "edit":
      if (existing?.starboardMessageId) {
        await edit(
          ctx,
          id,
          existing.starboardMessageId,
          describeCountLine(getEmoji(guild), score, message.url),
          score,
        );
      }
      return;

    case "replace":
      if (existing?.starboardMessageId) {
        await removeStarboardPost(ctx, id, existing.starboardMessageId);
        await createStarboardPost(ctx, message, guild, score, true);
      }
      return;

    case "delete":
      if (existing?.starboardMessageId) {
        await removeStarboardPost(ctx, id, existing.starboardMessageId);
      }
      return;

    case "nothing":
      return;
  }
}

async function evaluate(ctx: Context, channelId: string, messageId: string) {
  try {
    const guild = ctx.discord.guild;
    if (!guild) return;

    const channel = await guild.channels.fetch(channelId);
    if (!channel?.isTextBased()) return;

    if (!isEligibleChannel(ctx, channel, guild)) return;

    await evaluateMessage(ctx, channel, messageId);
  } catch (error) {
    if (isDiscordError(error, RESTJSONErrorCodes.UnknownMessage)) {
      await cleanUpDeletedSource(ctx, messageId);
      return;
    }

    if (isMissingAccess(error)) {
      await alertOncePerChannel(ctx, channelId, error);
      return;
    }

    await ctx.discord.alert(
      `Starboard: failed to evaluate message ${messageId}`,
      undefined,
      error,
    );
  }
}

// A reaction event always carries the message's id, channel and guild, even
// when the message itself is a partial, and evaluate re-fetches the message
// anyway - so there is nothing here worth resolving the partial for.
export async function onReactionChange(
  ctx: Context,
  reaction: MessageReaction | PartialMessageReaction,
) {
  if (!isRelevantEmoji(reaction.emoji.name)) return;

  const { message } = reaction;
  if (message.guildId !== ctx.config.GUILD_ID) return;

  await evaluate(ctx, message.channelId, message.id);
}

export async function onReactionsCleared(
  ctx: Context,
  message: OmitPartialGroupDMChannel<Message | PartialMessage>,
) {
  if (message.guildId !== ctx.config.GUILD_ID) return;
  await evaluate(ctx, message.channelId, message.id);
}

async function cleanUpDeletedSource(ctx: Context, messageId: string) {
  const starboardMessageId =
    await ctx.db.starboard.deleteStarboardMessage(messageId);
  if (starboardMessageId) await deleteStarboardPost(starboardMessageId);
}

export async function onMessageDelete(
  ctx: Context,
  message: OmitPartialGroupDMChannel<Message | PartialMessage>,
) {
  try {
    if (message.channelId === ctx.config.STARBOARD_CHANNEL_ID) {
      if (ownDeletions.delete(message.id)) return;
      const row = await ctx.db.starboard.findStarboardMessageByPostId(
        message.id,
      );
      if (row) {
        await ctx.db.starboard.suppressStarboardMessage(row.sourceMessageId);
      }
      return;
    }

    await cleanUpDeletedSource(ctx, message.id);
  } catch (error) {
    await ctx.discord.alert(
      `Starboard: failed to handle the deletion of ${message.id}`,
      undefined,
      error,
    );
  }
}

async function resolveStarboardChannel(ctx: Context) {
  if (!ctx.config.STARBOARD_CHANNEL_ID) return;

  const guild = ctx.discord.guild;
  if (!guild) return;

  let channel: GuildBasedChannel | null = null;
  try {
    channel = await guild.channels.fetch(ctx.config.STARBOARD_CHANNEL_ID);
  } catch {
    // Reported below alongside a misconfigured channel
  }

  if (!channel?.isTextBased() || !channel.isSendable()) {
    await ctx.discord.alert(
      "Starboard: channel not found or not sendable, feature is inert",
    );
    return;
  }

  starboardChannel = channel;

  try {
    await adoptPreviousStarboard(ctx, channel);
  } catch (error) {
    await ctx.discord.alert(
      "Starboard: failed to adopt the previous starboard's posts",
      undefined,
      error,
    );
  }
}

async function adoptPreviousStarboard(
  ctx: Context,
  channel: GuildTextBasedChannel,
) {
  let before: string | undefined;

  for (;;) {
    const page = await channel.messages.fetch({ limit: 100, before });
    const adopted = [...page.values()]
      .filter((post) => post.author.id !== ctx.discord.user?.id)
      .flatMap((post) => {
        const link = findJumpLink(post, ctx.config.GUILD_ID);
        return link ? [{ ...link, starboardMessageId: post.id }] : [];
      });
    await ctx.db.starboard.adoptStarboardMessages(adopted);

    if (page.size < 100) return;
    before = page.lastKey();
  }
}

export async function init(ctx: Context) {
  if (!ctx.config.STARBOARD_CHANNEL_ID) return;

  excludedChannelIds = parseExcludedChannelIds(
    ctx.config.STARBOARD_EXCLUDED_CHANNEL_IDS,
  );
  ownDeletions.clear();

  ctx.discord.on(
    Events.MessageReactionAdd,
    (reaction) => void onReactionChange(ctx, reaction),
  );
  ctx.discord.on(
    Events.MessageReactionRemove,
    (reaction) => void onReactionChange(ctx, reaction),
  );
  ctx.discord.on(
    Events.MessageReactionRemoveEmoji,
    (reaction) => void onReactionChange(ctx, reaction),
  );
  ctx.discord.on(
    Events.MessageReactionRemoveAll,
    (message) => void onReactionsCleared(ctx, message),
  );
  ctx.discord.on(
    Events.MessageDelete,
    (message) => void onMessageDelete(ctx, message),
  );
  // Serialised rather than fanned out: a 100-message purge firing 100 queries
  // at once would just queue behind the connection pool
  ctx.discord.on(Events.MessageBulkDelete, (messages) => {
    void (async () => {
      for (const message of messages.values()) {
        await onMessageDelete(ctx, message);
      }
    })();
  });

  // Features start once the client is ready, so the channel can be resolved
  // straight away. Adopting the old posts pages the whole channel, so don't
  // hold up the other features on it.
  void resolveStarboardChannel(ctx);
}

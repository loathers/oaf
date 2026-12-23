import { discordClient } from "./clients/discord.ts";
import { kolClient } from "./clients/kol.ts";
import { Scheduler } from "./utils/scheduler.ts";

export const scheduler = new Scheduler({
  alert: (content, interaction, error) =>
    discordClient.alert(content, interaction, error),
  isRollover: () => kolClient.isRollover(),
});

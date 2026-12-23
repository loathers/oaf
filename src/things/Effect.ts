import {
  type Effect as DolEffect,
  EffectQuality,
  getModifier,
} from "data-of-loathing";
import { bold } from "discord.js";

import { cached } from "../utils/cached.ts";
import { Thing, type ThingKol } from "./Thing.ts";

export type PizzaData = {
  letters: string;
  options: number;
};

export class Effect extends Thing<DolEffect> {
  readonly hookah: boolean;
  pizza?: PizzaData;

  static is(thing?: Thing | null): thing is Effect {
    return !!thing && thing instanceof Effect;
  }

  #kol: ThingKol;

  constructor(effect: DolEffect, kol: ThingKol) {
    super(effect, effect.image);
    this.#kol = kol;
    this.hookah =
      !getModifier(effect, "Avatar") &&
      !effect.nohookah &&
      effect.quality !== EffectQuality.Bad;
  }

  get modifiers() {
    return this.dol.modifiers?.modifiers ?? [];
  }

  describePizzaCompatibility() {
    if (!this.hookah) return "Ineligible for pizza, wishes, or hookahs.";
    if (!this.pizza) return "Pizza: Something is broken.";

    const options =
      this.pizza.options === 1 ? "Uncontested" : `1 in ${this.pizza.options}`;
    return `Pizza: ${this.pizza.letters.padEnd(4, "✱")} (${options})`;
  }

  #description = cached(() => this.#describe());

  getDescription(): Promise<string> {
    return this.#description();
  }

  async #describe() {
    if (!this.dol.descid) return "This effect seems to have no description";
    const { blueText } = await this.#kol.getEffectDescription(this.dol.descid);
    return [
      bold("Effect"),
      `(Effect ${this.id})`,
      blueText || null,
      "",
      this.describePizzaCompatibility(),
    ]
      .filter((l) => l !== null)
      .join("\n");
  }
}

import type { Effect as DolEffect } from "data-of-loathing";
import { bold } from "discord.js";
import { DiabolicPizzaCube } from "kol.js/domains/DiabolicPizzaCube";

import { cached } from "../utils/cached.ts";
import { Thing, type ThingKol } from "./Thing.ts";

export class Effect extends Thing<DolEffect> {
  static is(thing?: Thing | null): thing is Effect {
    return !!thing && thing instanceof Effect;
  }

  #kol: ThingKol;

  constructor(effect: DolEffect, kol: ThingKol) {
    super(effect, effect.image);
    this.#kol = kol;
  }

  get modifiers() {
    return this.dol.modifiers?.modifiers ?? [];
  }

  async describePizzaCompatibility() {
    const pizza = await DiabolicPizzaCube.lettersFor(this);
    if (!pizza) return "Ineligible for pizza, wishes, or hookahs.";

    const options =
      pizza.options === 1 ? "Uncontested" : `1 in ${pizza.options}`;
    return `Pizza: ${pizza.letters.padEnd(4, "✱")} (${options})`;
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
      await this.describePizzaCompatibility(),
    ]
      .filter((l) => l !== null)
      .join("\n");
  }
}

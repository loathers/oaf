import { type Skill as DolSkill, SkillTag } from "data-of-loathing";
import { bold } from "discord.js";

import { cached } from "../utils/cached.ts";
import { Thing, type ThingKol } from "./Thing.ts";

const TAG_LABELS: Record<SkillTag, string> = {
  [SkillTag.Passive]: "Passive Skill",
  [SkillTag.Combat]: "Combat Skill",
  [SkillTag.NonCombat]: "Noncombat Skill",
  [SkillTag.Heal]: "Heal",
  [SkillTag.ItemSummon]: "Summon",
  [SkillTag.Effect]: "Buff",
  [SkillTag.Self]: "Self",
  [SkillTag.Other]: "Other Skill",
  [SkillTag.Song]: "Boris Song",
  [SkillTag.Expression]: "Expression",
  [SkillTag.Walk]: "Walk",
};

export class Skill extends Thing<DolSkill> {
  static is(thing?: Thing | null): thing is Skill {
    return !!thing && thing instanceof Skill;
  }

  #kol: ThingKol;

  constructor(skill: DolSkill, kol: ThingKol) {
    super(skill, skill.image);
    this.#kol = kol;
  }

  block(): number {
    return Math.floor(this.dol.id / 1000);
  }

  #description = cached(() => this.#describe());

  getDescription(): Promise<string> {
    return this.#description();
  }

  async #describe(): Promise<string> {
    const description: string[] = [];

    const tags = this.dol.tags
      .map((tag) => TAG_LABELS[tag])
      .filter(Boolean)
      .join(", ");
    description.push(bold(tags));

    description.push(`(Skill ${this.id})`);
    if (!this.dol.tags.includes(SkillTag.Passive)) {
      description.push(`Cost: ${this.dol.mpCost}mp`);
    }

    const { blueText } = await this.#kol.getSkillDescription(this.id);
    if (blueText) description.push("", blueText);

    return description.join("\n");
  }
}

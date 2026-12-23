import {
  createClient,
  Effect as DolEffect,
  Familiar as DolFamiliar,
  Item as DolItem,
  Monster as DolMonster,
  Skill as DolSkill,
} from "data-of-loathing";
import type { EmbedBuilder } from "discord.js";
import { cleanString, toWikiLink } from "kol.js";
import { pizzaTree } from "../features/pizza.ts";
import {
  Effect,
  Familiar,
  Item,
  Monster,
  Skill,
  type Thing,
} from "../things/index.ts";
import type { ThingKol } from "../things/Thing.ts";
import { createEmbed } from "./discord.ts";
import { kolClient } from "./kol.ts";
import { type WikiClient, wikiClient } from "./wiki.ts";

export class DataOfLoathingClient {
  #client: ReturnType<typeof createClient>;
  #kol: ThingKol;
  #wiki: WikiClient;

  constructor(kol: ThingKol, wiki: WikiClient, client = createClient()) {
    this.#kol = kol;
    this.#wiki = wiki;
    this.#client = client;
  }
  #loaded = false;

  get loaded() {
    return this.#loaded;
  }

  private itemByName: Map<string, Item> = new Map();
  private itemById: Map<number, Item> = new Map();
  private itemByDescId: Map<number, Item> = new Map();
  private skillByName: Map<string, Skill> = new Map();
  private effectByName: Map<string, Effect> = new Map();
  private effectById: Map<number, Effect> = new Map();
  private familiarByName: Map<string, Familiar> = new Map();
  private monsterByName: Map<string, Monster> = new Map();
  private monsterById: Map<number, Monster> = new Map();

  private knownItemIds = new Set<number>();
  #lastItem = -1;
  #lastFamiliar = -1;
  #lastSkills: { [block: number]: number } = {};
  private lastDownloadTime = -1;

  get lastItem() {
    return this.#lastItem;
  }
  get lastFamiliar() {
    return this.#lastFamiliar;
  }
  get lastSkills() {
    return this.#lastSkills;
  }

  // Lists of every thing, built on first use from the maps above
  #items?: Item[];
  #monsters?: Monster[];
  #skills?: Skill[];
  #familiars?: Familiar[];
  #effects?: Effect[];

  clearMaps() {
    this.#items = undefined;
    this.#monsters = undefined;
    this.#skills = undefined;
    this.#familiars = undefined;
    this.#effects = undefined;
    this.itemByName.clear();
    this.itemById.clear();
    this.itemByDescId.clear();
    this.skillByName.clear();
    this.effectByName.clear();
    this.effectById.clear();
    this.familiarByName.clear();
    this.monsterByName.clear();
    this.monsterById.clear();
  }

  getMapForThing(thing: Thing): Map<string, Thing> {
    if (thing instanceof Item) return this.itemByName;
    if (thing instanceof Skill) return this.skillByName;
    if (thing instanceof Effect) return this.effectByName;
    if (thing instanceof Familiar) return this.familiarByName;
    if (thing instanceof Monster) return this.monsterByName;
    return new Map();
  }

  findThingByName(name: string): Thing | null {
    const formattedName = cleanString(name.toLowerCase().trim());
    return (
      this.skillByName.get(formattedName) ||
      this.itemByName.get(formattedName) ||
      this.monsterByName.get(formattedName) ||
      this.familiarByName.get(formattedName) ||
      this.effectByName.get(formattedName) ||
      null
    );
  }

  findItemByName(name: string): Item | null {
    return this.itemByName.get(cleanString(name.toLowerCase().trim())) || null;
  }

  findMonsterByName(name: string): Monster | null {
    return (
      this.monsterByName.get(cleanString(name.toLowerCase().trim())) || null
    );
  }

  register(thing: Thing): void {
    const formattedName = cleanString(thing.name.toLowerCase().trim());
    this.getMapForThing(thing).set(formattedName, thing);

    if (thing instanceof Item) {
      this.itemById.set(thing.id, thing);
      if (thing.descid != null) this.itemByDescId.set(thing.descid, thing);
    }
    if (thing instanceof Effect) {
      this.effectById.set(thing.id, thing);
    }
    if (thing instanceof Monster) {
      this.monsterById.set(thing.id, thing);
    }
  }

  async load() {
    try {
      await this.#client.load();
      const em = this.#client.query;

      const skills = await em.find(DolSkill, {}, { populate: ["modifiers"] });
      for (const s of skills) {
        const skill = new Skill(s, this.#kol);
        this.register(skill);
        const block = skill.block();
        if (!this.#lastSkills[block] || skill.id > this.#lastSkills[block]) {
          this.#lastSkills[block] = skill.id;
        }
      }

      const effects = await em.find(DolEffect, {}, { populate: ["modifiers"] });
      for (const e of effects) {
        this.register(new Effect(e, this.#kol));
      }

      const monsters = await em.find(
        DolMonster,
        {},
        { populate: ["drops.item"] },
      );
      for (const m of monsters) {
        this.register(new Monster(m));
      }

      const familiars = await em.find(
        DolFamiliar,
        {},
        {
          populate: [
            "larva.modifiers",
            "larva.consumable",
            "larva.equipment",
            "equipment.modifiers",
            "equipment.consumable",
            "equipment.equipment",
            "modifiers",
          ],
        },
      );
      for (const f of familiars) {
        const familiar = new Familiar(f, this.#kol);
        this.register(familiar);
        if (familiar.id > this.#lastFamiliar) this.#lastFamiliar = familiar.id;
      }

      const items = await em.find(
        DolItem,
        {},
        {
          populate: [
            "modifiers",
            "consumable",
            "equipment",
            "foldGroups.items",
            "zapGroups.items",
          ],
        },
      );
      for (const i of items) {
        const item = new Item(i, this.#kol);
        this.register(item);
        if (item.id > this.#lastItem) this.#lastItem = item.id;
      }

      // Wire up familiar hatchling/equipment descriptions
      for (const familiar of this.familiars) {
        if (familiar.hatchling) familiar.hatchling.addGrowingFamiliar(familiar);
        if (familiar.familiarEquipment)
          familiar.familiarEquipment.addEquppingFamiliar(familiar);
      }

      pizzaTree.build(this.effectByName);
      this.#loaded = true;
    } catch (e) {
      console.warn(
        "data-of-loathing unavailable, running in degraded mode:",
        e,
      );
    }

    this.lastDownloadTime = Date.now();
  }

  async reload(): Promise<boolean> {
    if (this.lastDownloadTime < Date.now() - 3600000) {
      this.clearMaps();
      this.#loaded = false;
      await this.load();
      return true;
    }
    return false;
  }

  get items(): Item[] {
    this.#items ??= [...this.itemByName.values()];
    return this.#items;
  }

  get monsters(): Monster[] {
    this.#monsters ??= [...this.monsterByName.values()];
    return this.#monsters;
  }

  get skills(): Skill[] {
    this.#skills ??= [...this.skillByName.values()];
    return this.#skills;
  }

  get familiars(): Familiar[] {
    this.#familiars ??= [...this.familiarByName.values()];
    return this.#familiars;
  }

  get effects(): Effect[] {
    this.#effects ??= [...this.effectByName.values()];
    return this.#effects;
  }

  findEffectById(id: number): Effect | undefined {
    return this.effectById.get(id);
  }
  findMonsterById(id: number): Monster | undefined {
    return this.monsterById.get(id);
  }
  findItemById(id: number): Item | undefined {
    return this.itemById.get(id);
  }
  findItemByDescId(descid: number): Item | undefined {
    return this.itemByDescId.get(descid);
  }

  isItemIdKnown(id: number) {
    return this.knownItemIds.has(id);
  }

  async getEmbed(item: string): Promise<EmbedBuilder | null> {
    const foundName = await this.#wiki.findName(item);
    if (!foundName) return null;

    const thing = this.findThingByName(foundName.name);
    const title = thing?.name ?? foundName.name;
    const embed = createEmbed().setTitle(title).setURL(foundName.url);

    if (thing) return await thing.addToEmbed(embed);
    if (foundName.image) return embed.setImage(foundName.image);
    return embed;
  }

  getWikiLink(thing: Thing) {
    return toWikiLink(thing.wiki);
  }
}

export const dataOfLoathingClient = new DataOfLoathingClient(
  kolClient,
  wikiClient,
);

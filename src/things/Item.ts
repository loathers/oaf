import {
  ConsumableQuality,
  type Item as DolItem,
  ItemUse,
} from "data-of-loathing";
import { bold, hyperlink } from "discord.js";
import { toWikiLink } from "kol.js";

import { cached } from "../utils/cached.ts";
import { pluralize, titleCase } from "../utils/general.ts";
import type { Familiar } from "./Familiar.ts";
import packages from "./iotmPackages.json" with { type: "json" };
import { Thing, type ThingKol } from "./Thing.ts";

const reversedPackages = new Map([
  ["grinning ghostling", "box o' ghosts"],
  ["gregarious ghostling", "box o' ghosts"],
  ["greedy ghostling", "box o' ghosts"],
  ...[...(Object.keys(packages) as (keyof typeof packages)[])].map(
    (key) => [packages[key] || "", key] as const,
  ),
]);

const CONSUMABLE_USES = [ItemUse.Food, ItemUse.Drink, ItemUse.Spleen] as const;
type ConsumableUse = (typeof CONSUMABLE_USES)[number];

const EQUIPMENT_USES = [
  ItemUse.Weapon,
  ItemUse.Offhand,
  ItemUse.Container,
  ItemUse.Hat,
  ItemUse.Shirt,
  ItemUse.Pants,
  ItemUse.Accessory,
  ItemUse.Familiar,
] as const;
type EquipmentUse = (typeof EQUIPMENT_USES)[number];

const OTHER_USES = [
  ItemUse.Potion,
  ItemUse.Reusable,
  ItemUse.Usable,
  ItemUse.Multiple,
  ItemUse.Combat,
  ItemUse.CombatReusable,
  ItemUse.Grow,
] as const;
type OtherUse = (typeof OTHER_USES)[number];

export class Item extends Thing<DolItem> {
  container?: string;
  contents?: string;
  zapGroup: Item[];
  foldGroup: Item[];

  _addlDescription = "";

  static is(thing?: Thing | null): thing is Item {
    return !!thing && thing instanceof Item;
  }

  #kol: ThingKol;

  constructor(item: DolItem, kol: ThingKol, shallow = false) {
    super(item, item.image);
    this.#kol = kol;

    if (item.name in packages) {
      this.contents = packages[item.name as keyof typeof packages];
    }
    this.container = reversedPackages.get(item.name);

    if (shallow) {
      this.foldGroup = [];
      this.zapGroup = [];
    } else {
      this.foldGroup = item.foldGroups
        .getItems()
        .flatMap((fg) => fg.items.getItems().map((i) => new Item(i, kol, true)))
        .filter((i) => i.id !== item.id);
      this.zapGroup = item.zapGroups
        .getItems()
        .flatMap((zg) => zg.items.getItems().map((i) => new Item(i, kol, true)))
        .filter((i) => i.id !== item.id);
    }
  }

  get descid() {
    return this.dol.descid;
  }

  get tradeable() {
    return this.dol.tradeable;
  }

  get gift() {
    return this.dol.gift;
  }

  get plural() {
    return this.dol.plural || `${this.name}s`;
  }

  get autosell() {
    return this.dol.autosell ?? 0;
  }

  mapQuality(rawQuality: ConsumableQuality | null | undefined): string {
    if (
      !rawQuality ||
      rawQuality === ConsumableQuality.Changing ||
      rawQuality === ConsumableQuality.None
    ) {
      return "???";
    }
    const quality = rawQuality
      .split("_")
      .map((w) => (w === "EPIC" ? w : w.toLowerCase()))
      .join(" ");
    return quality.charAt(0).toUpperCase() + quality.slice(1);
  }

  describeAdventures(
    average: number,
    adventureRange: string,
    size: number,
    consumableUnit: string,
  ) {
    const usePlural = adventureRange !== "1";
    let description = `${adventureRange} adventure${usePlural ? "s" : ""}`;

    const extra: string[] = [];
    if (adventureRange.includes("-")) {
      extra.push(`Average ${pluralize(average, "adventure")}`);
    }
    if (size > 1) {
      extra.push(
        `${Number((average / size).toFixed(2))} per ${consumableUnit}`,
      );
    }
    if (extra.length > 0) {
      description += ` (${extra.join(", ")})`;
    }

    return description;
  }

  getAverageFromRange(adventures: string) {
    const advRange = adventures.split("-");
    return advRange.length > 1
      ? (parseInt(advRange[0], 10) + parseInt(advRange[1], 10)) / 2
      : parseInt(adventures, 10);
  }

  getConsumableDescription() {
    const consumableUse = this.dol.uses.find((u): u is ConsumableUse =>
      CONSUMABLE_USES.includes(u as ConsumableUse),
    );
    if (!consumableUse) return null;

    const consumable = this.dol.consumable;
    if (!consumable) return null;

    const description = [];
    const [consumableName, consumableUnit, organ] = (() => {
      switch (consumableUse) {
        case ItemUse.Food:
          return ["food", "fullness", "stomach"] as const;
        case ItemUse.Drink:
          return ["booze", "inebriety", "liver"] as const;
        case ItemUse.Spleen:
          return ["spleen item", "spleen", "spleen"] as const;
        default:
          return [null, null, null] as const;
      }
    })();

    if (!consumableName || !consumableUnit || !organ) return null;

    const size = consumable[organ];
    const { levelRequirement, adventures, adventureRange, quality } =
      consumable;

    const name = [];
    if (consumableUse !== ItemUse.Spleen) name.push(this.mapQuality(quality));
    name.push(consumableName);

    const requirements = [`Size ${size}`];
    if (levelRequirement !== 1)
      requirements.push(`requires level ${levelRequirement}`);

    description.push(`${bold(name.join(" "))} (${requirements.join(", ")})`);

    if (adventures !== 0) {
      description.push(
        this.describeAdventures(
          adventures,
          adventureRange,
          size,
          consumableUnit,
        ),
      );
    }

    return description;
  }

  getEquipmentDescription() {
    const equipmentUse = this.dol.uses.find((u): u is EquipmentUse =>
      EQUIPMENT_USES.includes(u as EquipmentUse),
    );
    if (!equipmentUse) return null;

    const equipment = this.dol.equipment;
    if (!equipment) return null;

    const description = [];
    const { power, moxRequirement, mysRequirement, musRequirement, type } =
      equipment;

    const requirement = (() => {
      if (moxRequirement > 0) return `requires ${moxRequirement} Moxie`;
      if (mysRequirement > 0) return `requires ${mysRequirement} Mysticality`;
      if (musRequirement > 0) return `requires ${musRequirement} Muscle`;
      return null;
    })();

    const equipInfo: string[] = [];
    if (requirement) equipInfo.push(requirement);

    switch (equipmentUse) {
      case ItemUse.Weapon: {
        const damage = power / 10;
        if (type) description.push(bold(type));
        equipInfo.unshift(
          `${Math.round(damage)}-${Math.round(damage * 2)} damage`,
        );
        break;
      }
      case ItemUse.Offhand: {
        const shield = type === "shield";
        description.push(bold(`Offhand ${shield ? "Shield" : "Item"}`));
        equipInfo.unshift(`${power} power`);
        if (shield)
          equipInfo.push(
            `Damage Reduction: ${Number((power / 15 - 1).toFixed(2))}`,
          );
        break;
      }
      case ItemUse.Familiar: {
        description.push(bold("Familiar Equipment"));
        break;
      }
      default: {
        const equipmentName =
          equipmentUse === ItemUse.Container
            ? "Back Item"
            : titleCase(equipmentUse);
        description.push(bold(equipmentName));
        equipInfo.unshift(`${power} power`);
        break;
      }
    }

    description.push(equipInfo.join(", "));
    return description;
  }

  getOtherDescription() {
    const otherUse = this.dol.uses.find((u): u is OtherUse =>
      OTHER_USES.includes(u as OtherUse),
    );
    if (!otherUse) return null;

    const alsoCombat = this.dol.uses.includes(ItemUse.Combat);

    const title = (() => {
      switch (otherUse) {
        case ItemUse.Potion:
          return "Potion";
        case ItemUse.Reusable:
          return "Reusable item";
        case ItemUse.Multiple:
        case ItemUse.Usable:
          return "Usable item";
        case ItemUse.Combat:
          return "Combat item";
        case ItemUse.CombatReusable:
          return "Reusable combat item";
        case ItemUse.Grow:
          return "Familiar hatchling";
        default:
          return "Unknown type";
      }
    })();

    const typeDescription: string[] = [bold(title)];
    if (!otherUse.startsWith("combat") && alsoCombat)
      typeDescription.push("(also usable in combat)");

    return [typeDescription.join(" ")];
  }

  getShortDescription(): string {
    const itemRules: string[] = [];
    if (this.dol.quest) itemRules.push("Quest Item");
    if (this.dol.gift) itemRules.push("Gift Item");

    const tradeability: string[] = [];
    if (!this.dol.tradeable) tradeability.push("traded");
    if (!this.dol.discardable) tradeability.push("discarded");
    if (tradeability.length > 0)
      itemRules.push(`Cannot be ${tradeability.join(" or ")}.`);

    const description = [`(Item ${this.id})`];

    return [
      ...description,
      ...(this.getConsumableDescription() ||
        this.getEquipmentDescription() ||
        this.getOtherDescription() || ["Miscellaneous Item"]),
      ...itemRules,
    ].join("\n");
  }

  addGrowingFamiliar(familiar: Familiar): void {
    this._addlDescription = `Grows into: ${bold(hyperlink(familiar.name, toWikiLink(familiar.name)))}\n`;
  }

  addEquppingFamiliar(familiar: Familiar): void {
    this._addlDescription = `Familiar: ${hyperlink(familiar.name, toWikiLink(familiar.name))}\n`;
  }

  getPriceLink(text: string): string {
    return hyperlink(text, `https://pricegun.loathers.net/item/${this.id}`);
  }

  async getMallPrice() {
    if (!this.dol.tradeable) return "";

    const {
      mallPrice,
      limitedMallPrice,
      formattedMallPrice,
      formattedLimitedMallPrice,
    } = await this.#kol.getMallPrice(this.id);

    if (this.#kol.isRollover()) {
      return `Mall Price: ${this.getPriceLink("Can't check, rollover")}`;
    } else if (mallPrice) {
      let output = `Mall Price: ${this.getPriceLink(`${formattedMallPrice} Meat`)}`;
      if (limitedMallPrice && limitedMallPrice < mallPrice) {
        output += ` (or ${formattedLimitedMallPrice} Meat limited per day)`;
      }
      return output;
    } else if (limitedMallPrice) {
      return `Mall Price: ${this.getPriceLink(`${formattedLimitedMallPrice} Meat (only available limited per day)`)}`;
    } else {
      return "Mall extinct.";
    }
  }

  async formatGroup(group: Item[], groupType: string) {
    if (group.length === 0) return null;

    const output: string[] = [];
    const turnsInto = group
      .filter((item) => item.name !== this.name)
      .slice(0, 7)
      .map((item) => hyperlink(item.name, toWikiLink(item.name)))
      .join(", ");

    output.push(
      `${titleCase(groupType)}s into: ${turnsInto}${group.length > 8 ? " ...and more." : ""}`,
    );

    const tradeables = (
      await Promise.all(
        group
          .filter((item) => item.tradeable)
          .map(async (item) => {
            const price = await this.#kol.getMallPrice(item.id);
            const { minPrice } = price;
            return minPrice ? [{ item, price, minPrice }] : [];
          }),
      )
    )
      .flat()
      .sort((a, b) => a.minPrice - b.minPrice);

    if (tradeables.length > 0) {
      if (tradeables[0].item.id === this.id) {
        output.push(`(This item is the cheapest in its ${groupType} group)`);
      } else {
        const cheapest = tradeables[0].item;
        output.push(
          `(Cheapest: ${hyperlink(cheapest.name, toWikiLink(cheapest.name))} @ ${cheapest.getPriceLink(`${tradeables[0].price.formattedMinPrice} Meat`)})`,
        );
      }
    }

    return output.join("\n");
  }

  // Mall prices change, so descriptions only last a while
  #description = cached((withAddl: boolean) => this.#describe(withAddl), {
    ttl: 15 * 60 * 1000,
  });

  getDescription(withAddl = true): Promise<string> {
    return this.#description(withAddl);
  }

  async #describe(withAddl: boolean): Promise<string> {
    const description: (string | null)[] = [this.getShortDescription()];

    if (withAddl) description.push(this._addlDescription);

    if (this.dol.descid) {
      const { blueText } = await this.#kol.getItemDescription(this.dol.descid);
      if (blueText) description.push(blueText);
    }

    if (this.dol.discardable && (this.dol.autosell ?? 0) > 0) {
      description.push(`Autosell value: ${this.dol.autosell} Meat.`);
    }

    const price = await this.getMallPrice();
    if (price) description.push(price);

    description.push(await this.formatGroup(this.zapGroup, "zap"));
    description.push(await this.formatGroup(this.foldGroup, "fold"));

    if (withAddl && this.container) {
      description.push(
        `Enclosed in: ${bold(hyperlink(this.container, toWikiLink(this.container)))}`,
      );
    }
    if (withAddl && this.contents) {
      description.push(
        `Encloses: ${bold(hyperlink(this.contents, toWikiLink(this.contents)))}`,
      );
    }

    return description.filter((line) => line !== null).join("\n");
  }
}

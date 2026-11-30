import { ITEMS, type ItemId } from "./ItemData";
import { mulberry32 } from "../engine/Noise";

export type StructKind =
  | "ruin"
  | "camp"
  | "shrine"
  | "village"
  | "castle"
  | "tower"
  | "cave"
  | "dungeon"
  | "boss";
interface Entry {
  id: ItemId;
  min: number;
  max: number;
  chance: number;
}
const E = (id: ItemId, min: number, max: number, chance: number): Entry => ({
  id,
  min,
  max,
  chance,
});

const COMMON: Record<StructKind, Entry[]> = {
  ruin: [
    E("stone", 2, 5, 0.85),
    E("iron", 1, 4, 0.5),
    E("wood", 2, 4, 0.5),
    E("bone", 1, 2, 0.35),
  ],
  camp: [
    E("wood", 2, 5, 0.7),
    E("fiber", 2, 4, 0.7),
    E("leather", 1, 2, 0.5),
    E("meat", 1, 2, 0.5),
    E("berry", 2, 4, 0.5),
    E("bandage", 1, 2, 0.25),
  ],
  shrine: [
    E("crystal", 1, 2, 0.8),
    E("iron", 2, 5, 0.5),
    E("stone", 2, 4, 0.4),
    E("bone", 1, 2, 0.3),
    E("bandage", 1, 2, 0.3),
  ],
  village: [
    E("wood", 3, 6, 0.8),
    E("fiber", 2, 4, 0.6),
    E("leather", 1, 3, 0.5),
    E("berry", 2, 5, 0.6),
    E("bandage", 1, 2, 0.3),
    E("herb", 1, 3, 0.4),
  ],
  castle: [
    E("stone", 3, 7, 0.8),
    E("iron", 2, 6, 0.6),
    E("leather", 1, 3, 0.4),
    E("bone", 1, 3, 0.4),
    E("bandage", 1, 2, 0.3),
    E("crystal", 1, 2, 0.25),
  ],
  tower: [
    E("stone", 2, 5, 0.8),
    E("iron", 1, 4, 0.5),
    E("fiber", 1, 3, 0.4),
    E("bone", 1, 2, 0.3),
  ],
  cave: [
    E("stone", 3, 6, 0.8),
    E("iron", 2, 5, 0.6),
    E("crystal", 1, 3, 0.4),
    E("bone", 1, 2, 0.3),
    E("mushroom", 2, 4, 0.3),
  ],
  dungeon: [
    E("iron", 3, 7, 0.8),
    E("bone", 2, 4, 0.6),
    E("crystal", 1, 3, 0.5),
    E("leather", 1, 3, 0.4),
    E("bandage", 1, 2, 0.4),
  ],
  boss: [
    E("iron", 6, 10, 1),
    E("crystal", 3, 5, 1),
    E("potion", 1, 2, 1),
    E("mana_potion", 1, 2, 0.7),
  ],
};

/** Chance de item raro: bem baixa. */
const RARE: Record<StructKind, { chance: number; entries: Entry[] }> = {
  ruin: {
    chance: 0.04,
    entries: [
      E("iron_sword", 1, 1, 1),
      E("iron_pickaxe", 1, 1, 1),
      E("potion", 1, 1, 1),
    ],
  },
  camp: {
    chance: 0.03,
    entries: [E("potion", 1, 1, 1), E("iron_axe", 1, 1, 1)],
  },
  shrine: {
    chance: 0.1,
    entries: [
      E("potion", 1, 2, 1),
      E("iron_helmet", 1, 1, 1),
      E("iron_shield", 1, 1, 1),
    ],
  },
  village: {
    chance: 0.04,
    entries: [E("potion", 1, 1, 1), E("dagger", 1, 1, 1)],
  },
  castle: {
    chance: 0.06,
    entries: [
      E("iron_chest", 1, 1, 1),
      E("iron_greatsword", 1, 1, 1),
      E("potion", 1, 2, 1),
    ],
  },
  tower: {
    chance: 0.04,
    entries: [E("magic_staff", 1, 1, 1), E("potion", 1, 1, 1)],
  },
  cave: {
    chance: 0.04,
    entries: [E("iron_pickaxe", 1, 1, 1), E("crystal", 3, 5, 1)],
  },
  dungeon: {
    chance: 0.06,
    entries: [
      E("iron_gauntlets", 1, 1, 1),
      E("iron_greaves", 1, 1, 1),
      E("war_hammer", 1, 1, 1),
    ],
  },
  boss: {
    chance: 0.5,
    entries: [
      E("iron_greatsword", 1, 1, 1),
      E("war_hammer", 1, 1, 1),
      E("battle_axe", 1, 1, 1),
      E("iron_chest", 1, 1, 1),
      E("magic_staff", 1, 1, 1),
    ],
  },
};

export interface LootItem {
  id: ItemId;
  count: number;
  rare: boolean;
  dur?: number;
}

export function rollLoot(kind: StructKind, seed: number): LootItem[] {
  const r = mulberry32(seed);
  const amount = (e: Entry) => e.min + Math.floor(r() * (e.max - e.min + 1));
  const mk = (e: Entry, rare: boolean): LootItem => {
    const def = ITEMS[e.id];
    return {
      id: e.id,
      count: amount(e),
      rare,
      dur: def.dur
        ? Math.max(1, Math.round(def.dur * (0.4 + r() * 0.5)))
        : undefined,
    };
  };
  const out: LootItem[] = [];
  for (const e of COMMON[kind]) if (r() < e.chance) out.push(mk(e, false));
  if (out.length === 0) out.push(mk(COMMON[kind][0], false));
  const rare = RARE[kind];
  if (r() < rare.chance)
    out.push(mk(rare.entries[Math.floor(r() * rare.entries.length)], true));
  return out;
}

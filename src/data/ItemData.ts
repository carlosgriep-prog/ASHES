export type ItemId =
  | "wood"
  | "stone"
  | "iron"
  | "fiber"
  | "leather"
  | "meat"
  | "bone"
  | "crystal"
  | "berry"
  | "herb"
  | "ice_shard"
  | "obsidian"
  | "mushroom"
  | "cactus_fruit"
  | "divine_fragment"
  | "cooked_meat"
  | "bandage"
  | "salve"
  | "stew"
  | "potion"
  | "mana_potion"
  | "stone_axe"
  | "iron_axe"
  | "stone_pickaxe"
  | "iron_pickaxe"
  | "hammer"
  | "wood_sword"
  | "stone_sword"
  | "iron_sword"
  | "stone_spear"
  | "dagger"
  | "battle_axe"
  | "war_hammer"
  | "iron_greatsword"
  | "frost_sword"
  | "obsidian_sword"
  | "magic_staff"
  | "wood_shield"
  | "iron_shield"
  | "leather_cap"
  | "leather_tunic"
  | "leather_gloves"
  | "leather_boots"
  | "iron_helmet"
  | "iron_chest"
  | "iron_gauntlets"
  | "iron_greaves";
export type ItemKind =
  | "resource"
  | "tool"
  | "weapon"
  | "shield"
  | "armor"
  | "consumable";
export type EquipSlot = "helmet" | "chest" | "gauntlets" | "greaves" | "shield";
export type MatId =
  | "wood"
  | "stone"
  | "iron"
  | "leather"
  | "ice"
  | "obsidian"
  | "crystal"
  | "none";

export interface ItemDef {
  id: ItemId;
  name: string;
  icon: string;
  kind: ItemKind;
  stack: number;
  desc: string;
  mat: MatId;
  color: string;
  fx: string;
  tool?: "axe" | "pickaxe" | "sword" | "spear" | "hammer";
  tier?: number;
  damage?: number;
  reach?: number;
  spd?: number;
  spell?: number;
  slot?: EquipSlot;
  defense?: number;
  heal?: number;
  mana?: number;
  dur?: number;
}

const MAT: Record<MatId, { color: string; fx: string }> = {
  wood: { color: "#7a5230", fx: "" },
  stone: { color: "#75757c", fx: "grayscale(1) brightness(.8)" },
  iron: {
    color: "#4f86b0",
    fx: "grayscale(1) brightness(1.6) sepia(.4) hue-rotate(185deg) saturate(3)",
  },
  leather: { color: "#9a6232", fx: "sepia(1) saturate(1.6) brightness(.9)" },
  ice: {
    color: "#6fb4d8",
    fx: "grayscale(1) brightness(1.5) sepia(.5) hue-rotate(160deg) saturate(3)",
  },
  obsidian: {
    color: "#4a2f6a",
    fx: "grayscale(1) brightness(.4) sepia(.5) hue-rotate(230deg) saturate(2.5)",
  },
  crystal: { color: "#6a3fb0", fx: "" },
  none: { color: "#3a2e22", fx: "" },
};

type Extra = Partial<
  Pick<
    ItemDef,
    | "tool"
    | "tier"
    | "damage"
    | "reach"
    | "spd"
    | "spell"
    | "slot"
    | "defense"
    | "heal"
    | "mana"
    | "dur"
    | "color"
  >
>;
function d(
  id: ItemId,
  name: string,
  icon: string,
  kind: ItemKind,
  mat: MatId,
  desc: string,
  ex: Extra = {}
): ItemDef {
  const stack = ex.dur ? 1 : kind === "consumable" ? 20 : 99;
  return {
    id,
    name,
    icon,
    kind,
    mat,
    desc,
    stack,
    fx: MAT[mat].fx,
    ...ex,
    color: ex.color ?? MAT[mat].color,
  };
}

const LIST: ItemDef[] = [
  d("wood", "Madeira", "🪵", "resource", "wood", "Coletada de árvores."),
  d("stone", "Pedra", "🪨", "resource", "stone", "Coletada de rochas."),
  d(
    "iron",
    "Minério de Ferro",
    "🔩",
    "resource",
    "iron",
    "Só se minera com picareta."
  ),
  d("fiber", "Fibra", "🌿", "resource", "none", "Fibras vegetais.", {
    color: "#4c6b2f",
  }),
  d("leather", "Couro", "🟫", "resource", "leather", "Deixado por criaturas."),
  d("bone", "Osso", "🦴", "resource", "none", "Restos de esqueletos.", {
    color: "#a8a28a",
  }),
  d(
    "crystal",
    "Cristal Arcano",
    "💎",
    "resource",
    "crystal",
    "Brilha com magia antiga."
  ),
  d("herb", "Erva Curativa", "🍀", "resource", "none", "Nasce nas planícies.", {
    color: "#3f7a3a",
  }),
  d(
    "ice_shard",
    "Cristal de Gelo",
    "🧊",
    "resource",
    "ice",
    "Nunca derrete. Frostheim."
  ),
  d(
    "obsidian",
    "Obsidiana",
    "⬛",
    "resource",
    "obsidian",
    "Vidro vulcânico. Terras de Ignar. Precisa de picareta de ferro."
  ),
  d(
    "divine_fragment",
    "Fragmento Divino",
    "🔆",
    "resource",
    "none",
    "Resquício dos deuses.",
    { color: "#d9b64a" }
  ),
  d(
    "meat",
    "Carne Crua",
    "🥩",
    "consumable",
    "none",
    "Recupera 8 de Vida (E).",
    { heal: 8, color: "#7a2a2a" }
  ),
  d(
    "berry",
    "Frutinha Silvestre",
    "🍒",
    "consumable",
    "none",
    "Recupera 6 de Vida (E).",
    { heal: 6, color: "#8a1f3a" }
  ),
  d(
    "mushroom",
    "Cogumelo Pálido",
    "🍄",
    "consumable",
    "none",
    "Recupera 5 de Vida (E).",
    { heal: 5, color: "#7a5a7a" }
  ),
  d(
    "cactus_fruit",
    "Fruto de Cacto",
    "🌵",
    "consumable",
    "none",
    "Recupera 8 de Vida (E).",
    { heal: 8, color: "#a0306a" }
  ),
  d(
    "cooked_meat",
    "Carne Assada",
    "🍖",
    "consumable",
    "none",
    "Recupera 30 de Vida (E).",
    { heal: 30, color: "#8a5a2a" }
  ),
  d(
    "bandage",
    "Bandagem",
    "🩹",
    "consumable",
    "none",
    "Recupera 18 de Vida (E).",
    { heal: 18, color: "#b8a98a" }
  ),
  d(
    "salve",
    "Unguento de Ervas",
    "🧴",
    "consumable",
    "none",
    "Recupera 35 de Vida (E).",
    { heal: 35, color: "#3f7a3a" }
  ),
  d(
    "stew",
    "Ensopado de Cogumelos",
    "🍲",
    "consumable",
    "none",
    "Recupera 45 de Vida (E).",
    { heal: 45, color: "#8a5a3a" }
  ),
  d(
    "potion",
    "Poção de Cura",
    "🧪",
    "consumable",
    "none",
    "Recupera 50 de Vida (E).",
    { heal: 50, color: "#2a6a8a" }
  ),
  d(
    "mana_potion",
    "Poção de Mana",
    "💧",
    "consumable",
    "none",
    "Recupera 50 de Mana (E).",
    { mana: 50, color: "#2a4fa0" }
  ),

  d(
    "stone_axe",
    "Machado de Pedra",
    "🪓",
    "tool",
    "stone",
    "Mais madeira por golpe.",
    { tool: "axe", tier: 1, damage: 8, dur: 60 }
  ),
  d(
    "iron_axe",
    "Machado de Ferro",
    "🪓",
    "tool",
    "iron",
    "Rende o máximo de madeira.",
    { tool: "axe", tier: 2, damage: 12, dur: 160 }
  ),
  d(
    "stone_pickaxe",
    "Picareta de Pedra",
    "⛏️",
    "tool",
    "stone",
    "Mais pedra e permite minerar ferro.",
    { tool: "pickaxe", tier: 1, damage: 7, dur: 60 }
  ),
  d(
    "iron_pickaxe",
    "Picareta de Ferro",
    "⛏️",
    "tool",
    "iron",
    "Rende o máximo e minera obsidiana.",
    { tool: "pickaxe", tier: 2, damage: 10, dur: 160 }
  ),
  d(
    "hammer",
    "Martelo de Construção",
    "🔨",
    "tool",
    "wood",
    "Na mão, C abre a construção. Botão direito demole.",
    { tool: "hammer", tier: 1, damage: 6, dur: 150 }
  ),

  d(
    "wood_sword",
    "Espada de Madeira",
    "🗡️",
    "weapon",
    "wood",
    "Dano baixo, mas barata.",
    { tool: "sword", damage: 9, dur: 35 }
  ),
  d(
    "stone_sword",
    "Espada de Pedra",
    "🗡️",
    "weapon",
    "stone",
    "Uma arma decente.",
    { tool: "sword", damage: 14, dur: 70 }
  ),
  d("iron_sword", "Espada de Ferro", "⚔️", "weapon", "iron", "Dano alto.", {
    tool: "sword",
    damage: 22,
    dur: 180,
  }),
  d(
    "stone_spear",
    "Lança de Pedra",
    "🔱",
    "weapon",
    "stone",
    "Ataca de mais longe.",
    { tool: "spear", damage: 13, reach: 3.6, dur: 55 }
  ),
  d(
    "dagger",
    "Adaga de Ferro",
    "🔪",
    "weapon",
    "iron",
    "Muito rápida, dano baixo.",
    { damage: 11, reach: 2.2, spd: 1.6, dur: 120 }
  ),
  d(
    "battle_axe",
    "Machado de Batalha",
    "🪓",
    "weapon",
    "iron",
    "Pesado e devastador.",
    { damage: 30, reach: 3.0, spd: 0.75, dur: 170 }
  ),
  d(
    "war_hammer",
    "Martelo de Guerra",
    "⚒️",
    "weapon",
    "iron",
    "Lento, mas esmaga.",
    { damage: 36, reach: 2.8, spd: 0.65, dur: 190 }
  ),
  d(
    "iron_greatsword",
    "Montante de Ferro",
    "⚔️",
    "weapon",
    "iron",
    "Alcance e dano enormes.",
    { damage: 34, reach: 3.4, spd: 0.7, dur: 200 }
  ),
  d(
    "frost_sword",
    "Lâmina de Gelo",
    "🗡️",
    "weapon",
    "ice",
    "Forjada com cristais de Frostheim.",
    { damage: 26, reach: 3.0, dur: 150 }
  ),
  d(
    "obsidian_sword",
    "Lâmina de Obsidiana",
    "🗡️",
    "weapon",
    "obsidian",
    "Corta como vidro.",
    { damage: 30, reach: 3.0, dur: 170 }
  ),
  d(
    "magic_staff",
    "Cajado Arcano",
    "🪄",
    "weapon",
    "crystal",
    "Magias +40% de poder e 20% mais baratas.",
    { damage: 7, reach: 2.4, spell: 1.4, dur: 140 }
  ),

  d(
    "wood_shield",
    "Escudo de Madeira",
    "🛡️",
    "shield",
    "wood",
    "Bloqueio com botão direito.",
    { slot: "shield", defense: 2, dur: 90 }
  ),
  d(
    "iron_shield",
    "Escudo de Ferro",
    "🛡️",
    "shield",
    "iron",
    "Bloqueio resistente.",
    { slot: "shield", defense: 5, dur: 220 }
  ),

  d("leather_cap", "Capuz de Couro", "🪖", "armor", "leather", "Defesa +4%.", {
    slot: "helmet",
    defense: 4,
    dur: 60,
  }),
  d(
    "leather_tunic",
    "Gibão de Couro",
    "🦺",
    "armor",
    "leather",
    "Defesa +10%.",
    { slot: "chest", defense: 10, dur: 90 }
  ),
  d(
    "leather_gloves",
    "Luvas de Couro",
    "🧤",
    "armor",
    "leather",
    "Defesa +3%.",
    { slot: "gauntlets", defense: 3, dur: 50 }
  ),
  d(
    "leather_boots",
    "Botas de Couro",
    "🥾",
    "armor",
    "leather",
    "Defesa +4%.",
    { slot: "greaves", defense: 4, dur: 60 }
  ),
  d("iron_helmet", "Elmo de Ferro", "⛑️", "armor", "iron", "Defesa +8%.", {
    slot: "helmet",
    defense: 8,
    dur: 160,
  }),
  d("iron_chest", "Peitoral de Ferro", "🦺", "armor", "iron", "Defesa +18%.", {
    slot: "chest",
    defense: 18,
    dur: 240,
  }),
  d(
    "iron_gauntlets",
    "Manoplas de Ferro",
    "🧤",
    "armor",
    "iron",
    "Defesa +6%.",
    { slot: "gauntlets", defense: 6, dur: 130 }
  ),
  d("iron_greaves", "Grevas de Ferro", "🥾", "armor", "iron", "Defesa +8%.", {
    slot: "greaves",
    defense: 8,
    dur: 170,
  }),
];

export const ITEMS = Object.fromEntries(LIST.map((i) => [i.id, i])) as Record<
  ItemId,
  ItemDef
>;
export const EQUIP_SLOTS: EquipSlot[] = [
  "helmet",
  "chest",
  "gauntlets",
  "greaves",
  "shield",
];
export const SLOT_NAMES: Record<EquipSlot, string> = {
  helmet: "Cabeça",
  chest: "Peito",
  gauntlets: "Mãos",
  greaves: "Pernas",
  shield: "Escudo",
};

export interface Recipe {
  id: ItemId;
  cost: Partial<Record<ItemId, number>>;
  count?: number;
  cat: string;
}
export const RECIPES: Recipe[] = [
  { cat: "Ferramentas", id: "stone_axe", cost: { wood: 3, stone: 2 } },
  { cat: "Ferramentas", id: "stone_pickaxe", cost: { wood: 3, stone: 3 } },
  { cat: "Ferramentas", id: "hammer", cost: { wood: 5, stone: 4, fiber: 2 } },
  { cat: "Ferramentas", id: "iron_axe", cost: { wood: 3, iron: 6 } },
  { cat: "Ferramentas", id: "iron_pickaxe", cost: { wood: 3, iron: 5 } },
  { cat: "Armas", id: "wood_sword", cost: { wood: 4 } },
  { cat: "Armas", id: "stone_sword", cost: { wood: 2, stone: 3 } },
  { cat: "Armas", id: "stone_spear", cost: { wood: 3, stone: 2, fiber: 1 } },
  { cat: "Armas", id: "dagger", cost: { iron: 3, wood: 1 } },
  { cat: "Armas", id: "iron_sword", cost: { wood: 2, iron: 6 } },
  { cat: "Armas", id: "battle_axe", cost: { iron: 8, wood: 4 } },
  { cat: "Armas", id: "war_hammer", cost: { iron: 10, stone: 4, wood: 3 } },
  { cat: "Armas", id: "iron_greatsword", cost: { iron: 14, leather: 2 } },
  {
    cat: "Armas",
    id: "frost_sword",
    cost: { iron: 4, ice_shard: 5, leather: 1 },
  },
  { cat: "Armas", id: "obsidian_sword", cost: { iron: 4, obsidian: 6 } },
  { cat: "Armas", id: "magic_staff", cost: { wood: 6, crystal: 3, fiber: 2 } },
  { cat: "Escudos", id: "wood_shield", cost: { wood: 8, fiber: 2 } },
  { cat: "Escudos", id: "iron_shield", cost: { wood: 4, iron: 8, leather: 2 } },
  { cat: "Armadura de couro", id: "leather_cap", cost: { leather: 4 } },
  { cat: "Armadura de couro", id: "leather_tunic", cost: { leather: 8 } },
  { cat: "Armadura de couro", id: "leather_gloves", cost: { leather: 3 } },
  { cat: "Armadura de couro", id: "leather_boots", cost: { leather: 4 } },
  { cat: "Armadura de ferro", id: "iron_helmet", cost: { iron: 5 } },
  {
    cat: "Armadura de ferro",
    id: "iron_chest",
    cost: { iron: 10, leather: 2 },
  },
  {
    cat: "Armadura de ferro",
    id: "iron_gauntlets",
    cost: { iron: 4, leather: 1 },
  },
  {
    cat: "Armadura de ferro",
    id: "iron_greaves",
    cost: { iron: 5, leather: 1 },
  },
  { cat: "Comida e cura", id: "cooked_meat", cost: { meat: 1, wood: 1 } },
  { cat: "Comida e cura", id: "bandage", cost: { fiber: 3 }, count: 2 },
  { cat: "Comida e cura", id: "salve", cost: { herb: 3, fiber: 1 } },
  { cat: "Comida e cura", id: "stew", cost: { mushroom: 2, meat: 1 } },
  { cat: "Comida e cura", id: "potion", cost: { berry: 4, crystal: 1 } },
  { cat: "Comida e cura", id: "mana_potion", cost: { crystal: 1, herb: 2 } },
];

export type BuildId =
  | "wood_floor"
  | "stone_floor"
  | "wood_wall"
  | "stone_wall"
  | "door"
  | "gate"
  | "roof"
  | "tower"
  | "forge"
  | "campfire"
  | "bed"
  | "table"
  | "bookshelf"
  | "trophy"
  | "banner"
  | "farm";
export interface BuildPiece {
  id: BuildId;
  name: string;
  icon: string;
  desc: string;
  cost: Partial<Record<ItemId, number>>;
}
export const BUILD: BuildPiece[] = [
  {
    id: "wood_floor",
    name: "Piso de Madeira",
    icon: "🟫",
    desc: "Piso de 2 x 2 m.",
    cost: { wood: 4 },
  },
  {
    id: "stone_floor",
    name: "Piso de Pedra",
    icon: "⬜",
    desc: "Piso de 2 x 2 m.",
    cost: { stone: 4 },
  },
  {
    id: "wood_wall",
    name: "Parede de Madeira",
    icon: "🧱",
    desc: "Parede de 2 m, encaixa nas bordas.",
    cost: { wood: 6 },
  },
  {
    id: "stone_wall",
    name: "Parede / Muralha de Pedra",
    icon: "🏰",
    desc: "Forte, serve de muralha.",
    cost: { stone: 6 },
  },
  {
    id: "door",
    name: "Porta",
    icon: "🚪",
    desc: "Parede com passagem.",
    cost: { wood: 6, fiber: 1 },
  },
  {
    id: "gate",
    name: "Portão de Pedra",
    icon: "⛩️",
    desc: "Passagem larga entre dois pilares.",
    cost: { stone: 10, wood: 4 },
  },
  {
    id: "roof",
    name: "Telhado",
    icon: "🏠",
    desc: "Cobre uma casa (altura das paredes).",
    cost: { wood: 5 },
  },
  {
    id: "tower",
    name: "Torre de Vigia",
    icon: "🗼",
    desc: "Torre de pedra com ameias.",
    cost: { stone: 30, wood: 10 },
  },
  {
    id: "forge",
    name: "Forja de Ferreiro",
    icon: "⚒️",
    desc: "Forja decorativa brilhante.",
    cost: { stone: 20, iron: 5 },
  },
  {
    id: "campfire",
    name: "Fogueira",
    icon: "🔥",
    desc: "Ilumina a noite.",
    cost: { wood: 5, stone: 3 },
  },
  {
    id: "bed",
    name: "Cama",
    icon: "🛏️",
    desc: "Decoração.",
    cost: { wood: 6, fiber: 6 },
  },
  {
    id: "table",
    name: "Mesa",
    icon: "🪑",
    desc: "Decoração.",
    cost: { wood: 6 },
  },
  {
    id: "bookshelf",
    name: "Estante (Biblioteca)",
    icon: "📚",
    desc: "Decoração.",
    cost: { wood: 8, leather: 2 },
  },
  {
    id: "trophy",
    name: "Pedestal de Troféu",
    icon: "🏆",
    desc: "Sala de troféus.",
    cost: { stone: 6, bone: 2 },
  },
  {
    id: "banner",
    name: "Estandarte",
    icon: "🚩",
    desc: "Decoração.",
    cost: { wood: 3, fiber: 4 },
  },
  {
    id: "farm",
    name: "Canteiro (Fazenda)",
    icon: "🌱",
    desc: "Terra fofa para plantação.",
    cost: { wood: 4, fiber: 2 },
  },
];

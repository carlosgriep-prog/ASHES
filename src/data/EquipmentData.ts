export type ResourceId = "wood" | "stone" | "iron" | "fiber";
export type ItemId =
  | "axe"
  | "pickaxe"
  | "sword"
  | "shield"
  | "helmet"
  | "chest"
  | "gauntlets"
  | "greaves"
  | "cape";
export type Cost = Partial<Record<ResourceId, number>>;

export const RESOURCE_IDS: ResourceId[] = ["wood", "stone", "iron", "fiber"];
export const RESOURCE_NAMES: Record<ResourceId, string> = {
  wood: "Madeira",
  stone: "Pedra",
  iron: "Minério de Ferro",
  fiber: "Fibra",
};

export interface Recipe {
  id: ItemId;
  name: string;
  desc: string;
  cost: Cost;
}

/** A posição na lista é a tecla numérica do menu de criação (1 a 9). */
export const RECIPES: Recipe[] = [
  {
    id: "axe",
    name: "Machado de Pedra",
    desc: "Triplica a madeira coletada.",
    cost: { wood: 3, stone: 2 },
  },
  {
    id: "pickaxe",
    name: "Picareta de Pedra",
    desc: "Permite minerar ferro.",
    cost: { wood: 3, stone: 3 },
  },
  {
    id: "sword",
    name: "Espada de Ferro",
    desc: "Sua primeira arma de verdade.",
    cost: { iron: 4, wood: 2 },
  },
  {
    id: "shield",
    name: "Escudo de Madeira",
    desc: "Permite bloquear golpes.",
    cost: { wood: 8, iron: 1 },
  },
  {
    id: "helmet",
    name: "Elmo de Ferro",
    desc: "Protege a cabeça.",
    cost: { iron: 3 },
  },
  {
    id: "chest",
    name: "Peitoral de Ferro",
    desc: "Peitoral e ombreiras.",
    cost: { iron: 8, fiber: 2 },
  },
  {
    id: "gauntlets",
    name: "Manoplas de Ferro",
    desc: "Protegem braços e mãos.",
    cost: { iron: 3, fiber: 2 },
  },
  {
    id: "greaves",
    name: "Grevas de Ferro",
    desc: "Protegem pernas e botas.",
    cost: { iron: 4, fiber: 2 },
  },
  {
    id: "cape",
    name: "Capa de Fibra",
    desc: "Uma capa ao vento.",
    cost: { fiber: 6 },
  },
];

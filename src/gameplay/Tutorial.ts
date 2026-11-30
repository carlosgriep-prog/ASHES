import type { PlayerController } from '../player/PlayerController';
import type { ItemId } from '../data/ItemData';

export type NodeKind = 'tree' | 'rock' | 'ore';
export type TargetKind = NodeKind | 'mob';
type CounterKey = keyof PlayerController['counters'];

interface Step {
  id: string;
  title: string;
  text: string;
  keys: string;
  target?: (p: PlayerController) => TargetKind | null;
  done: (t: Tutorial) => boolean;
}

const STEPS: Step[] = [
  { id: 'move', title: 'Movimento', text: 'Você acordou sem nada, nem lembrança. Ande um pouco para sentir o corpo.',
    keys: 'W A S D', done: (t) => t.delta('moveDist') >= 8 },
  { id: 'look', title: 'Câmera', text: 'Mova o mouse para olhar ao redor.',
    keys: 'MOUSE', done: (t) => t.delta('look') >= 2 },
  { id: 'sprint', title: 'Correr', text: 'Segure Shift enquanto anda para correr. Correr gasta Vigor (a barra verde).',
    keys: 'SHIFT + W', done: (t) => t.delta('sprint') >= 1.5 },
  { id: 'jump', title: 'Pular', text: 'Aperte Espaço para pular. Pular também gasta um pouco de Vigor.',
    keys: 'ESPAÇO', done: (t) => t.delta('jumps') >= 2 },
  { id: 'roll', title: 'Esquiva', text: 'Aperte Q para rolar. No meio do rolamento você não é atingido.',
    keys: 'Q', done: (t) => t.delta('rolls') >= 1 },
  { id: 'wood', title: 'Coletar madeira', text: 'Siga a seta até uma árvore e aperte E várias vezes. Sem ferramenta rende pouco. Junte 3 madeiras.',
    keys: 'E', target: () => 'tree', done: (t) => t.player.inv.count('wood') >= 3 || t.player.owns('stone_axe') },
  { id: 'stone', title: 'Coletar pedra', text: 'Agora vá até uma rocha e aperte E. Junte 2 pedras.',
    keys: 'E', target: () => 'rock', done: (t) => t.player.inv.count('stone') >= 2 || t.player.owns('stone_axe') },
  { id: 'inv', title: 'Inventário', text: 'Abra o inventário. Os 8 espaços de baixo são a barra de acesso rápido: use os números 1 a 8 para escolher o que fica na sua mão.',
    keys: 'I', done: (t) => t.delta('invOpens') >= 1 },
  { id: 'craftopen', title: 'Menu de criação', text: 'Agora abra o menu de criação.',
    keys: 'C', done: (t) => t.delta('craftOpens') >= 1 },
  { id: 'axe', title: 'Seu primeiro machado', text: 'Clique em "Criar" no Machado de Pedra (3 madeiras + 2 pedras). Depois feche o menu.',
    keys: 'MOUSE', target: (p) => (p.inv.count('wood') < 3 ? 'tree' : p.inv.count('stone') < 2 ? 'rock' : null),
    done: (t) => t.player.owns('stone_axe') },
  { id: 'holdaxe', title: 'Pegar na mão', text: 'Aperte o número do espaço onde está o machado (veja a barra de baixo).',
    keys: '1 - 8', done: (t) => t.player.heldId === 'stone_axe' },
  { id: 'useaxe', title: 'Usar o machado', text: 'Com o machado na mão, colete de uma árvore duas vezes. Veja quanto mais madeira você ganha.',
    keys: 'E', target: () => 'tree', done: (t) => t.delta('axeGathers') >= 2 },
  { id: 'pick', title: 'Picareta de Pedra', text: 'Junte 3 madeiras e 3 pedras e crie a Picareta de Pedra (menu C). Com ela você coleta mais pedra.',
    keys: 'C', target: (p) => (p.inv.count('wood') < 3 ? 'tree' : p.inv.count('stone') < 3 ? 'rock' : null),
    done: (t) => t.player.owns('stone_pickaxe') },
  { id: 'usepick', title: 'Usar a picareta', text: 'Coloque a picareta na mão (números 1 a 8) e colete de uma rocha duas vezes.',
    keys: 'E', target: () => 'rock', done: (t) => t.delta('pickGathers') >= 2 },
  { id: 'sword', title: 'Espada de Pedra', text: 'Junte 2 madeiras e 3 pedras e crie a Espada de Pedra (menu C).',
    keys: 'C', target: (p) => (p.inv.count('wood') < 2 ? 'tree' : p.inv.count('stone') < 3 ? 'rock' : null),
    done: (t) => t.player.owns('stone_sword') },
  { id: 'fight', title: 'Primeira caçada', text: 'Um lobo está chegando! Coloque a espada na mão e ataque com o botão esquerdo. Use Q para desviar.',
    keys: 'BOTÃO ESQUERDO', target: () => 'mob', done: (t) => t.delta('kills') >= 1 },
  { id: 'map', title: 'Mapa', text: 'Abra o mapa. Ele revela só o que você já explorou. Clique nele para marcar um local e dar um nome.',
    keys: 'M', done: (t) => t.delta('markers') >= 1 },
];

const LEATHER_PIECES: ItemId[] = ['leather_cap', 'leather_tunic', 'leather_gloves', 'leather_boots'];

export class Tutorial {
  finished = false;
  elapsed = 0;
  private idx = 0;
  private waiting = 0;
  private hideT = 0;
  private phase: 'main' | 'idle' | 'leather' | 'done' = 'main';
  private snap: PlayerController['counters'];
  private root = document.getElementById('tutorial')!;
  private tTitle = document.getElementById('tTitle')!;
  private tText = document.getElementById('tText')!;
  private tKeys = document.getElementById('tKeys')!;
  private tStep = document.getElementById('tStep')!;

  constructor(readonly player: PlayerController) {
    this.snap = { ...player.counters };
    this.show();
  }

  delta(k: CounterKey): number { return this.player.counters[k] - this.snap[k]; }

  get stepId(): string { return this.phase === 'main' ? STEPS[this.idx].id : ''; }

  get activeTarget(): TargetKind | null {
    if (this.phase !== 'main') return null;
    const f = STEPS[this.idx].target;
    return f ? f(this.player) : null;
  }

  skip(): void {
    if (this.phase === 'main') this.finishMain();
    else if (this.phase === 'leather') { this.phase = 'done'; this.root.style.display = 'none'; }
  }

  update(dt: number): void {
    if (this.phase === 'main') {
      this.elapsed += dt;
      if (this.waiting > 0) {
        this.waiting -= dt;
        if (this.waiting <= 0) this.next();
        return;
      }
      if (STEPS[this.idx].done(this)) { this.waiting = 0.9; this.root.classList.add('ok'); }
    } else if (this.phase === 'idle') {
      if (this.player.inv.count('leather') >= 4) this.showLeather();
    } else if (this.phase === 'leather') {
      if (this.hideT > 0) {
        this.hideT -= dt;
        if (this.hideT <= 0) { this.phase = 'done'; this.root.style.display = 'none'; }
      } else if (LEATHER_PIECES.some((id) => this.player.owns(id))) {
        this.root.classList.add('ok');
        this.hideT = 1.5;
      }
    }
  }

  private next(): void {
    this.idx++;
    if (this.idx >= STEPS.length) { this.finishMain(); return; }
    this.snap = { ...this.player.counters };
    this.elapsed = 0;
    this.root.classList.remove('ok');
    this.show();
  }

  private finishMain(): void {
    this.finished = true;
    this.phase = 'idle';
    this.root.style.display = 'none';
    this.root.classList.remove('ok');
  }

  private showLeather(): void {
    this.phase = 'leather';
    this.tTitle.textContent = 'Armadura de couro';
    this.tText.textContent = 'Você juntou couro! Abra a Criação (C) e crie o Capuz, o Gibão, as Luvas e as Botas de Couro. Cada peça é equipada sozinha e reduz o dano que você recebe.';
    this.tKeys.textContent = 'C';
    this.tStep.textContent = '✦';
    this.root.classList.remove('ok');
    this.root.style.display = 'block';
  }

  private show(): void {
    const s = STEPS[this.idx];
    this.tTitle.textContent = s.title;
    this.tText.textContent = s.text;
    this.tKeys.textContent = s.keys;
    this.tStep.textContent = `${this.idx + 1} / ${STEPS.length}`;
  }
}
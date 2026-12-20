import Phaser from "phaser";
import type { Direction, GameCommand, GridCoordinate, UnitSelector } from "./command-parser";

type UnitKind = "infantry" | "tank" | "enemy";
type Unit = {
  id: string;
  teamId: number;
  shortName: string;
  name: string;
  kind: UnitKind;
  x: number;
  y: number;
  targetX: number | null;
  targetY: number | null;
  hp: number;
  maxHp: number;
  speed: number;
  range: number;
  damage: number;
  cooldown: number;
  stance: "advance" | "normal" | "dug-in" | "aggressive";
  engaged: boolean;
  alive: boolean;
};
type Spawn = { x: number; y: number; name: string };
type MissionDefinition = {
  id: string;
  title: string;
  summary: string;
  objective: { x: number; y: number };
  enemies: Spawn[];
};

export type BattleState = {
  paused: boolean;
  complete: boolean;
  missionTitle: string;
  difficulty: string;
  friendlyCount: number;
  hostileCount: number;
  capturePercent: number;
  elapsedSeconds: number;
};

const WIDTH = 1000;
const HEIGHT = 650;
const missions: MissionDefinition[] = [
  {
    id: "northern-relay",
    title: "OPERATION NORTHERN RELAY",
    summary: "Secure the northern relay station and hold the area for 15 seconds.",
    objective: { x: 790, y: 315 },
    enemies: [
      { x: 690, y: 185, name: "Hostile recon" },
      { x: 815, y: 315, name: "Defence team" },
      { x: 700, y: 485, name: "Armoured patrol" }
    ]
  },
  {
    id: "river-crossing",
    title: "OPERATION RIVER CROSSING",
    summary: "Clear the eastern crossing and secure the bridge approach for 15 seconds.",
    objective: { x: 785, y: 155 },
    enemies: [
      { x: 660, y: 140, name: "Bridge guards" },
      { x: 825, y: 255, name: "Mechanised patrol" },
      { x: 665, y: 420, name: "Reserve section" },
      { x: 850, y: 500, name: "Heavy weapons" }
    ]
  },
  {
    id: "black-winter",
    title: "OPERATION BLACK WINTER",
    summary: "Break through the fortified line and secure the southern command post.",
    objective: { x: 790, y: 500 },
    enemies: [
      { x: 675, y: 140, name: "Northern defence" },
      { x: 825, y: 250, name: "Mobile reserve" },
      { x: 700, y: 440, name: "Command guard" },
      { x: 850, y: 545, name: "Heavy armour" },
      { x: 565, y: 535, name: "Flanking squad" }
    ]
  }
];
const difficultyScale: Record<string, number> = { easy: 0.72, standard: 1, hard: 1.35, impossible: 1.85 };

export class BattlefieldScene extends Phaser.Scene {
  onStateChange?: (state: BattleState) => void;
  onMissionComplete?: (missionId: string) => void;
  private graphics?: Phaser.GameObjects.Graphics;
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private friendly: Unit[] = [];
  private hostile: Unit[] = [];
  private mission = missions[0];
  private difficulty = "standard";
  private paused = true;
  private complete = false;
  private elapsedSeconds = 0;
  private captureSeconds = 0;
  private stateRefresh = 0;

  constructor() { super("Battlefield"); }

  create(): void {
    this.graphics = this.add.graphics();
    this.createMapLabels();
    this.resetScenario();
  }

  update(_time: number, delta: number): void {
    if (this.paused || this.complete) return;
    const step = Math.min(delta, 50) / 1000;
    this.elapsedSeconds += step;
    this.updateMovement(step);
    this.updateCombat(delta);
    this.updateCapture(step);
    this.drawBattlefield();
    this.stateRefresh += delta;
    if (this.stateRefresh >= 250) {
      this.stateRefresh = 0;
      this.notifyState();
    }
  }

  pauseForCommand(): void {
    if (this.complete || this.paused) return;
    this.paused = true;
    this.notifyState();
  }

  setMission(missionId: string, difficulty: string): void {
    this.mission = missions.find((item) => item.id === missionId) ?? missions[0];
    this.difficulty = difficultyScale[difficulty] ? difficulty : "standard";
    if (this.graphics) this.resetScenario();
  }

  handleCommand(command: GameCommand): string {
    if (command.type === "resume") {
      if (this.complete) return "This operation is complete. Restart the operation to play again.";
      this.paused = false;
      this.notifyState();
      return "Battle resumed. Good hunting.";
    }
    if (command.type === "pause") {
      this.paused = true;
      this.notifyState();
      return "Tactical pause engaged. Time will not advance.";
    }
    if (command.type === "restart") {
      this.resetScenario();
      return "Operation reset. All units restored and the battlefield is paused.";
    }
    if (command.type === "status") return this.getStatusReport();
    if (command.type === "help") {
      return "Orders: “Team 2 north east”, “Section 3 dig in”, “Deploy all tanks west”, “All units attack”, “Team 1 hold position”, “status report”, “pause” and “resume”.";
    }
    if (command.type === "unknown") {
      return "Order not recognised. Try “help” for supported commands. The battlefield remains paused.";
    }

    this.paused = true;
    const targets = this.selectUnits(command.selector).filter((unit) => unit.alive);
    if (targets.length === 0) {
      this.notifyState();
      return "No active units match that selection.";
    }

    if (command.type === "move") {
      const destination = command.destination.kind === "direction"
        ? this.directionPoint(command.destination.direction)
        : this.gridPoint(command.destination.coordinate);
      const destinationDescription = command.destination.kind === "direction"
        ? command.destination.direction
        : "grid " + command.destination.coordinate.row + command.destination.coordinate.column;
      targets.forEach((unit, index) => {
        const offset = (index - (targets.length - 1) / 2) * 24;
        unit.targetX = Phaser.Math.Clamp(destination.x + offset, 50, WIDTH - 50);
        unit.targetY = Phaser.Math.Clamp(destination.y + offset * 0.45, 70, HEIGHT - 60);
        unit.stance = "advance";
      });
      this.drawBattlefield();
      this.notifyState();
      return targets.length + " unit" + (targets.length === 1 ? "" : "s") + " ordered to move to " + destinationDescription + ". Tanks can fire while advancing; infantry will halt only when enemies get very close. Simulation paused; say “resume” when ready.";
    }
    if (command.type === "dig-in") {
      targets.forEach((unit) => {
        unit.targetX = null;
        unit.targetY = null;
        unit.stance = "dug-in";
      });
      this.drawBattlefield();
      this.notifyState();
      return targets.length + " unit" + (targets.length === 1 ? "" : "s") + " digging in. Defensive posture established.";
    }
    if (command.type === "stop") {
      targets.forEach((unit) => {
        unit.targetX = null;
        unit.targetY = null;
        unit.stance = "normal";
      });
      this.drawBattlefield();
      this.notifyState();
      return targets.length + " unit" + (targets.length === 1 ? "" : "s") + " ordered to hold position.";
    }
    if (command.type === "attack") {
      targets.forEach((unit) => {
        unit.targetX = null;
        unit.targetY = null;
        unit.stance = "aggressive";
      });
      this.drawBattlefield();
      this.notifyState();
      return targets.length + " unit" + (targets.length === 1 ? "" : "s") + " ordered to engage hostile forces.";
    }
    this.notifyState();
    return "Order processed.";
  }

  getState(): BattleState {
    return {
      paused: this.paused,
      complete: this.complete,
      missionTitle: this.mission.title,
      difficulty: this.difficulty,
      friendlyCount: this.friendly.filter((unit) => unit.alive).length,
      hostileCount: this.hostile.filter((unit) => unit.alive).length,
      capturePercent: Math.min(100, Math.round((this.captureSeconds / 15) * 100)),
      elapsedSeconds: Math.floor(this.elapsedSeconds)
    };
  }

  private resetScenario(): void {
    this.paused = true;
    this.complete = false;
    this.elapsedSeconds = 0;
    this.captureSeconds = 0;
    this.stateRefresh = 0;
    this.labels.forEach((label) => label.destroy());
    this.labels.clear();

    this.friendly = [
      this.createUnit("team-1", 1, "1", "Recon squad", "infantry", 150, 145, 100, 76, 165, 11, 0),
      this.createUnit("team-2", 2, "2", "Rifle section", "infantry", 165, 305, 115, 72, 175, 12, 0),
      this.createUnit("team-3", 3, "3", "Vanguard armour", "tank", 175, 485, 190, 58, 260, 26, 0),
      this.createUnit("team-4", 4, "4", "Combat engineers", "infantry", 285, 390, 105, 68, 160, 10, 0)
    ];

    const scale = difficultyScale[this.difficulty];
    const extraEnemies = this.difficulty === "impossible" ? 2 : this.difficulty === "hard" ? 1 : 0;
    const spawns = this.mission.enemies.concat(
      this.mission.enemies.slice(0, extraEnemies).map((spawn, index) => ({
        x: Phaser.Math.Clamp(spawn.x + (index + 1) * 36, 80, WIDTH - 60),
        y: Phaser.Math.Clamp(spawn.y + (index + 1) * 42, 60, HEIGHT - 50),
        name: "Reinforcement"
      }))
    );
    this.hostile = spawns.map((spawn, index) =>
      this.createUnit("enemy-" + (index + 1), 0, "E" + (index + 1), spawn.name, "enemy",
        spawn.x, spawn.y, 90 * scale, 46, 185, 8 * scale, 0)
    );
    this.createUnitLabels();
    this.drawBattlefield();
    this.notifyState();
  }

  private createUnit(
    id: string, teamId: number, shortName: string, name: string, kind: UnitKind,
    x: number, y: number, hp: number, speed: number, range: number, damage: number, cooldown: number
  ): Unit {
    return {
      id, teamId, shortName, name, kind, x, y, targetX: null, targetY: null,
      hp, maxHp: hp, speed, range, damage, cooldown, stance: "normal", engaged: false, alive: true
    };
  }

  private createMapLabels(): void {
    const style = { fontFamily: "Arial, sans-serif", fontSize: "12px", color: "#9bb2a4", fontStyle: "bold" };
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].forEach((number, index) => {
      this.add.text(114 + index * 88, 52, number, style).setOrigin(0.5).setAlpha(0.85);
    });
    ["A", "B", "C", "D", "E"].forEach((letter, index) => {
      this.add.text(50, 127.5 + index * 105, letter, style).setOrigin(0.5).setAlpha(0.85);
    });
  }

  private createUnitLabels(): void {
    [...this.friendly, ...this.hostile].forEach((unit) => {
      const color = unit.kind === "enemy" ? "#ffd9d3" : "#e4f4d6";
      const label = this.add.text(unit.x, unit.y, unit.shortName, {
        fontFamily: "Arial, sans-serif", fontSize: unit.kind === "tank" ? "15px" : "13px",
        color, fontStyle: "bold", stroke: "#101817", strokeThickness: 3
      }).setOrigin(0.5);
      this.labels.set(unit.id, label);
    });
  }

  getTeamRoster(): { teamId: number; name: string; available: boolean }[] {
    return this.friendly.map((unit) => ({ teamId: unit.teamId, name: unit.name, available: unit.alive }));
  }

  private selectUnits(selector: UnitSelector): Unit[] {
    if (selector.kind === "team") return this.friendly.filter((unit) => unit.teamId === selector.teamId);
    if (selector.kind === "type") {
      return this.friendly.filter((unit) => selector.unitType === "tank" ? unit.kind === "tank" : unit.kind === "infantry");
    }
    return this.friendly;
  }

  private gridPoint(coordinate: GridCoordinate): { x: number; y: number } {
    const rowIndex = coordinate.row.charCodeAt(0) - "A".charCodeAt(0);
    return { x: 70 + (coordinate.column - 0.5) * 88, y: 75 + (rowIndex + 0.5) * 105 };
  }

  private directionPoint(direction: Direction): { x: number; y: number } {
    const points: Record<Direction, { x: number; y: number }> = {
      north: { x: 500, y: 105 }, "north-east": { x: 830, y: 120 },
      east: { x: 900, y: 325 }, "south-east": { x: 830, y: 545 },
      south: { x: 500, y: 570 }, "south-west": { x: 175, y: 545 },
      west: { x: 105, y: 325 }, "north-west": { x: 175, y: 120 }
    };
    return points[direction];
  }

  private updateMovement(step: number): void {
    [...this.friendly, ...this.hostile].forEach((unit) => {
      if (!unit.alive) return;

      if (unit.kind !== "enemy") {
        // Engagement controls the combat indicator, not movement. Tanks can
        // keep advancing while firing; infantry only halt when an enemy is
        // dangerously close. A wider exit radius prevents the indicator flickering.
        const nearestEnemyDistance = this.hostile
          .filter((enemy) => enemy.alive)
          .reduce((nearest, enemy) =>
            Math.min(nearest, Phaser.Math.Distance.Between(unit.x, unit.y, enemy.x, enemy.y)),
            Number.POSITIVE_INFINITY
          );
        const contactRange = unit.engaged ? unit.range + 25 : Math.max(90, unit.range - 5);
        unit.engaged = nearestEnemyDistance <= contactRange;

        const infantryStopRange = 55;
        if (unit.kind === "infantry" && nearestEnemyDistance <= infantryStopRange) return;
      }

      if (unit.targetX === null || unit.targetY === null) return;
      const dx = unit.targetX - unit.x;
      const dy = unit.targetY - unit.y;
      const distance = Math.hypot(dx, dy);
      const travel = unit.speed * step;
      if (distance <= travel || distance < 2) {
        unit.x = unit.targetX;
        unit.y = unit.targetY;
        unit.targetX = null;
        unit.targetY = null;
      } else {
        unit.x += (dx / distance) * travel;
        unit.y += (dy / distance) * travel;
      }
    });
  }

  private updateCombat(delta: number): void {
    const allUnits = [...this.friendly, ...this.hostile];
    allUnits.forEach((unit) => {
      if (!unit.alive) return;
      unit.cooldown -= delta;
      const enemies = unit.kind === "enemy" ? this.friendly : this.hostile;
      const attackRange = unit.stance === "aggressive" ? unit.range * 1.4 : unit.range;
      const target = enemies
        .filter((enemy) => enemy.alive)
        .map((enemy) => ({ enemy, distance: Phaser.Math.Distance.Between(unit.x, unit.y, enemy.x, enemy.y) }))
        .filter((entry) => entry.distance <= attackRange)
        .sort((a, b) => a.distance - b.distance)[0]?.enemy;
      if (target && unit.cooldown <= 0) {
        const coverMultiplier = target.stance === "dug-in" ? 0.42 : 1;
        const aggressionBonus = unit.stance === "aggressive" ? 1.25 : 1;
        target.hp -= unit.damage * aggressionBonus * coverMultiplier;
        unit.cooldown = unit.kind === "tank" ? 1150 : 1450;
        if (target.hp <= 0) {
          target.hp = 0;
          target.alive = false;
        }
      }
    });
    if (this.friendly.every((unit) => !unit.alive)) {
      this.complete = true;
      this.paused = true;
      this.notifyState();
    }
  }

  private updateCapture(step: number): void {
    const objective = this.mission.objective;
    const friendOnPoint = this.friendly.some(
      (unit) => unit.alive && Phaser.Math.Distance.Between(unit.x, unit.y, objective.x, objective.y) < 105
    );
    const enemyOnPoint = this.hostile.some(
      (unit) => unit.alive && Phaser.Math.Distance.Between(unit.x, unit.y, objective.x, objective.y) < 115
    );
    if (friendOnPoint && !enemyOnPoint) {
      this.captureSeconds = Math.min(15, this.captureSeconds + step);
      if (this.captureSeconds >= 15) {
        this.complete = true;
        this.paused = true;
        this.onMissionComplete?.(this.mission.id);
        this.notifyState();
      }
    }
  }

  private drawBattlefield(): void {
    if (!this.graphics) return;
    const g = this.graphics;
    g.clear();
    g.fillStyle(0x172522, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);
    g.lineStyle(1, 0x496157, 0.5);
    for (let column = 0; column <= 10; column++) g.lineBetween(70 + column * 88, 75, 70 + column * 88, 600);
    for (let row = 0; row <= 5; row++) g.lineBetween(70, 75 + row * 105, 950, 75 + row * 105);

    g.lineStyle(17, 0x2a3933, 0.95);
    g.lineBetween(60, 575, 390, 420);
    g.lineBetween(390, 420, 585, 305);
    g.lineBetween(585, 305, 945, 175);
    g.lineStyle(2, 0x657a6c, 0.38);
    g.lineBetween(60, 575, 390, 420);
    g.lineBetween(390, 420, 585, 305);
    g.lineBetween(585, 305, 945, 175);

    const cover = [
      [375, 155, 32], [440, 180, 20], [515, 150, 27], [440, 525, 35],
      [540, 500, 24], [610, 420, 26], [305, 255, 18], [570, 245, 17],
      [920, 410, 28], [335, 540, 18]
    ];
    cover.forEach(([x, y, radius]) => {
      g.fillStyle(0x34483a, 0.75);
      g.fillCircle(x, y, radius);
      g.lineStyle(2, 0x4a604d, 0.55);
      g.strokeCircle(x, y, radius);
    });

    this.friendly.filter((unit) => unit.alive && unit.targetX !== null && unit.targetY !== null).forEach((unit) => {
      g.lineStyle(2, 0xa7c98b, 0.45);
      g.lineBetween(unit.x, unit.y, unit.targetX!, unit.targetY!);
      g.strokeRect(unit.targetX! - 7, unit.targetY! - 7, 14, 14);
    });

    const objective = this.mission.objective;
    g.fillStyle(0x8cbf6a, 0.09);
    g.fillCircle(objective.x, objective.y, 112);
    g.lineStyle(3, 0x9bc47c, 0.8);
    g.strokeCircle(objective.x, objective.y, 112);
    g.lineStyle(1, 0xc2d5a6, 0.3);
    g.strokeCircle(objective.x, objective.y, 83);
    g.fillStyle(0x9bc47c, 0.9);
    g.fillCircle(objective.x, objective.y, 5);

    [...this.friendly, ...this.hostile].forEach((unit) => {
      const isEnemy = unit.kind === "enemy";
      const label = this.labels.get(unit.id);
      label?.setVisible(unit.alive);
      if (!unit.alive) return;
      const color = isEnemy ? 0xd65f54 : unit.kind === "tank" ? 0xd4a85f : 0x8fbd74;
      const radius = unit.kind === "tank" ? 22 : 17;

      if (unit.stance === "dug-in") {
        g.lineStyle(3, 0xc5df9b, 0.9);
        g.strokeCircle(unit.x, unit.y, radius + 8);
      }
      if (unit.engaged) {
        g.lineStyle(3, 0xe6a45f, 0.95);
        g.strokeCircle(unit.x, unit.y, radius + 13);
      }
      if (unit.kind === "tank") {
        g.fillStyle(color, 0.95);
        g.fillRect(unit.x - 19, unit.y - 14, 38, 28);
        g.fillStyle(0x26342d, 1);
        g.fillRect(unit.x - 4, unit.y - 3, 23, 6);
      } else {
        g.fillStyle(color, 0.96);
        g.fillCircle(unit.x, unit.y, radius);
        g.lineStyle(2, isEnemy ? 0xffb0a7 : 0xd6e8c5, 0.8);
        g.strokeCircle(unit.x, unit.y, radius);
      }
      label?.setPosition(unit.x, unit.y);

      const barWidth = unit.kind === "tank" ? 48 : 40;
      const barY = unit.y + radius + 8;
      g.fillStyle(0x09110f, 0.9);
      g.fillRect(unit.x - barWidth / 2, barY, barWidth, 5);
      g.fillStyle(isEnemy ? 0xe16b5e : 0x9dcc79, 1);
      g.fillRect(unit.x - barWidth / 2, barY, barWidth * (unit.hp / unit.maxHp), 5);
    });

    if (this.complete) {
      g.fillStyle(0x08100e, 0.55);
      g.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  private getStatusReport(): string {
    const friendly = this.friendly.filter((unit) => unit.alive).length;
    const hostile = this.hostile.filter((unit) => unit.alive).length;
    const engaged = this.friendly.filter((unit) => unit.alive && unit.engaged).length;
    const percent = Math.round((this.captureSeconds / 15) * 100);
    return "Situation report: " + friendly + " friendly units operational; " + hostile +
      " hostile units remain; " + engaged + " friendly units in contact. Objective secured " + percent + "%. " +
      (this.paused ? "Simulation paused." : "Simulation running.");
  }

  private notifyState(): void {
    this.onStateChange?.(this.getState());
  }
}

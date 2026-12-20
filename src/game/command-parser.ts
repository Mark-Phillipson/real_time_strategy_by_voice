export type Direction =
  | "north"
  | "north-east"
  | "east"
  | "south-east"
  | "south"
  | "south-west"
  | "west"
  | "north-west";

export type GridCoordinate = {
  row: "A" | "B" | "C" | "D" | "E";
  column: number;
};

export type UnitSelector =
  | { kind: "all" }
  | { kind: "team"; teamId: number }
  | { kind: "type"; unitType: "infantry" | "tank" };

export type MoveDestination =
  | { kind: "direction"; direction: Direction }
  | { kind: "grid"; coordinate: GridCoordinate };

export type GameCommand =
  | { type: "move"; selector: UnitSelector; destination: MoveDestination }
  | { type: "dig-in"; selector: UnitSelector }
  | { type: "attack"; selector: UnitSelector }
  | { type: "stop"; selector: UnitSelector }
  | { type: "resume" }
  | { type: "pause" }
  | { type: "status" }
  | { type: "help" }
  | { type: "restart" }
  | { type: "unknown"; original: string };

const numberWords: Record<string, number> = {
  one: 1, first: 1, two: 2, second: 2, three: 3, third: 3,
  four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6,
  seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9,
  ten: 10, tenth: 10
};

function parseNumber(value: string): number | undefined {
  return /^\d+$/.test(value) ? Number(value) : numberWords[value];
}

function parseSelector(text: string): UnitSelector {
  const teamMatch = text.match(/\b(?:team|section|squad)\s+(one|first|two|second|three|third|four|fourth|[1-4])\b/);
  if (teamMatch) {
    const teamId = parseNumber(teamMatch[1]);
    if (teamId) return { kind: "team", teamId };
  }
  if (/\b(?:all\s+)?tanks?\b/.test(text)) return { kind: "type", unitType: "tank" };
  if (/\b(?:all\s+)?(?:infantry|infantries|riflemen|rifle\s+sections?)\b/.test(text)) {
    return { kind: "type", unitType: "infantry" };
  }
  return { kind: "all" };
}

function parseGridCoordinate(text: string): GridCoordinate | undefined {
  const match = text.match(
    /\b(?:grid\s+|to\s+)?([a-e])\s*(10|[1-9]|one|first|two|second|three|third|four|fourth|five|fifth|six|sixth|seven|seventh|eight|eighth|nine|ninth|ten|tenth)\b/
  );
  if (!match) return undefined;

  const column = parseNumber(match[2]);
  if (!column || column < 1 || column > 10) return undefined;

  return { row: match[1].toUpperCase() as GridCoordinate["row"], column };
}

function parseDirection(text: string): Direction | undefined {
  const match = text.match(/\b(north\s*[- ]?\s*east|north\s*[- ]?\s*west|south\s*[- ]?\s*east|south\s*[- ]?\s*west|north|east|south|west|northeast|northwest|southeast|southwest)\b/);
  if (!match) return undefined;
  const compact = match[1].toLowerCase().replace(/[\s-]/g, "");
  const directions: Record<string, Direction> = {
    north: "north", northeast: "north-east", east: "east", southeast: "south-east",
    south: "south", southwest: "south-west", west: "west", northwest: "north-west"
  };
  return directions[compact];
}

export function parseCommand(input: string): GameCommand {
  const text = input.toLowerCase().replace(/[’']/g, "").replace(/[.,!?]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return { type: "unknown", original: input };
  if (/^(resume|unpause|continue|resume battle|carry on)$/.test(text)) return { type: "resume" };
  if (/^(pause|pause battle|hold fire|tactical pause)$/.test(text)) return { type: "pause" };
  if (/^(status|status report|report status|situation report)$/.test(text)) return { type: "status" };
  if (/^(help|command help|orders)$/.test(text)) {
    return { type: "help" };
  }
  if (/^(restart|restart mission|restart operation|reset mission)$/.test(text)) return { type: "restart" };

  const selector = parseSelector(text);
  if (/\b(dig in|dig-in|entrench|fortify|take cover|defensive positions?)\b/.test(text)) {
    return { type: "dig-in", selector };
  }
  if (/\b(stop|halt|hold position|stay put)\b/.test(text)) return { type: "stop", selector };
  if (/\b(attack|engage|open fire|engage targets)\b/.test(text)) return { type: "attack", selector };

  const coordinate = parseGridCoordinate(text);
  if (coordinate) {
    return { type: "move", selector, destination: { kind: "grid", coordinate } };
  }

  const direction = parseDirection(text);
  if (direction) {
    return { type: "move", selector, destination: { kind: "direction", direction } };
  }

  return { type: "unknown", original: input };
}

export type ParsedUnit = 'each' | 'g' | 'ml' | 'pack' | 'bunch' | 'clove' | string;

export interface ParsedTextItem {
  lineNumber: number;
  rawText: string;
  name: string;
  quantity: number;
  unit: ParsedUnit;
  quantityExplicit: boolean;
  aisleHint: string | null;
}

export interface TextParseIssue {
  lineNumber: number;
  rawText: string;
  message: string;
}

export interface TextParseResult {
  items: ParsedTextItem[];
  issues: TextParseIssue[];
}

interface QuantityMatch {
  quantity: number;
  rest: string;
}

const quantityPattern = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;
const leadingQuantity = new RegExp(
  String.raw`^(?:(${quantityPattern})\s*(?:x\b)?|x\s*(${quantityPattern})\b)\s*(.*)$`,
  'i',
);
const trailingMultiplier = new RegExp(
  String.raw`^(.*?)\s+(?:x\s*(${quantityPattern})|(${quantityPattern})\s*x)\s*$`,
  'i',
);
const leadingMeasure = new RegExp(String.raw`^(${quantityPattern})\s*([a-z]+)\.?\s+(.+)$`, 'i');
const trailingMeasure = new RegExp(String.raw`^(.+?)\s+(${quantityPattern})\s*([a-z]+)\.?$`, 'i');
const unitPattern = /^([a-z]+)\b\.?\s*/i;
const commaNameQualifiers = new Set([
  'big', 'small', 'large', 'mini', 'chopped', 'diced', 'sliced', 'grated', 'whole',
  'fresh', 'frozen', 'ripe', 'green', 'red', 'white', 'brown', 'unsalted', 'salted',
  'smoked', 'boneless', 'skinless', 'optional',
]);

const unitAliases: Record<string, { unit: string; multiplier: number }> = {
  g: { unit: 'g', multiplier: 1 },
  gram: { unit: 'g', multiplier: 1 },
  grams: { unit: 'g', multiplier: 1 },
  kg: { unit: 'g', multiplier: 1000 },
  kilo: { unit: 'g', multiplier: 1000 },
  kilos: { unit: 'g', multiplier: 1000 },
  kilogram: { unit: 'g', multiplier: 1000 },
  kilograms: { unit: 'g', multiplier: 1000 },
  mg: { unit: 'g', multiplier: 0.001 },
  milligram: { unit: 'g', multiplier: 0.001 },
  milligrams: { unit: 'g', multiplier: 0.001 },
  ml: { unit: 'ml', multiplier: 1 },
  millilitre: { unit: 'ml', multiplier: 1 },
  millilitres: { unit: 'ml', multiplier: 1 },
  milliliter: { unit: 'ml', multiplier: 1 },
  milliliters: { unit: 'ml', multiplier: 1 },
  l: { unit: 'ml', multiplier: 1000 },
  litre: { unit: 'ml', multiplier: 1000 },
  litres: { unit: 'ml', multiplier: 1000 },
  liter: { unit: 'ml', multiplier: 1000 },
  liters: { unit: 'ml', multiplier: 1000 },
  pt: { unit: 'ml', multiplier: 568.26125 },
  pint: { unit: 'ml', multiplier: 568.26125 },
  pints: { unit: 'ml', multiplier: 568.26125 },
  tbsp: { unit: 'ml', multiplier: 15 },
  tablespoon: { unit: 'ml', multiplier: 15 },
  tablespoons: { unit: 'ml', multiplier: 15 },
  tsp: { unit: 'ml', multiplier: 5 },
  teaspoon: { unit: 'ml', multiplier: 5 },
  teaspoons: { unit: 'ml', multiplier: 5 },
  cup: { unit: 'ml', multiplier: 240 },
  cups: { unit: 'ml', multiplier: 240 },
  oz: { unit: 'g', multiplier: 28.3495 },
  ounce: { unit: 'g', multiplier: 28.3495 },
  ounces: { unit: 'g', multiplier: 28.3495 },
  lb: { unit: 'g', multiplier: 453.592 },
  lbs: { unit: 'g', multiplier: 453.592 },
  pound: { unit: 'g', multiplier: 453.592 },
  pounds: { unit: 'g', multiplier: 453.592 },
  pack: { unit: 'pack', multiplier: 1 },
  packs: { unit: 'pack', multiplier: 1 },
  packet: { unit: 'pack', multiplier: 1 },
  packets: { unit: 'pack', multiplier: 1 },
  can: { unit: 'can', multiplier: 1 },
  cans: { unit: 'can', multiplier: 1 },
  tin: { unit: 'tin', multiplier: 1 },
  tins: { unit: 'tin', multiplier: 1 },
  bottle: { unit: 'bottle', multiplier: 1 },
  bottles: { unit: 'bottle', multiplier: 1 },
  jar: { unit: 'jar', multiplier: 1 },
  jars: { unit: 'jar', multiplier: 1 },
  bag: { unit: 'bag', multiplier: 1 },
  bags: { unit: 'bag', multiplier: 1 },
  box: { unit: 'box', multiplier: 1 },
  boxes: { unit: 'box', multiplier: 1 },
  carton: { unit: 'carton', multiplier: 1 },
  cartons: { unit: 'carton', multiplier: 1 },
  tub: { unit: 'tub', multiplier: 1 },
  tubs: { unit: 'tub', multiplier: 1 },
  loaf: { unit: 'loaf', multiplier: 1 },
  loaves: { unit: 'loaf', multiplier: 1 },
  bunch: { unit: 'bunch', multiplier: 1 },
  bunches: { unit: 'bunch', multiplier: 1 },
  clove: { unit: 'clove', multiplier: 1 },
  cloves: { unit: 'clove', multiplier: 1 },
  each: { unit: 'each', multiplier: 1 },
  ea: { unit: 'each', multiplier: 1 },
  item: { unit: 'each', multiplier: 1 },
  items: { unit: 'each', multiplier: 1 },
};

function lookupUnit(unit: string) {
  return Object.prototype.hasOwnProperty.call(unitAliases, unit) ? unitAliases[unit] : undefined;
}

/** Mass is stored in g and volume in ml; pint means the UK imperial pint (568.26125 ml). */
export function normalizeQuantityUnit(quantity: number, unit: string): { quantity: number; unit: string } {
  const cleaned = unit.trim().toLowerCase();
  const mapped = lookupUnit(cleaned);
  return mapped
    ? { quantity: quantity * mapped.multiplier, unit: mapped.unit }
    : { quantity, unit: cleaned };
}

function parseNumber(value: string): number {
  const parts = value.trim().split(/\s+/);
  if (parts.length === 2) {
    const [whole, fraction] = parts;
    return Number(whole) + parseNumber(fraction);
  }
  if (value.includes('/')) {
    const [numerator, denominator] = value.split('/').map(Number);
    return denominator === 0 ? Number.NaN : numerator / denominator;
  }
  return Number(value);
}

function parseQuantity(text: string): QuantityMatch | null {
  const trimmed = text.trim();
  if (/^(?:a|one)\s+dozen\b/i.test(trimmed)) {
    return { quantity: 12, rest: trimmed.replace(/^(?:a|one)\s+dozen\b/i, '').trim() };
  }
  if (/^dozen\b/i.test(trimmed)) {
    return { quantity: 12, rest: trimmed.replace(/^dozen\b/i, '').trim() };
  }

  const leading = trimmed.match(leadingQuantity);
  if (leading) {
    const value = leading[1] ?? leading[2];
    return { quantity: parseNumber(value), rest: leading[3].trim() };
  }
  const trailing = trimmed.match(trailingMultiplier);
  if (trailing) {
    return { quantity: parseNumber(trailing[2] ?? trailing[3]), rest: trailing[1].trim() };
  }
  return null;
}

function readUnit(text: string): { unit: string; multiplier: number; rest: string } {
  const match = text.match(unitPattern);
  if (!match) return { unit: 'each', multiplier: 1, rest: text };
  const mapped = lookupUnit(match[1].toLowerCase());
  if (!mapped) return { unit: 'each', multiplier: 1, rest: text };
  return { ...mapped, rest: text.slice(match[0].length) };
}

function commaSegments(text: string): string[] {
  const parts = text.split(',');
  if (parts.length < 2) return [text];

  const segments: string[] = [];
  let current = parts[0].trim();
  for (const part of parts.slice(1)) {
    const next = part.trim();
    const firstWord = next.match(/^[a-z]+/i)?.[0].toLowerCase();
    // Explicit quantities are reliable boundaries; plain comma lists are split
    // unless the following word reads like a name qualifier (e.g. "Stuffing, big").
    if (parseQuantity(next) || (firstWord && !commaNameQualifiers.has(firstWord))) {
      segments.push(current);
      current = next;
    } else {
      current += `, ${next}`;
    }
  }
  segments.push(current);
  return segments.filter(Boolean);
}

function parseItem(
  text: string,
  lineNumber: number,
  rawText: string,
  aisleHint: string | null,
): ParsedTextItem | TextParseIssue {
  const quantityMatch = parseQuantity(text);
  let quantity = quantityMatch?.quantity ?? 1;
  let rest = quantityMatch?.rest ?? text.trim();
  let unit: string = 'each';
  let explicit = quantityMatch !== null;

  if (quantityMatch) {
    const measure = rest.match(leadingMeasure);
    const mappedMeasure = measure && lookupUnit(measure[2].toLowerCase());
    if (measure && mappedMeasure) {
      quantity *= parseNumber(measure[1]) * mappedMeasure.multiplier;
      unit = mappedMeasure.unit;
      rest = measure[3].trim();
    } else {
      const parsedUnit = readUnit(rest);
      unit = parsedUnit.unit;
      quantity *= parsedUnit.multiplier;
      rest = parsedUnit.rest;
    }
  } else {
    const measure = rest.match(trailingMeasure);
    const mapped = measure && lookupUnit(measure[3].toLowerCase());
    if (measure && mapped) {
      quantity = parseNumber(measure[2]) * mapped.multiplier;
      unit = mapped.unit;
      rest = measure[1].trim();
      explicit = true;
    }
  }

  const name = rest.replace(/^[\s,;:-]+|[\s,;]+$/g, '').trim();
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { lineNumber, rawText, message: 'Quantity must be a positive number.' };
  }
  if (!name) {
    return { lineNumber, rawText, message: 'No item name found.' };
  }

  return {
    lineNumber,
    rawText,
    name,
    quantity,
    unit,
    quantityExplicit: explicit,
    aisleHint,
  };
}

/**
 * Parses plain shopping notes without discarding lines it cannot confidently interpret.
 * Commas split list clauses while common descriptive suffixes remain attached to names.
 */
export function parseShoppingText(input: string): TextParseResult {
  const items: ParsedTextItem[] = [];
  const issues: TextParseIssue[] = [];
  let aisleHint: string | null = null;

  input.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;

    const heading = line.match(/^(.+):$/);
    if (heading && !parseQuantity(heading[1])) {
      aisleHint = heading[1].trim();
      return;
    }

    const content = line.replace(/^[-*•]\s*/, '').trim();
    for (const segment of commaSegments(content)) {
      const parsed = parseItem(segment, index + 1, rawLine, aisleHint);
      if ('message' in parsed) issues.push(parsed);
      else items.push(parsed);
    }
  });

  return { items, issues };
}

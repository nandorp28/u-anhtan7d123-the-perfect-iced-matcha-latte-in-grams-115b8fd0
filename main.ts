import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Candidate = {
  name: string;
  matcha: number;
  water: number;
  milk: number;
  sweetener: number;
  ice: number;
  text: string;
};

// Three original candidates, screened against the brief in order:
// on-subject completeness, balanced grams, simplicity, clear whisk/layer
// order, then one specific temperature or ratio tip.
const candidates: Candidate[] = [
  {
    name: "balanced-78c",
    matcha: 4,
    water: 50,
    milk: 175,
    sweetener: 10,
    ice: 125,
    text: [
      "Iced Matcha Latte (1 glass)",
      "4g ceremonial matcha, 50g water, 175g cold whole milk, 10g sugar, 125g ice.",
      "Whisk matcha with 10g water to a paste. Add remaining 40g water and sugar; whisk in a W motion 20 seconds, frothy and lump-free.",
      "Ice in glass, milk over ice, then matcha slowly over the ice to layer green on white. Stir to drink.",
      "Tip: use 78°C water, never boiling — boiling turns ceremonial matcha bitter and dull.",
    ].join("\n"),
  },
  {
    name: "light-ratio",
    matcha: 3,
    water: 45,
    milk: 180,
    sweetener: 8,
    ice: 120,
    text: [
      "Iced Matcha Latte (1 glass)",
      "3g ceremonial matcha, 45g water, 180g cold milk, 8g honey, 120g ice.",
      "Whisk matcha, water and honey for 30 seconds until smooth and lightly frothy.",
      "Fill a glass with ice, add milk, then pour the matcha slowly over the top so it layers. Stir before drinking.",
      "Tip: keep matcha to milk at 1:60 by weight for a gentle, milky latte that never turns harsh.",
    ].join("\n"),
  },
  {
    name: "strong-short",
    matcha: 5,
    water: 60,
    milk: 150,
    sweetener: 15,
    ice: 100,
    text: [
      "Iced Matcha Latte",
      "5g ceremonial matcha, 60g water, 150g cold milk, 15g sugar, 100g ice.",
      "Whisk matcha, water and sugar until frothy. Pour milk over ice in a glass, then pour matcha on top to layer. Stir.",
      "Tip: use 80°C water so the matcha stays vivid instead of bitter.",
    ].join("\n"),
  },
];

const requiredPhrases = [
  "ceremonial matcha",
  "water",
  "milk",
  "ice",
  "Whisk",
  "layer",
  "Tip:",
];
const sweetenerWords = ["sugar", "honey"];
const extraIngredients = ["vanilla", "cream", "syrup", "salt", "cinnamon"];

function validate(candidate: Candidate): string[] {
  const problems: string[] = [];
  const chars = [...candidate.text].length;
  if (chars < 1 || chars > 500) problems.push(`length ${chars} outside 1-500`);
  for (const phrase of requiredPhrases) {
    if (!candidate.text.includes(phrase)) problems.push(`missing ${phrase}`);
  }
  if (!sweetenerWords.some((word) => candidate.text.includes(word))) {
    problems.push("missing sweetener");
  }
  for (const grams of [
    candidate.matcha,
    candidate.water,
    candidate.milk,
    candidate.sweetener,
    candidate.ice,
  ]) {
    if (!candidate.text.includes(`${grams}g`)) {
      problems.push(`missing ${grams}g in text`);
    }
  }
  if (candidate.water + candidate.milk + candidate.ice < 250) {
    problems.push("too small for one iced latte glass");
  }
  return problems;
}

// Lower is better. Balance targets for one glass: about 4g ceremonial
// matcha, water near 12.5x the matcha for whisking, milk near 44x so the
// matcha stays vivid after ice melt, sweetener near 4% of the drink.
function penalty(candidate: Candidate): number {
  const drink = candidate.matcha + candidate.water + candidate.milk + candidate.sweetener;
  let score = 0;
  score += Math.abs(candidate.matcha - 4) * 8;
  score += Math.abs(candidate.water / candidate.matcha - 12.5) * 2;
  score += Math.abs(candidate.milk / candidate.matcha - 44) * 0.7;
  score += Math.abs(candidate.sweetener / drink - 0.04) * 300;
  // Simplicity ranks above extra detail: prefer a tight entry, and
  // penalise any garnish-style ingredient the brief does not ask for.
  const chars = [...candidate.text].length;
  if (chars > 450) score += (chars - 450) * 0.2;
  if (chars < 320) score += (320 - chars) * 0.05;
  for (const extra of extraIngredients) {
    if (candidate.text.toLowerCase().includes(extra)) score += 10;
  }
  return score;
}

const scored = candidates.map((candidate) => ({
  candidate,
  problems: validate(candidate),
  penalty: penalty(candidate),
}));
for (const row of scored) {
  console.log(
    `${row.candidate.name}: ${[...row.candidate.text].length} chars, ` +
      `penalty ${row.penalty.toFixed(2)}, problems ${row.problems.length}`,
  );
}
const valid = scored.filter((row) => row.problems.length === 0);
if (valid.length === 0) throw new Error("no candidate passes the gate checks");
valid.sort((a, b) => a.penalty - b.penalty);
const winner = valid[0].candidate;
console.log(`selected: ${winner.name}`);

const outputDir =
  process.env.MAKEFUN_OUTPUT_DIR ??
  (existsSync("/output") ? "/output" : join(process.cwd(), "output"));
mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, "entry.txt"), winner.text + "\n", "utf8");
console.log(`wrote ${join(outputDir, "entry.txt")}`);

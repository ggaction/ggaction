import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const cardsFile = path.join(root, "knowledge/action-cards.json");
const catalogFile = path.join(root, "agent_docs/contract/ACTION_INDEX.json");
const outputFile = path.join(root, "src/inspectionDescriptors.js");
const vocabularyFile = path.join(root, "src/core/vocabulary.js");

// Whether a declared type takes a field name: a string at its top level, a
// `{ field: string }` member, or a named type whose declaration does.
let declaredTypes = new Map();
function namesField(type, seen = new Set()) {
  return topLevel(type).some(part => {
    if (part === "string" || /\bfield\??: string\b/.test(part)) return true;
    const alias = /^(\w+)(?:<.*>)?$/.exec(part)?.[1];
    if (alias === undefined || seen.has(alias) || !declaredTypes.has(alias)) return false;
    seen.add(alias);
    return namesField(declaredTypes.get(alias), seen);
  });
}

function optionKind(name, type, action) {
  if (name === "hierarchy" && action === "layoutHierarchy") return "resource";
  if (name === "graph" && ["layoutGraph", "layoutFlow"].includes(action)) return "resource";
  if (/^(?:create|edit)(?:Tree|Treemap)Plot$/.test(action)) {
    if (name === "layout") return "resource";
    if (["nodes", "cells", "labels"].includes(name)) return "object";
  }
  const shape = declaredKind(type);
  // The id a create action takes names the resource it makes, not one to find.
  if (name === "id" && /^create[A-Z]/.test(action)) return shape === "string" ? "string" : shape;
  if (["target", "source", "data", "coordinate", "scale", "id"].includes(name)) return "resource";
  // "value" is a field role only in data-stack and chart value channels.
  // Selection/filter comparisons, imputation and labels accept literal values.
  // A field is named by a string or a channel that holds one: a position that
  // takes any value, or a guide's options under a channel's name, is no field.
  if ((["field", "x", "y", "groupBy", "category"].includes(name) ||
      (name === "value" && /^(?:create|edit)(?:StackData|DotPlot|LollipopPlot|EndpointPlot|RadarPlot|RaincloudPlot|PiePlot|RosePlot|RadialBarPlot)$/.test(action))) &&
      namesField(type)) return "field";
  if (/domain|range|extent/i.test(name)) return "range";
  if (name === "plot") return "object";
  return shape;
}

// The kind the declared type admits, read from its top-level union: one kind
// when every member is of it, "object" when the members are of several kinds
// (a number or a per-side record; false or an options object).
function declaredKind(type) {
  const parts = topLevel(type).filter(part => part !== "undefined");
  if (parts.length === 0) return "object";
  const kinds = new Set(parts.map(part => {
    if (part === "unknown") return "unknown";
    if (/^"[^"]*"$/.test(part)) return "enum";
    if (/^(?:boolean|true|false)$/.test(part)) return "boolean";
    if (part === "number") return "number";
    if (part === "string") return "string";
    if (/^readonly .*\[\]$|\[\]$|^readonly \[|^\[/.test(part)) return "array";
    return "object";
  }));
  if (kinds.size === 1) return [...kinds][0] === "unknown" ? "object" : [...kinds][0];
  // Listed words beside one other kind (`number | "auto"`) are that kind's named values.
  const other = [...kinds].filter(kind => kind !== "enum");
  if (kinds.has("enum") && other.length === 1 && ["number", "string", "boolean"].includes(other[0])) return other[0];
  return "object";
}

// A named union of literals (`PlotKind`, `AggregateOperation`) is read from
// the declarations, so its values are the choices the option takes.
async function literalAliases() {
  const dir = path.join(root, "types");
  const { readdir } = await import("node:fs/promises");
  const source = (await Promise.all((await readdir(dir)).filter(name => name.endsWith(".d.ts"))
    .map(name => readFile(path.join(dir, name), "utf8")))).join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const declared = new Map([...source.matchAll(/export type (\w+)\s*=\s*([^;]+);/g)]
    .map(match => [match[1], match[2]]));
  declaredTypes = typeDeclarations(source);
  // Each named union is its literal values and whether it takes more than them.
  const read = (name, seen = new Set()) => {
    if (seen.has(name) || !declared.has(name)) return { values: [], open: true };
    seen.add(name);
    return topLevel(declared.get(name)).reduce((union, part) => {
      if (/^"[^"]*"$/.test(part)) return { ...union, values: [...union.values, JSON.parse(part)] };
      if (/^\w+$/.test(part) && declared.has(part)) {
        const inner = read(part, seen);
        return { values: [...union.values, ...inner.values], open: union.open || inner.open };
      }
      return { ...union, open: true };
    }, { values: [], open: false });
  };
  return new Map([...declared.keys()].map(name => [name, read(name)]).filter(([, union]) => union.values.length > 0));
}

// Every type alias, exported or not, read to the `;` that closes it at depth 0.
function typeDeclarations(source) {
  const result = new Map();
  for (const match of source.matchAll(/(?:^|\n)\s*(?:export\s+)?type (\w+)(?:<[^=]*>)?\s*=/g)) {
    let depth = 0, end = match.index + match[0].length;
    for (; end < source.length; end++) {
      const char = source[end];
      if ("{[(<".includes(char)) depth += 1;
      else if ("}])>".includes(char)) depth -= 1;
      else if (char === ";" && depth <= 0) break;
    }
    result.set(match[1], source.slice(match.index + match[0].length, end).trim());
  }
  return result;
}

function topLevel(type) {
  const parts = [];
  let depth = 0, current = "";
  for (const char of type) {
    if ("{[(<".includes(char)) depth += 1;
    if ("}])>".includes(char)) depth -= 1;
    if (char === "|" && depth === 0) { parts.push(current.trim()); current = ""; }
    else current += char;
  }
  parts.push(current.trim());
  return parts.filter(part => part.length > 0);
}

// An option typed by a named union takes its values: an enum when it takes
// nothing else, otherwise an object whose literal choices are still listed.
function aliasOption(type, aliases) {
  const parts = topLevel(type).filter(part => part !== "undefined");
  if (!parts.some(part => aliases.has(part))) return null;
  const values = [], literal = /^"[^"]*"$|^(?:true|false|null)$/;
  let open = false;
  for (const part of parts) {
    if (aliases.has(part)) { values.push(...aliases.get(part).values); open ||= aliases.get(part).open; }
    else if (literal.test(part)) values.push(JSON.parse(part));
    else open = true;
  }
  return { kind: open ? "object" : "enum", choices: [...new Set(values)] };
}

function optionKindOf(option, action, union) {
  const named = optionKind(option.name, option.type, action);
  if (union === null) return named;
  if (union.kind === "enum") return "enum";
  // A union that takes more than its literals is not a flag.
  return named === "boolean" ? "object" : named;
}

// The literal values the type names at its top level; words inside a member
// (the side names of `Partial<Record<"top" | …, number>>`) are not choices.
function choices(type) {
  const values = topLevel(type).filter(part => /^"[^"]*"$|^(?:true|false|null)$/.test(part)).map(part => JSON.parse(part));
  return values.length > 0 ? [...new Set(values)] : null;
}

export async function buildInspectionDescriptors() {
  const cards = JSON.parse(await readFile(cardsFile, "utf8")).cards;
  const aliases = await literalAliases();
  const records = cards.map(card => [
    card.name,
    card.options.map(option => [
      option.name,
      option.required,
      optionKindOf(option, card.name, aliasOption(option.type, aliases)),
      aliasOption(option.type, aliases)?.choices ?? choices(option.type),
      card.units.find(unit => unit.path === option.name)?.unit ?? null
    ]),
    card.resources.idOptions,
    card.resources.prerequisites,
    card.supports.entryPoints,
    card.editableVia ?? []
  ]);
  const catalog = JSON.parse(await readFile(catalogFile, "utf8"));
  const names = new Set(records.map(record => record[0]));
  for (const name of [...new Set(Object.values(catalog.internal).flat())].sort()) {
    if (!names.has(name)) records.push([name, [], [], ["internal action context"], ["internal"], []]);
  }
  return [
    "// Generated by scripts/generate-inspection-descriptors.js.",
    "// Compact runtime facts derived from the public action-card contract.",
    `export const BUILTIN_ACTION_DESCRIPTOR_RECORDS = ${JSON.stringify(records)};`,
    ""
  ].join("\n");
}

export async function generateInspectionDescriptors({ check = false } = {}) {
  const expected = await buildInspectionDescriptors();
  const cards = JSON.parse(await readFile(cardsFile, "utf8")).cards;
  const methods = cards.filter(card => card.supports.entryPoints.includes("default")).map(card => card.name);
  const marker = /\/\/ Generated default action methods: start\n[\s\S]*?\/\/ Generated default action methods: end\n?/;
  const block = `// Generated default action methods: start\nexport const DEFAULT_ACTION_METHODS = /* @__PURE__ */ Object.freeze(${JSON.stringify(methods)});\n// Generated default action methods: end\n`;
  const vocabulary = await readFile(vocabularyFile, "utf8");
  const expectedVocabulary = marker.test(vocabulary) ? vocabulary.replace(marker, block) : `${vocabulary}\n${block}`;
  if (check) {
    const actual = await readFile(outputFile, "utf8").catch(() => undefined);
    if (actual !== expected) throw new Error("Inspection descriptors are stale.");
    if (vocabulary !== expectedVocabulary) throw new Error("Default action vocabulary is stale.");
    return;
  }
  await writeFile(outputFile, expected);
  await writeFile(vocabularyFile, expectedVocabulary);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await generateInspectionDescriptors({ check: process.argv.includes("--check") });
}

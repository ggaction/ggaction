import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { neighbourWordAliases, spellOutNeighbourWords } from "./action-card-source.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const cardsFile = path.join(root, "knowledge/action-cards.json");
const catalogFile = path.join(root, "agent_docs/contract/ACTION_INDEX.json");
const outputFile = path.join(root, "src/inspectionDescriptors.js");
const methodsFile = path.join(root, "src/core/defaultActionMethods.js");
const contractFile = path.join(root, "src/core/actionContract.js");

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

function optionKind(name, type, action, idOptions = []) {
  if (name === "hierarchy" && action === "layoutHierarchy") return "resource";
  if (name === "graph" && ["layoutGraph", "layoutFlow"].includes(action)) return "resource";
  if (/^(?:create|edit)(?:Tree|Treemap)Plot$/.test(action)) {
    if (name === "layout") return "resource";
    if (["nodes", "cells", "labels"].includes(name)) return "object";
  }
  const shape = declaredKind(type);
  // The id a create action takes names the resource it makes, not one to find.
  if (name === "id" && /^create[A-Z]/.test(action)) return shape === "string" ? "string" : shape;
  // The options the card declares as naming a resource find one.
  if (idOptions.includes(name)) return "resource";
  // "value" is a field role only in data-stack and chart value channels.
  // Selection/filter comparisons, imputation and labels accept literal values.
  // A field is named by a string or a channel that holds one: a position that
  // takes any value, or a guide's options under a channel's name, is no field.
  if ((["field", "x", "y", "groupBy", "category"].includes(name) ||
      (name === "value" && /^(?:create|edit)(?:StackData|DotPlot|LollipopPlot|EndpointPlot|RadarPlot|RaincloudPlot|PiePlot|RosePlot|RadialBarPlot)$/.test(action))) &&
      namesField(type)) return "field";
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
  const neighbourWords = neighbourWordAliases(source);
  const declared = new Map([...source.matchAll(/export type (\w+)\s*=\s*([^;]+);/g)]
    .map(match => [match[1], spellOutNeighbourWords(match[2], neighbourWords)]));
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

function optionKindOf(option, action, union, idOptions) {
  const named = optionKind(option.name, option.type, action, idOptions);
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

// What JavaScript values an option's declared type admits: the kinds of
// value ("number", "string", "boolean", "object", "array", "function") and
// the literal values of a closed set, or null when the declaration is open
// (unknown, generic or elided) and admits anything.
async function declaredOptionTypes() {
  const dir = path.join(root, "types");
  const { readdir } = await import("node:fs/promises");
  const source = (await Promise.all((await readdir(dir)).filter(name => name.endsWith(".d.ts"))
    .map(name => readFile(path.join(dir, name), "utf8")))).join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  return {
    // Every word an option takes, the neighbour words its declaration names by alias included.
    neighbourWords: neighbourWordAliases(source),
    aliases: new Map([...source.matchAll(/\btype (\w+)(?:<[^=]*>)?\s*=\s*([^;]+);/g)].map(match => [match[1], match[2].trim()])),
    interfaces: new Set([...source.matchAll(/interface (\w+)/g)].map(match => match[1]))
  };
}

function admitted(type, declared, seen = new Set()) {
  const kinds = new Set(), literals = [];
  for (const raw of topLevel(spellOutNeighbourWords(type.trim().replace(/^\|/, ""), declared.neighbourWords))) {
    const part = raw.trim();
    if (part === "undefined" || part === "") continue;
    if (/\.\.\. \d+ more/.test(part)) return null;
    if (["number", "string", "boolean"].includes(part)) kinds.add(part);
    else if (/^"[^"]*"$|^-?\d+(?:\.\d+)?$|^(?:true|false|null)$/.test(part)) literals.push(JSON.parse(part));
    else if (/\[\]$|^readonly |^\[|^(?:Readonly)?Array<|^ReadonlyArray</.test(part)) kinds.add("array");
    else if (/^\{|^(?:Partial|Readonly|Record|Required|Pick|Omit)<|^Map</.test(part)) kinds.add("object");
    else if (/^\(.*=>/.test(part)) kinds.add("function");
    else if (topLevel(part.replace(/&/g, "|")).length > 1) kinds.add("object");
    else if (/^\(.*\)$/.test(part)) {
      const inner = admitted(part.slice(1, -1), declared, seen);
      if (inner === null) return null;
      inner.kinds.forEach(kind => kinds.add(kind)); literals.push(...inner.literals);
    } else if (/^\w+$/.test(part) && declared.aliases.has(part) && !seen.has(part)) {
      const inner = admitted(declared.aliases.get(part), declared, new Set([...seen, part]));
      if (inner === null) return null;
      inner.kinds.forEach(kind => kinds.add(kind)); literals.push(...inner.literals);
    } else if (/^\w+$/.test(part) && declared.interfaces.has(part)) kinds.add("object");
    else if (/^\w+<.*>$/.test(part) && (declared.aliases.has(part.slice(0, part.indexOf("<"))) || declared.interfaces.has(part.slice(0, part.indexOf("<"))))) {
      const inner = admitted(part.slice(0, part.indexOf("<")), declared, seen);
      if (inner === null) return null;
      inner.kinds.forEach(kind => kinds.add(kind)); literals.push(...inner.literals);
    }
    else return null;
  }
  // true and false together are a boolean all the same.
  if (literals.includes(true) && literals.includes(false)) kinds.add("boolean");
  return { kinds: [...kinds].sort(), literals: [...new Set(literals)] };
}

// The calls that make what an edit or removal needs: the creating actions
// whose cards list it in `editableVia`, after the calls named here: for the
// parts of a guide or a channel scale the call that makes the whole.
const MADE_BY = Object.freeze({
  // Text drawn on the marks of a chart is its mark labels, first.
  editTextMark: ["createMarkLabels"],
  editLegendBlock: ["createLegend"], editLegendLayout: ["createLegend"], editLegendLabels: ["createLegend"],
  editLegendTitle: ["createLegend"], editLegendSymbols: ["createLegend"], editLegendBorder: ["createLegend"],
  editXScale: ["encodeX"], editYScale: ["encodeY"], editXOffsetScale: ["encodeXOffset"], editYOffsetScale: ["encodeYOffset"],
  editThetaScale: ["encodeTheta"], editRScale: ["encodeRadius"], editColorScale: ["encodeColor"],
  editStrokeScale: ["encodeStroke"], editSizeScale: ["encodeSize"], editOpacityScale: ["encodeOpacity"],
  editShapeScale: ["encodeShape"], editStrokeWidthScale: ["encodeStrokeWidth"], editStrokeDashScale: ["encodeStrokeDash"]
});

export async function buildActionContract() {
  const cards = JSON.parse(await readFile(cardsFile, "utf8")).cards;
  const declared = await declaredOptionTypes();
  const options = Object.fromEntries(cards.map(card => [card.name, card.options.map(option => {
    const types = admitted(option.type, declared);
    // A target is also named by its id alone.
    if (option.name === "target" && types !== null && !types.kinds.includes("string")) types.kinds = [...types.kinds, "string"].sort();
    return [option.name, option.required ? 1 : 0, types === null ? null : [types.kinds, types.literals]];
  })]));
  // The option each action names the existing resource it acts on with, where
  // that is not `target`: its target names a resource only where the declared
  // type takes a name (a string); otherwise the first of the card's id
  // options that names something there is, never the id a making action
  // gives what it makes.
  const address = {};
  for (const card of cards) {
    const target = card.options.find(option => option.name === "target");
    if (target !== undefined && topLevel(target.type).includes("string")) continue;
    const makes = name => name === "id" && !/^(?:edit|remove|revise)[A-Z]/.test(card.name);
    const named = (card.resources?.idOptions ?? []).find(name => name !== "target" && !makes(name));
    if (named !== undefined) address[card.name] = named;
  }
  const names = new Set(cards.map(card => card.name));
  const makers = {};
  for (const card of cards) {
    if (/^(?:edit|remove|change)[A-Z]/.test(card.name)) continue;
    for (const edit of card.editableVia ?? []) {
      if (edit !== card.name && /^(?:edit|remove)[A-Z]/.test(edit)) (makers[edit] ??= []).push(card.name);
    }
  }
  for (const [edit, made] of Object.entries(MADE_BY)) {
    if (names.has(edit)) makers[edit] = [...new Set([...made.filter(name => names.has(name)), ...(makers[edit] ?? [])])];
  }
  const sorted = Object.fromEntries(Object.keys(makers).sort().map(name => [name, makers[name]]));
  return [
    "// Generated by scripts/generate-inspection-descriptors.js.",
    "// The declared options of every built-in action, each with whether it is",
    "// required and the values its type admits ([kinds, literals], or null for",
    "// an open type), the calls that make what each edit or removal needs, and",
    "// the option an action names the resource it acts on with where that is",
    "// not `target`. One action per line.",
    "export const ACTION_OPTIONS = /* @__PURE__ */ Object.freeze({",
    ...Object.entries(options).map(([name, value], index, all) => `${JSON.stringify(name)}:${JSON.stringify(value)}${index === all.length - 1 ? "" : ","}`),
    "});",
    "export const ACTION_MAKERS = /* @__PURE__ */ Object.freeze({",
    ...Object.entries(sorted).map(([name, value], index, all) => `${JSON.stringify(name)}:${JSON.stringify(value)}${index === all.length - 1 ? "" : ","}`),
    "});",
    "export const ACTION_ADDRESS = /* @__PURE__ */ Object.freeze({",
    ...Object.entries(address).map(([name, value], index, all) => `${JSON.stringify(name)}:${JSON.stringify(value)}${index === all.length - 1 ? "" : ","}`),
    "});",
    ""
  ].join("\n");
}

export async function buildInspectionDescriptors() {
  const cards = JSON.parse(await readFile(cardsFile, "utf8")).cards;
  const aliases = await literalAliases();
  const records = cards.map(card => [
    card.name,
    card.options.map(option => [
      option.name,
      option.required,
      optionKindOf(option, card.name, aliasOption(option.type, aliases), card.resources.idOptions),
      aliasOption(option.type, aliases)?.choices ?? choices(option.type),
      card.units.find(unit => unit.path === option.name)?.unit ?? null,
      option.advanced === true
    ]),
    card.resources.idOptions,
    card.resources.prerequisites,
    card.supports.entryPoints,
    card.editableVia ?? [],
    card.layer,
    card.wraps ?? [],
    card.lifecycle ?? null
  ]);
  const catalog = JSON.parse(await readFile(catalogFile, "utf8"));
  const names = new Set(records.map(record => record[0]));
  // The internal lists name actions; `contract` names the document that records them.
  const internal = Object.entries(catalog.internal).filter(([, value]) => Array.isArray(value)).flatMap(([, value]) => value);
  for (const name of [...new Set(internal)].sort()) {
    if (!/^[a-z][A-Za-z0-9]*$/.test(name)) throw new Error(`Internal action list holds "${name}", which is no action name.`);
    if (!names.has(name)) records.push([name, [], [], ["internal action context"], ["internal"], [], "internal", [], null]);
  }
  return [
    "// Generated by scripts/generate-inspection-descriptors.js.",
    "// Compact runtime facts derived from the public action-card contract, one",
    "// action per line: [name, options [path, required, kind, choices, unit,",
    "// advanced], idOptions, prerequisites, entryPoints, editableVia, layer,",
    "// wraps, lifecycle].",
    "export const BUILTIN_ACTION_DESCRIPTOR_RECORDS = [",
    ...records.map((record, index) => `${JSON.stringify(record)}${index === records.length - 1 ? "" : ","}`),
    "];",
    ""
  ].join("\n");
}

export async function generateInspectionDescriptors({ check = false } = {}) {
  const expected = await buildInspectionDescriptors();
  const cards = JSON.parse(await readFile(cardsFile, "utf8")).cards;
  const methods = cards.filter(card => card.supports.entryPoints.includes("default")).map(card => card.name);
  // The default entry's actions, in a generated file of their own, one per line.
  const expectedMethods = ["// Generated by scripts/generate-inspection-descriptors.js.",
    "// The actions the default ggaction entry offers, in card order.",
    "export const DEFAULT_ACTION_METHODS = /* @__PURE__ */ Object.freeze([",
    ...methods.map((name, index) => `  ${JSON.stringify(name)}${index === methods.length - 1 ? "" : ","}`),
    "]);", ""].join("\n");
  const contract = await buildActionContract();
  if (check) {
    const actual = await readFile(outputFile, "utf8").catch(() => undefined);
    if (actual !== expected) throw new Error("Inspection descriptors are stale.");
    if (await readFile(contractFile, "utf8").catch(() => undefined) !== contract) throw new Error("Action contract is stale.");
    if (await readFile(methodsFile, "utf8").catch(() => undefined) !== expectedMethods) throw new Error("Default action methods are stale.");
    return;
  }
  await writeFile(outputFile, expected);
  await writeFile(contractFile, contract);
  await writeFile(methodsFile, expectedMethods);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await generateInspectionDescriptors({ check: process.argv.includes("--check") });
}

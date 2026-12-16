import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  API,
  SignatureKind
} from "typescript/unstable/sync";

import { ROLE_WORDS } from "../../../src/actions/charts/roleWords.js";
import { OPTION_VOCABULARY } from "../../../src/core/optionAliases.js";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));
const defaultDeclarationFile = path.join(repositoryRoot, "types/program.d.ts");

export const TRACE_OPTION_EVIDENCE_ALIASES = Object.freeze({
  binBoundaries: "binBoundariesCount",
  dimensions: "dimensionsCount",
  domain: "domainCount",
  oneOf: "oneOfCount",
  operations: "operationsCount",
  program: "programType",
  range: "rangeCount",
  sortBy: "sortByCount",
  strokeDash: "strokeDashCount",
  transform: "transformCount",
  values: "valuesCount"
});

const MAX_OPTION_PATH_DEPTH = 6;
const SMALL_LITERAL_FAMILY_LIMIT = 8;
// Keep the original eight color types exhaustive when their closed union gains
// power. This exact vocabulary does not widen admission for other large unions.
const EXHAUSTIVE_COLOR_TYPES = Object.freeze([
  "log", "ordinal", "pow", "quantile", "quantize", "sequential", "sqrt", "symlog", "threshold"
].map(value => `string:${value}`));
function exhaustiveColorTypes(values) {
  return values.length === EXHAUSTIVE_COLOR_TYPES.length &&
    values.every((value, index) => value.key === EXHAUSTIVE_COLOR_TYPES[index]);
}

// Keep every geometric curve branch required at each authoring path when
// Steffen extends the previously exhaustive eight-value closed family.
const EXHAUSTIVE_CURVE_TYPES = Object.freeze([
  "basis", "cardinal", "linear", "monotone", "monotone-steffen", "natural",
  "step", "step-after", "step-before"
].map(value => `string:${value}`));
function exhaustiveCurveTypes(values) {
  return values.length === EXHAUSTIVE_CURVE_TYPES.length &&
    values.every((value, index) => value.key === EXHAUSTIVE_CURVE_TYPES[index]);
}

export const EXCLUDED_OPTION_PATH_SEGMENTS = Object.freeze({
  resolved: "Readonly derived-transform output; it is not accepted authoring input."
});

// One option stated in two words. The inventory requires the documented word;
// the other is read as the same value before the action sees it, so the
// documented word owns its realistic coverage. Keyed by "<parent>.<word>".
export const RESTATED_OPTION_WORDS = Object.freeze({
  "aggregate.p": "probability",
  "summary.p": "probability",
  "statistic.probability": "p"
});

// One value stated in two words. An option word with a value set in the
// shared vocabulary (`missing`, `align`) is declared as the action's own words
// written inline, followed by the neighbour-word aliases of each group it
// touches (`"error" | "drop" | MissingDropWord`). A neighbour word the action
// does not take itself is read as the own word of its group before the action
// sees it; the vocabulary contract proves that reading, and the own word owns
// the realistic coverage.
export const RESTATED_VALUE_EXCLUSION = Object.freeze({
  reason: "restated-value",
  detail: "A neighbour word is read as the action's own word of its group before the action runs; the own word owns coverage."
});

const PRIMITIVE_TYPE_WORDS = /^(?:number|string|boolean|bigint|null|undefined|never|true|false|-?\d+(?:\.\d+)?)$/u;

// The top-level members of a union written as text, or undefined when the
// text is not a plain union.
function unionMembers(text) {
  const members = [];
  let depth = 0;
  let quote;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote !== undefined) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = undefined;
    } else if (char === "\"" || char === "'" || char === "`") quote = char;
    else if ("([{<".includes(char)) depth += 1;
    else if (")]}>".includes(char)) depth -= 1;
    else if (char === "|" && depth === 0) {
      members.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  if (depth !== 0 || quote !== undefined) return undefined;
  members.push(text.slice(start).trim());
  return members.filter(member => member.length > 0);
}

function aliasText(fileText, name) {
  const match = new RegExp(`(?:^|\\n)\\s*(?:export\\s+)?type\\s+${name}\\s*=([^;]*);`, "u").exec(fileText);
  return match?.[1];
}

// Every string literal a union written as text admits, following aliases;
// undefined when a member cannot be read.
function writtenLiterals(fileText, text, seen = new Set()) {
  const members = unionMembers(text);
  if (members === undefined) return undefined;
  const literals = [];
  for (const member of members) {
    const literal = /^"([^"\\]*)"$/u.exec(member);
    if (literal !== null) { literals.push(literal[1]); continue; }
    if (PRIMITIVE_TYPE_WORDS.test(member)) continue;
    if (!/^[A-Za-z_]\w*$/u.test(member) || seen.has(member)) return undefined;
    const aliased = aliasText(fileText, member);
    const followed = aliased === undefined ? undefined : writtenLiterals(fileText, aliased, new Set([...seen, member]));
    if (followed === undefined) return undefined;
    literals.push(...followed);
  }
  return literals;
}

// The words a declaration lists as its own: literals written inline, and the
// literals of aliases it follows. An alias all of whose literals lie in one
// neighbour group of the option word is that group's neighbour words, not own
// words. Undefined when the declaration cannot be read as text.
function writtenOwnWords(fileText, text, groups, seen = new Set()) {
  const members = unionMembers(text);
  if (members === undefined) return undefined;
  const own = [];
  for (const member of members) {
    const literal = /^"([^"\\]*)"$/u.exec(member);
    if (literal !== null) { own.push(literal[1]); continue; }
    if (PRIMITIVE_TYPE_WORDS.test(member)) continue;
    if (!/^[A-Za-z_]\w*$/u.test(member) || seen.has(member)) return undefined;
    const aliased = aliasText(fileText, member);
    if (aliased === undefined) return undefined;
    const literals = writtenLiterals(fileText, aliased);
    if (literals === undefined) return undefined;
    if (literals.length > 0 && groups.some(group => literals.every(word => group.includes(word)))) continue;
    const followed = writtenOwnWords(fileText, aliased, groups, new Set([...seen, member]));
    if (followed === undefined) return undefined;
    own.push(...followed);
  }
  return own;
}

/**
 * The value keys a property's declaration lists as its own, for an option
 * word with neighbour value groups; null when every value is own (the word
 * has no value groups, or the declaration cannot be read as text).
 */
function declaredOwnValues(property, project) {
  const groups = OPTION_VOCABULARY.values[property.name];
  if (groups === undefined) return null;
  const declaration = propertyDeclaration(property, project);
  const typeNode = declaration?.type;
  if (typeof typeNode?.getText !== "function") return null;
  const fileText = declaration.getSourceFile()?.text;
  if (typeof fileText !== "string") return null;
  const own = writtenOwnWords(fileText, typeNode.getText(), groups);
  return own === undefined
    ? null
    : Object.freeze([...new Set(own.map(word => `string:${encodeURIComponent(word)}`))].sort());
}

/**
 * The values of an option path that restate one of its own words: the path's
 * last word has neighbour value groups, the value is in one of them, the
 * declaration does not list it as own, and an own word of that group is
 * declared on the path. Each maps to the own word that owns its coverage.
 */
function restatedValues(pathValue, values) {
  const own = pathValue.ownValues;
  const word = pathValue.path.split(".").at(-1);
  const groups = OPTION_VOCABULARY.values[word];
  if (own === null || own === undefined || groups === undefined) return new Map();
  const restated = new Map();
  for (const valueKey of values) {
    if (own.includes(valueKey) || !valueKey.startsWith("string:")) continue;
    const value = decodeURIComponent(valueKey.slice("string:".length));
    for (const group of groups.filter(candidate => candidate.includes(value))) {
      const ownWord = group.map(other => `string:${encodeURIComponent(other)}`)
        .find(other => own.includes(other) && values.includes(other));
      if (ownWord !== undefined) {
        restated.set(valueKey, ownWord);
        break;
      }
    }
  }
  return restated;
}

// A create action declared as WithRoleWords<Own, ...> also answers to the
// shared role words (category, value, aggregate, groupBy, ...). Each is read
// as one of the action's own options before the action runs; the role-word
// contract proves that reading for every action, and the own option owns the
// realistic coverage.
export const ROLE_WORD_EXCLUSION = Object.freeze({
  reason: "role-word",
  detail:
    "A shared role word is read as the action's own option before the action runs; the own option owns coverage."
});

// The shared words: ROLE_WORDS and the series words of other kinds.
const SHARED_ROLE_WORDS = Object.freeze([...ROLE_WORDS, "groupBy", "split"]);

/**
 * The shared words an action reads as its own options: the words of its
 * WithRoleWords declaration that its own options type does not declare.
 * Undefined for an action outside the role-word vocabulary.
 */
function roleWordsReadAsOwn({ source, checker, project, declarationFile, action }) {
  const classStart = source.indexOf("export class ChartProgram {");
  const signature = new RegExp(`^  ${action}(?:<[^\\n]+>)?\\(([^\\n]*)$`, "m")
    .exec(source.slice(classStart));
  if (signature === null) return undefined;
  for (let name of signature[1].match(/[A-Z]\w+/gu) ?? []) {
    // An options type that only names another action's options is that type.
    for (let renamed; (renamed = new RegExp(`^export type ${name} = (\\w+);`, "m").exec(source)) !== null;) {
      name = renamed[1];
    }
    const alias = new RegExp(`^export type ${name} = WithRoleWords<(\\w+)`, "m").exec(source);
    if (alias === null) continue;
    const own = new RegExp(`^export (?:type|interface) ${alias[1]}\\b`, "m").exec(source);
    if (own === null) throw new Error(`Own options ${alias[1]} were not found for ${action}.`);
    const type = checker.getTypeAtPosition(declarationFile, own.index + own[0].length - alias[1].length);
    if (!type) throw new Error(`Own options ${alias[1]} were not resolved for ${action}.`);
    const ownWords = new Set(structuredProperties(checker, project, declarationFile, type)
      .map(property => property.name));
    return new Set(SHARED_ROLE_WORDS.filter(word => !ownWords.has(word)));
  }
  return undefined;
}

function publicCards(actionCards) {
  const cards = Array.isArray(actionCards) ? actionCards : actionCards?.cards;
  if (!Array.isArray(cards)) {
    throw new TypeError("Action cards must provide a cards array.");
  }
  const selected = cards.filter(card => card?.layer === "user-facing");
  const names = new Set();
  for (const card of selected) {
    if (typeof card.name !== "string" || !Array.isArray(card.options)) {
      throw new TypeError("Public action cards require a name and options.");
    }
    if (names.has(card.name)) throw new Error(`Public action card repeats ${card.name}.`);
    names.add(card.name);
    const optionNames = card.options.map(option => option?.name);
    if (
      optionNames.some(name => typeof name !== "string" || name.length === 0) ||
      new Set(optionNames).size !== optionNames.length
    ) {
      throw new Error(`Public action card ${card.name} has invalid option names.`);
    }
  }
  return selected;
}

function declarationPosition(source, name) {
  const classStart = source.indexOf("export class ChartProgram {");
  const match = new RegExp(`^  ${name}(?:<[^\\n]+>)?\\(`, "m").exec(source.slice(classStart));
  if (classStart === -1 || match === null) {
    throw new Error(`Declaration was not found for ${name}.`);
  }
  return classStart + match.index + 2;
}

// Every checker call crosses a process boundary, and the same nested option
// types (guides, scales, text styles) hang under most complete-plot actions.
// Each of these readers is a pure function of one type, so its answer is kept
// per checker and per type id.
const typeMemos = new WeakMap();
function memoByType(checker, name, type, compute) {
  let byName = typeMemos.get(checker);
  if (byName === undefined) typeMemos.set(checker, byName = new Map());
  let byType = byName.get(name);
  if (byType === undefined) byName.set(name, byType = new Map());
  if (!byType.has(type.id)) byType.set(type.id, compute());
  return byType.get(type.id);
}

function printedType(checker, type) {
  return memoByType(checker, "printed", type, () => checker.typeToString(type));
}

function flattenedTypes(type) {
  const values = [];
  const visited = new Set();
  const visit = current => {
    if (visited.has(current.id)) return;
    visited.add(current.id);
    const children = current.getTypes?.() ?? [];
    if (children.length === 0) {
      values.push(current);
    } else {
      children.forEach(visit);
    }
  };
  visit(type);
  return values;
}

function categoricalLiterals(checker, type) {
  return memoByType(checker, "literals", type, () => readCategoricalLiterals(checker, type));
}

function readCategoricalLiterals(checker, type) {
  const values = new Map();
  const aliases = new Set();
  const visited = new Set();
  let open = false;
  const visit = current => {
    if (visited.has(current.id)) return;
    visited.add(current.id);
    const alias = current.getAliasSymbol?.()?.name;
    if (typeof alias === "string") aliases.add(alias);
    if (current.isTemplateLiteralType?.()) open = true;
    if (current.isStringLiteralType?.()) {
      values.set(`string:${encodeURIComponent(current.value)}`, Object.freeze({
        type: "string",
        value: current.value,
        key: `string:${encodeURIComponent(current.value)}`
      }));
    } else if (current.isBooleanLiteralType?.()) {
      const printed = printedType(checker, current);
      if (printed === "true" || printed === "false") {
        values.set(`boolean:${printed}`, Object.freeze({
          type: "boolean",
          value: printed === "true",
          key: `boolean:${printed}`
        }));
      }
    }
    for (const child of current.getTypes?.() ?? []) visit(child);
  };
  visit(type);
  return Object.freeze({
    open,
    aliases: Object.freeze([...aliases].sort()),
    values: Object.freeze([...values.values()].sort((left, right) =>
      left.key.localeCompare(right.key)
    ))
  });
}

function isPrimitiveType(checker, type) {
  return memoByType(checker, "primitive", type, () => readIsPrimitiveType(checker, type));
}

function readIsPrimitiveType(checker, type) {
  if (
    type.isIntrinsicType?.() ||
    type.isLiteralType?.() ||
    type.isTemplateLiteralType?.() ||
    type.isStringMappingType?.()
  ) {
    return true;
  }
  return /^(?:any|bigint|boolean|never|null|number|string|symbol|undefined|unknown|void)$/u
    .test(printedType(checker, type));
}

function arrayElementTypes(checker, type) {
  return memoByType(checker, "elements", type, () => flattenedTypes(type).flatMap(current =>
    checker.isArrayType(current) || checker.isTupleType(current)
      ? checker.getTypeArguments(current)
      : []
  ));
}

function propertyDeclaration(property, project) {
  const reference = property.valueDeclaration ?? property.declarations?.[0];
  return reference?.resolve(project);
}

function declaredInFile(property, project, declarationFile) {
  const declaration = propertyDeclaration(property, project);
  const source = declaration?.getSourceFile();
  const fileName = source?.sourceFile?.fileName ?? source?.fileName;
  return typeof fileName === "string" &&
    path.resolve(fileName).toLowerCase() === path.resolve(declarationFile).toLowerCase();
}

function structuredProperties(checker, project, declarationFile, type) {
  return memoByType(checker, "properties", type, () =>
    readStructuredProperties(checker, project, declarationFile, type));
}

function readStructuredProperties(checker, project, declarationFile, type) {
  const properties = [];
  const seen = new Set();
  const add = property => {
    // TypeScript's compiler symbols are not string-keyed authoring options.
    if (property.name.startsWith("__@")) return;
    if (!seen.has(property)) {
      seen.add(property);
      properties.push(property);
    }
  };
  const candidates = flattenedTypes(type).filter(current => {
    const printed = printedType(checker, current);
    // A prepared handle is supplied intact. Its readonly inspection descriptor
    // and private brand are output evidence, not caller-authored nested options.
    const opaqueHandle = ["PreparedDataUpdate", "PreparedImageResource", "PreparedImageRendering", "PreparedFontResource", "PreparedTextMetrics", "PreparedFontRendering"].includes(current.getSymbol?.()?.name);
    return !(
      opaqueHandle ||
      isPrimitiveType(checker, current) ||
      checker.isArrayType(current) ||
      checker.isTupleType(current) ||
      checker.getSignaturesOfType(current, SignatureKind.Call).length > 0 ||
      /\bChartProgram\b/u.test(printed)
    );
  });
  if (candidates.length === 0) return [];
  for (const property of checker.getPropertiesOfType(type)) {
    if (declaredInFile(property, project, declarationFile)) {
      add(property);
    }
  }
  for (const current of candidates) {
    const aliasSymbol = current.getAliasSymbol?.();
    const mappedAlias = aliasSymbol?.name;
    const typeSymbol = aliasSymbol ?? current.getSymbol?.();
    const localMappedAlias = typeSymbol !== undefined &&
      declaredInFile(typeSymbol, project, declarationFile);
    for (const property of checker.getPropertiesOfType(current)) {
      if (
        (
          declaredInFile(property, project, declarationFile) ||
          (
            property.valueDeclaration === undefined &&
            (
              localMappedAlias ||
              ["Omit", "Partial", "Pick", "Readonly", "Record"].includes(mappedAlias)
            ) &&
            /^[A-Za-z][A-Za-z0-9]*$/u.test(property.name)
          )
        )
      ) {
        add(property);
      }
    }
  }
  return properties;
}

function optionPathId(action, optionPath) {
  return `option-path:${action}.${optionPath}`;
}

export function optionValueId(action, optionPath, valueKey) {
  return `option-value:${action}.${optionPath}=${valueKey}`;
}

function familyId(valueKey, aliases) {
  const digest = createHash("sha256").update(valueKey).digest("hex").slice(0, 12);
  const label = valueKey === "boolean:false|boolean:true"
    ? "boolean"
    : aliases[0]?.replace(/[^A-Za-z0-9]+/gu, "-").replace(/^-|-$/gu, "") || "literal";
  return `${label}-${digest}`;
}

const propertyTypes = new WeakMap();
function readPropertyType(checker, project, property, fallbackDeclaration) {
  // A property with its own declaration has one type wherever it is reached;
  // only one read at the action's parameter depends on the action.
  const own = propertyDeclaration(property, project);
  if (own === undefined) {
    return Object.freeze({
      declaration: fallbackDeclaration,
      type: checker.getTypeOfSymbolAtLocation(property, fallbackDeclaration)
    });
  }
  let byProperty = propertyTypes.get(checker);
  if (byProperty === undefined) propertyTypes.set(checker, byProperty = new Map());
  if (!byProperty.has(property)) {
    byProperty.set(property, Object.freeze({
      declaration: own,
      type: checker.getTypeOfSymbolAtLocation(property, own)
    }));
  }
  return byProperty.get(property);
}

function collectActionPaths({
  checker,
  project,
  declarationFile,
  action,
  parameterType,
  declaration
}) {
  const paths = new Map();
  const visit = (type, parentPath, depth, ancestry) => {
    if (depth >= MAX_OPTION_PATH_DEPTH) return;
    const currentIds = [type, ...(type.getTypes?.() ?? [])]
      .filter(value => !isPrimitiveType(checker, value))
      .map(value => value.id);
    if (currentIds.some(id => ancestry.has(id))) return;
    const nextAncestry = new Set([...ancestry, ...currentIds]);
    const elements = arrayElementTypes(checker, type);
    if (elements.length > 0) {
      const arrayPath = `${parentPath}[]`;
      if (!paths.has(arrayPath)) {
        paths.set(arrayPath, {
          action,
          path: arrayPath,
          depth,
          topLevel: false,
          literals: Object.freeze({
            open: false,
            aliases: Object.freeze([]),
            values: Object.freeze([])
          })
        });
      }
      for (const element of elements) {
        // An array index is not a property segment. Keep the same property
        // depth and only add this branch owner to cycle detection; a union's
        // non-array interface may also occur inside its named tuple element.
        visit(element, arrayPath, depth, new Set([...ancestry, type.id]));
      }
      // A type can also have a non-array object branch. Preserve its leaves
      // alongside the explicitly redacted element paths.
    }

    for (const property of structuredProperties(
      checker,
      project,
      declarationFile,
      type
    )) {
      if (Object.hasOwn(EXCLUDED_OPTION_PATH_SEGMENTS, property.name)) continue;
      const propertyValue = readPropertyType(checker, project, property, declaration);
      // Exclusive unions can forbid a property with `?: never`; omission is
      // not an executable option witness. Other union branches are visited too.
      if (flattenedTypes(propertyValue.type).every(value =>
        /^(?:never|undefined)$/u.test(printedType(checker, value)))) continue;
      const propertyPath = parentPath.length === 0
        ? property.name
        : `${parentPath}.${property.name}`;
      const existing = paths.get(propertyPath);
      const literals = categoricalLiterals(checker, propertyValue.type);
      const ownValues = declaredOwnValues(property, project);
      if (existing === undefined) {
        paths.set(propertyPath, {
          action,
          path: propertyPath,
          depth,
          topLevel: parentPath.length === 0,
          literals,
          ownValues
        });
      } else {
        const mergedValues = new Map(
          [...existing.literals.values, ...literals.values].map(value => [value.key, value])
        );
        paths.set(propertyPath, {
          ...existing,
          // A word one declaration reaching this path lists as its own is own.
          ownValues: existing.ownValues === null || ownValues === null
            ? null
            : Object.freeze([...new Set([...existing.ownValues, ...ownValues])].sort()),
          literals: Object.freeze({
            open: existing.literals.open || literals.open,
            aliases: Object.freeze([...new Set([
              ...existing.literals.aliases,
              ...literals.aliases
            ])].sort()),
            values: Object.freeze([...mergedValues.values()].sort((left, right) =>
              left.key.localeCompare(right.key)
            ))
          })
        });
      }

      visit(
        propertyValue.type,
        propertyPath,
        depth + 1,
        nextAncestry
      );
    }
  };
  visit(parameterType, "", 0, new Set());
  return [...paths.values()];
}

function finalizeInventory(cards, rawPaths) {
  const familyInputs = new Map();
  for (const pathValue of rawPaths) {
    if (pathValue.literals.values.length === 0) continue;
    const literalKey = pathValue.literals.values.map(value => value.key).join("|");
    const key = pathValue.literals.open ? `open:${literalKey}` : literalKey;
    const current = familyInputs.get(key) ?? {
      aliases: new Set(),
      open: pathValue.literals.open,
      paths: []
    };
    pathValue.literals.aliases.forEach(alias => current.aliases.add(alias));
    current.paths.push(pathValue);
    familyInputs.set(key, current);
  }

  const families = new Map([...familyInputs].map(([key, input]) => {
    const id = familyId(key, [...input.aliases].sort());
    const values = input.paths[0].literals.values;
    return [key, {
      id,
      aliases: Object.freeze([...input.aliases].sort()),
      values,
      size: values.length,
      open: input.open,
      policy: !input.open && (values.length <= SMALL_LITERAL_FAMILY_LIMIT || exhaustiveColorTypes(values) || exhaustiveCurveTypes(values))
        ? "path-values"
        : "family-values",
      paths: Object.freeze(input.paths.map(pathValue =>
        optionPathId(pathValue.action, pathValue.path)
      ).sort())
    }];
  }));

  const declaredPaths = new Set(rawPaths.map(pathValue => optionPathId(pathValue.action, pathValue.path)));
  const optionPaths = rawPaths.map(pathValue => {
    const literalKey = pathValue.literals.values.map(value => value.key).join("|");
    const key = pathValue.literals.open ? `open:${literalKey}` : literalKey;
    const family = families.get(key);
    const arrayIndex = pathValue.path.indexOf("[]");
    const arrayParent = arrayIndex === -1
      ? undefined
      : pathValue.path.slice(0, arrayIndex);
    const segments = pathValue.path.split(".");
    const documentedWord = segments.length > 1
      ? RESTATED_OPTION_WORDS[segments.slice(-2).join(".")]
      : undefined;
    const documentedPath = [...segments.slice(0, -1), documentedWord].join(".");
    const exclusion = pathValue.roleWord === true
      ? ROLE_WORD_EXCLUSION
      : arrayIndex !== -1
        ? Object.freeze({
          reason: "redacted-array",
          detail:
            "Action traces summarize arrays as counts; the observable parent option owns coverage.",
          replacement: optionPathId(pathValue.action, arrayParent)
        })
        : documentedWord !== undefined && declaredPaths.has(optionPathId(pathValue.action, documentedPath))
          ? Object.freeze({
            reason: "restated-word",
            detail: `Read as \`${documentedWord}\`, the documented word, which owns coverage.`,
            replacement: optionPathId(pathValue.action, documentedPath)
          })
          : undefined;
    const optionValues = family === undefined ? [] : family.values.map(value => value.key);
    const restated = restatedValues(pathValue, optionValues);
    return Object.freeze({
      id: optionPathId(pathValue.action, pathValue.path),
      action: pathValue.action,
      path: pathValue.path,
      depth: pathValue.depth,
      topLevel: pathValue.topLevel,
      required: exclusion === undefined,
      evidence: exclusion === undefined ? "direct-trace"
        : exclusion.reason === "redacted-array" ? "redacted-trace" : "restated-word",
      traceAlias: pathValue.topLevel
        ? TRACE_OPTION_EVIDENCE_ALIASES[pathValue.path]
        : undefined,
      ...(exclusion === undefined ? {} : { exclusion }),
      literalFamily: family?.id,
      literalPolicy: family?.policy,
      values: Object.freeze(optionValues),
      ...(restated.size === 0 ? {} : {
        restatedValues: Object.freeze(Object.fromEntries([...restated].map(([valueKey, ownWord]) => [valueKey, ownWord])))
      })
    });
  }).sort((left, right) => left.id.localeCompare(right.id));
  const optionById = new Map(optionPaths.map(option => [option.id, option]));
  for (const option of optionPaths.filter(value => !value.required)) {
    // A role word names no single replacement: which own option reads it
    // depends on the request (a category is x or y by orientation).
    if (option.exclusion.reason === "role-word") continue;
    const replacement = optionById.get(option.exclusion.replacement);
    if (replacement?.required !== true) {
      throw new Error(
        `Redacted option ${option.id} lacks an observable parent replacement.`
      );
    }
  }

  const familyList = [...families.values()].map(family => Object.freeze({
    ...family,
    requiredPaths: Object.freeze(family.paths.filter(id =>
      optionPaths.find(option => option.id === id)?.required === true
    ))
  })).sort((left, right) => left.id.localeCompare(right.id));
  const pathLiteralRequirements = optionPaths.flatMap(option => {
    if (!option.required || option.literalPolicy !== "path-values") return [];
    return option.values.filter(valueKey => !Object.hasOwn(option.restatedValues ?? {}, valueKey)).map(valueKey => Object.freeze({
      id: optionValueId(option.action, option.path, valueKey),
      optionPath: option.id,
      family: option.literalFamily,
      valueKey
    }));
  });
  const familyLiteralRequirements = familyList.flatMap(family => {
    if (family.requiredPaths.length === 0 || family.policy !== "family-values") return [];
    // A value every required path of the family restates has no own coverage to require.
    const requiredOptions = family.requiredPaths.map(id => optionById.get(id));
    return family.values.filter(value => !requiredOptions.every(option =>
      Object.hasOwn(option.restatedValues ?? {}, value.key))).map(value => Object.freeze({
      id: `literal-value:${family.id}=${value.key}`,
      family: family.id,
      valueKey: value.key
    }));
  });
  const pathDiversityRequirements = optionPaths
    .filter(option => option.required && option.literalPolicy === "family-values")
    .map(option => Object.freeze({
      id: `literal-diversity:${option.action}.${option.path}`,
      optionPath: option.id,
      family: option.literalFamily,
      minimumDistinctValues: 2
    }));
  const restatedOptionValues = optionPaths
    .filter(option => option.required && option.restatedValues !== undefined)
    .flatMap(option => Object.entries(option.restatedValues).map(([valueKey, ownWord]) => Object.freeze({
      id: optionValueId(option.action, option.path, valueKey),
      optionPath: option.id,
      valueKey,
      ...RESTATED_VALUE_EXCLUSION,
      replacement: optionValueId(option.action, option.path, ownWord)
    })));
  const topLevelLiteralValueCount = optionPaths
    .filter(option => option.topLevel)
    .reduce((sum, option) => sum + option.values.length, 0);

  return Object.freeze({
    schemaVersion: 1,
    publicActions: Object.freeze(cards.map(card => Object.freeze({
      name: card.name,
      lifecycle: card.lifecycle
    }))),
    optionPaths: Object.freeze(optionPaths),
    literalFamilies: Object.freeze(familyList),
    pathLiteralRequirements: Object.freeze(pathLiteralRequirements),
    familyLiteralRequirements: Object.freeze(familyLiteralRequirements),
    pathDiversityRequirements: Object.freeze(pathDiversityRequirements),
    counts: Object.freeze({
      publicActions: cards.length,
      topLevelOptionPaths: optionPaths.filter(option => option.topLevel).length,
      nestedOptionPaths: optionPaths.filter(option => !option.topLevel).length,
      optionPaths: optionPaths.length,
      requiredOptionPaths: optionPaths.filter(option => option.required).length,
      excludedOptionPaths: optionPaths.filter(option => !option.required).length,
      topLevelCategoricalPaths: optionPaths.filter(option =>
        option.topLevel && option.values.length > 0
      ).length,
      topLevelLiteralValues: topLevelLiteralValueCount,
      literalFamilies: familyList.length,
      pathLiteralRequirements: pathLiteralRequirements.length,
      familyLiteralRequirements: familyLiteralRequirements.length,
      pathDiversityRequirements: pathDiversityRequirements.length,
      restatedOptionValues: restatedOptionValues.length
    }),
    excludedOptionPaths: Object.freeze(optionPaths
      .filter(option => !option.required)
      .map(option => Object.freeze({
        id: option.id,
        ...option.exclusion
      }))),
    restatedOptionValues: Object.freeze(restatedOptionValues)
  });
}

export async function buildPublicOptionInventory(actionCards, {
  declarationFile = defaultDeclarationFile
} = {}) {
  const cards = publicCards(actionCards);
  const source = await readFile(declarationFile, "utf8");
  const api = new API({ cwd: repositoryRoot });
  try {
    const snapshot = api.updateSnapshot({ openFiles: [declarationFile] });
    const project = snapshot.getDefaultProjectForFile(declarationFile);
    if (!project) throw new Error("TypeScript could not open types/program.d.ts.");
    const checker = project.checker;
    const rawPaths = [];
    for (const card of cards) {
      const position = declarationPosition(source, card.name);
      const actionType = checker.getTypeAtPosition(declarationFile, position);
      const signature = actionType
        ? checker.getSignaturesOfType(actionType, SignatureKind.Call)[0]
        : undefined;
      if (!signature) throw new Error(`Callable signature was not resolved for ${card.name}.`);
      const parameters = signature.getParameters();
      if (parameters.length > 1) {
        throw new Error(`${card.name} has more than one public parameter.`);
      }
      if (parameters.length === 0) continue;
      const parameter = parameters[0];
      const declaration = parameter.valueDeclaration?.resolve(project);
      if (!declaration) {
        throw new Error(`Parameter declaration was not resolved for ${card.name}.`);
      }
      const parameterType = checker.getNonNullableType(
        checker.getTypeOfSymbolAtLocation(parameter, declaration)
      );
      const paths = collectActionPaths({
        checker,
        project,
        declarationFile,
        action: card.name,
        parameterType,
        declaration
      });
      const declaredTopLevel = new Set(paths
        .filter(option => option.topLevel)
        .map(option => option.path));
      const cardTopLevel = new Set(card.options.map(option => option.name));
      if (
        declaredTopLevel.size !== cardTopLevel.size ||
        [...declaredTopLevel].some(option => !cardTopLevel.has(option))
      ) {
        throw new Error(`Action-card option drift was found for ${card.name}.`);
      }
      const roleWords = roleWordsReadAsOwn({ source, checker, project, declarationFile, action: card.name });
      rawPaths.push(...(roleWords === undefined ? paths : paths.map(option =>
        roleWords.has(option.path.split(".")[0].replace(/\[\]$/u, ""))
          ? { ...option, roleWord: true }
          : option
      )));
    }
    return finalizeInventory(cards, rawPaths);
  } finally {
    api.close();
  }
}

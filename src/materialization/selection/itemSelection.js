import { annotateError } from "../../core/diagnostics.js";
import { validateRowSelection } from "./rows.js";
import { normalizeSelectionSelector } from "../../grammar/selectionExpression.js";
import { selectProgramItemKeys } from "./expression.js";

export function resolveItemSelection(program, items, selector) {
  const normalized = normalizeSelectionSelector(selector);
  if (normalized.rows) validateRowSelection(program, normalized.rows, items);
  if (items.length > 0 && !normalized.rows && normalized.items === undefined && !Object.hasOwn(normalized, "where") && !Object.hasOwn(normalized, "region")) {
    const source = normalized.field !== undefined
      ? "fields"
      : normalized.channel !== undefined
        ? "channels"
        : "properties";
    const kind = normalized.field !== undefined
      ? "field"
      : normalized.channel !== undefined
        ? "channel"
        : "graphic property";
    const key = normalized.field ?? normalized.channel ?? normalized.property;
    if (!items.some(item => Object.hasOwn(item[source], key))) {
      // Say what the marks can be told apart by, so the next call needs no guess.
      const known = [...new Set(items.flatMap(item => Object.keys(item[source] ?? {})))];
      const hint = kind !== "field" ? ""
        : ` Each selected mark stands for several rows, so it has no single "${key}".${known.length === 0 ? ""
          : ` These marks can be selected by ${known.map(value => `"${value}"`).join(", ")}.`} To keep only some rows before they are summarized, use filterMarks on that field or filter the data instead.`;
      throw annotateError(new Error(
        `Selection ${kind} "${key}" is not uniquely defined at the target ${normalized.grain} grain.${hint}`
      ), { code: "invalid-value", reason: "selection-grain", optionPath: "select", [kind === "field" ? "field" : "key"]: key, candidates: known });
    }
  }
  return Object.freeze({
    selector: normalized,
    items,
    keys: selectProgramItemKeys(program, items, normalized)
  });
}


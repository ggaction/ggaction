// The request pool of the generated append-only property test.
//
// model.js holds the requests that edit one plot of a common kind. This module
// adds what an author appends around that plot, and the plot families with an
// editor of their own:
//
// - the Canvas: a starting size (small, default, wide, tall) for every base,
//   `editCanvas({ width, height })` and `editCanvas({ layout })`;
// - faceting: `facet` and `removeFacet` (part off and on);
// - a composition: `createAdjacentPlot` and `removeCompositionChild`;
// - a second mark: `createLayerPlot` and `removeMark`; while it is drawn, a
//   request for the plot names the plot (`target`), as the editing guide says;
// - family plots (families.js): title, filter, category order, one colour and
//   new rows, then the family's own editor.
//
// A request that sets a decision the model cannot see in a mark count or a
// colour states it as a probe (`model.probes`): a predicate on the drawn chart
// that views.js checks after every later call until a request replaces it.
// The context a structure sets changes what a later call may answer: on a
// `layout: "strict"` Canvas any edit may be refused for space; on a
// composition a call is said to every view, so a refusal of the plot's own
// view is no longer certain.

import { DATASETS } from "./corpus.js";
import { FAMILY_BASES, FAMILY_MARK } from "./families.js";
import {
  KINDS, REQUESTS, initialModel as initialPlotModel, interpretStep as interpretPlotStep, isUncertain, revisedRows, viable, visibleRows
} from "./model.js";

const MARK = FAMILY_MARK;
const SECOND = "second";
const SIDE = "side";

// The Canvas a base starts on, and the sizes a later edit asks for.
export const CANVAS_SIZES = Object.freeze({
  default: undefined,
  small: Object.freeze({ width: 360, height: 260 }),
  wide: Object.freeze({ width: 900, height: 360 }),
  tall: Object.freeze({ width: 380, height: 720 })
});
export const CANVAS_NAMES = Object.freeze(Object.keys(CANVAS_SIZES));

// What a refusal for space says on a `layout: "strict"` Canvas.
const STRICT_REASONS = Object.freeze(["guide-space", "canvas-overflow", "guide-collision", "label-overlap", "facet-header-space"]);
// What a refusal says when the plot cannot change under a second mark drawn with it.
const LAYER_REASONS = Object.freeze(["overlay-not-kept", "guide-conflict"]);

// Requests about the plot itself: on a chart with a second mark they name it.
const GUIDE_OPS = new Set([
  "editTitle", "removeTitle", "editLegend", "removeLegend", "reviseData", "removeGrid",
  "editXAxisTitle", "editYAxisTitle", "editXAxisLabels", "editYAxisLabels", "removeXAxis", "removeYAxis",
  "editHorizontalGrid", "editVerticalGrid"
]);

const freezeDeep = value => {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
};

const pick = (rng, values) => values[Math.floor(rng() * values.length)];
const distinct = values => [...new Set(values)];
const nominal = model => DATASETS[model.dataset].nominal;
const measures = model => DATASETS[model.dataset].measures;

/** The model of a base on the Canvas it starts on. */
export function initialModel(base, canvas = "default") {
  const plot = base.family
    ? {
      base: base.id, dataset: base.dataset, rows: DATASETS[base.dataset].rows, kind: base.roles.kind,
      category: base.roles.category, filters: {}, title: undefined, legend: { removed: false, position: undefined },
      uncertain: [], setAt: {}
    }
    : initialPlotModel(base);
  return freezeDeep({
    ...plot,
    family: base.family === true,
    canvas: CANVAS_SIZES[canvas], strict: false,
    facet: undefined, composed: undefined, layer: false,
    probes: {}
  });
}

// A model step of a structure or family request. Mirrors model.js `update`
// for the fields these requests set; none of them changes a colour or legend.
function advance(model, changes, { step, sets = [], probes = {}, clears = [] }) {
  const kept = Object.fromEntries(Object.entries(model.probes).filter(([name]) => !clears.includes(name) && !(name in probes)));
  return freezeDeep({
    ...model, ...changes,
    setAt: { ...model.setAt, ...Object.fromEntries(sets.map(name => [name, step])) },
    probes: { ...kept, ...Object.fromEntries(Object.entries(probes).map(([name, probe]) => [name, { ...probe, setAt: step }])) }
  });
}

const ok = (model, changes, options) => ({ expect: "ok", model: advance(model, changes, options) });
const may = (model, changes, options, reasons) => ({ expect: "may", reasons, model: advance(model, changes, options) });
const refuse = model => ({ expect: "refuse", model });

// ---------------------------------------------------------- structure -----

// Fields that split a facet: shown by no role of the plot, two to five values.
function facetFields(model) {
  const used = [model.category, model.series, model.color?.field, model.size?.field, model.shape?.field, model.facet];
  return nominal(model).filter(field => !used.includes(field) &&
    distinct(visibleRows(model).map(row => row[field])).length >= 2 &&
    distinct(model.rows.map(row => row[field])).length <= 5);
}

// The second mark a plot of each kind can carry on the same axes.
const LAYER_ACTION = Object.freeze({
  bar: "createDotPlot", dot: "createLinePlot", lollipop: "createDotPlot", line: "createDotPlot",
  box: "createStripPlot", violin: "createStripPlot", strip: "createDotPlot",
  scatter: "createLinePlot", histogram: "createLinePlot", pie: "createLinePlot"
});

const sideOptions = model => {
  const field = nominal(model).find(name => name !== model.category) ?? nominal(model)[0];
  return { x: field, y: { field: measures(model)[0], aggregate: "mean" } };
};

export const STRUCTURE_REQUESTS = Object.freeze([
  {
    key: "editCanvas.size", weight: 2, op: "editCanvas",
    generate(model, rng) {
      const current = CANVAS_NAMES.find(name => CANVAS_SIZES[name] === model.canvas);
      const name = pick(rng, CANVAS_NAMES.filter(candidate => candidate !== "default" && candidate !== current));
      return { args: { ...CANVAS_SIZES[name] } };
    },
    interpret(model, { args }, step) {
      if (!Number.isFinite(args.width) || !Number.isFinite(args.height)) return undefined;
      // The whole figure takes the size asked for, or grows past it when its
      // guides need more (docs/editing-charts.md, "Layout on a fixed Canvas").
      return ok(model, { canvas: { width: args.width, height: args.height } },
        { step, sets: ["canvas"], probes: { canvas: { kind: "canvas-size", args } } });
    }
  },
  {
    key: "editCanvas.layout", weight: 1, op: "editCanvas",
    generate: model => ({ args: { layout: model.strict ? "auto" : "strict" } }),
    interpret(model, { args }, step) {
      if ((args.layout === "strict") === model.strict) return undefined;
      // A chart drawn on a grown or crowded Canvas may not fit exact margins.
      return args.layout === "strict"
        ? may(model, { strict: true }, { step, sets: ["layout"] }, STRICT_REASONS)
        : ok(model, { strict: false }, { step, sets: ["layout"] });
    }
  },
  {
    key: "facet", weight: 2, op: "facet",
    generate(model, rng) {
      if (model.composed) return undefined;
      const fields = facetFields(model);
      return fields.length ? { args: { field: pick(rng, fields) } } : undefined;
    },
    interpret(model, { args }, step) {
      if (model.composed || !facetFields(model).includes(args.field)) return undefined;
      const changes = { facet: args.field };
      const options = { step, sets: ["facet"], probes: { facet: { kind: "facet", args } } };
      // A family plot that cannot be split says so with a typed refusal.
      return model.family ? may(model, changes, options) : ok(model, changes, options);
    }
  },
  {
    key: "removeFacet", weight: 1, op: "removeFacet",
    generate: model => model.facet !== undefined ? { args: {} } : undefined,
    interpret: (model, _step, step) => model.facet === undefined ? undefined
      : ok(model, { facet: undefined }, { step, sets: ["facet"], clears: ["facet"] })
  },
  {
    key: "createAdjacentPlot", weight: 1, op: "createAdjacentPlot",
    generate(model, rng) {
      if (model.composed) return undefined;
      return { args: { id: SIDE, source: MARK, position: pick(rng, ["right", "bottom"]),
        plot: { action: "createBarPlot", options: sideOptions(model) } } };
    },
    interpret(model, { args }, step) {
      if (model.composed || args.id !== SIDE) return undefined;
      const changes = { composed: { side: true } };
      const options = { step, sets: ["composition"], probes: { side: { kind: "side", args: { present: true } } } };
      return model.family ? may(model, changes, options) : ok(model, changes, options);
    }
  },
  {
    key: "removeCompositionChild", weight: 1, op: "removeCompositionChild",
    generate: model => model.composed?.side ? { args: { target: SIDE } } : undefined,
    interpret: (model, _step, step) => !model.composed?.side ? undefined
      : ok(model, { composed: { side: false } }, { step, sets: ["composition"],
        probes: { side: { kind: "side", args: { present: false } } } })
  },
  {
    key: "createLayerPlot", weight: 1, op: "createLayerPlot",
    generate(model) {
      if (model.family || model.layer || model.composed || LAYER_ACTION[model.kind] === undefined) return undefined;
      return { args: { id: SECOND, source: MARK, plot: { action: LAYER_ACTION[model.kind] } } };
    },
    interpret(model, { args }, step) {
      if (model.family || model.layer || model.composed || args.plot?.action !== LAYER_ACTION[model.kind]) return undefined;
      // A pie is drawn on polar coordinates: nothing Cartesian layers on it.
      if (model.kind === "pie") return refuse(model);
      return ok(model, { layer: true }, { step, sets: ["layer"], probes: { layer: { kind: "layer", args: { present: true } } } });
    }
  },
  {
    key: "removeMark.second", weight: 1, op: "removeMark",
    generate: model => model.layer ? { args: { target: SECOND } } : undefined,
    interpret: (model, _step, step) => !model.layer ? undefined
      : ok(model, { layer: false }, { step, sets: ["layer"], probes: { layer: { kind: "layer", args: { present: false } } } })
  }
]);

// ------------------------------------------------------------ families -----

const FAMILY_BY_ID = new Map(FAMILY_BASES.map(base => [base.id, base]));
const familyBase = model => FAMILY_BY_ID.get(model.base);

const COLORS = ["#c2410c", "#0f766e", "#7c3aed"];

export const FAMILY_REQUESTS = Object.freeze([
  {
    key: "family.edit", weight: 5,
    generate(model, rng) {
      const editor = familyBase(model).editor;
      const index = Math.floor(rng() * editor.length);
      return { op: editor[index].op, args: structuredClone(editor[index].args), variant: index };
    },
    interpret(model, step, index) {
      const entry = familyBase(model).editor[step.variant];
      if (entry === undefined || entry.op !== step.op) return undefined;
      return ok(model, {}, { step: index, sets: [`editor:${step.variant}`],
        probes: { [`editor:${step.variant}`]: { kind: "editor", args: { options: entry.args, drawn: entry.drawn, absent: entry.absent } } } });
    }
  },
  {
    key: "family.orderCategories", weight: 3, op: "orderCategories",
    generate(model, rng) {
      if (model.category === undefined) return undefined;
      const values = distinct(model.rows.map(row => row[model.category]));
      for (let index = values.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(rng() * (index + 1));
        [values[index], values[swap]] = [values[swap], values[index]];
      }
      return { args: { values } };
    },
    interpret(model, { args }, step) {
      if (model.category === undefined || !Array.isArray(args.values)) return undefined;
      const { order } = familyBase(model);
      if (order === "refuse") return refuse(model);
      const options = { step, sets: ["order"], probes: { order: { kind: "label-order", args } } };
      return order === "ok" ? ok(model, {}, options) : may(model, {}, options);
    }
  },
  {
    key: "family.filterMarks", weight: 3, op: "filterMarks",
    generate(model, rng) {
      const field = pick(rng, nominal(model));
      const all = distinct(model.rows.map(row => row[field]));
      const keep = all.filter(() => rng() < 0.6);
      if (keep.length === 0 || keep.length === all.length) return undefined;
      return { args: { field, op: "oneOf", values: keep } };
    },
    interpret(model, { args }, step) {
      if (!nominal(model).includes(args.field)) return undefined;
      // A plot whose marks stand for no single row may refuse, with a type.
      return may(model, { filters: { ...model.filters, [args.field]: args.values } }, { step, sets: ["filter"] });
    }
  },
  {
    key: "family.encodeColor", weight: 1, op: "encodeColor",
    generate: (model, rng) => ({ args: { value: pick(rng, COLORS) } }),
    interpret: (model, _step, step) => may(model, {}, { step, sets: ["color"] })
  },
  {
    key: "family.reviseData", weight: 2, op: "reviseData",
    generate: () => ({ variant: "scale:1.5" }),
    args: (model, step) => ({ values: revisedRows(model.dataset, step.variant) }),
    interpret: (model, step, index) => ok(model, { rows: revisedRows(model.dataset, step.variant) }, { step: index, sets: ["rows"] })
  }
]);

const FAMILY_TITLE_KEYS = new Set(["editTitle", "removeTitle"]);

function requestsFor(model) {
  if (model.family) return [...REQUESTS.filter(request => FAMILY_TITLE_KEYS.has(request.key)), ...FAMILY_REQUESTS, ...STRUCTURE_REQUESTS];
  return [...REQUESTS, ...STRUCTURE_REQUESTS];
}

const ALL = [...REQUESTS, ...STRUCTURE_REQUESTS, ...FAMILY_REQUESTS];
const BY_KEY = new Map(ALL.map(request => [request.key, request]));

// ------------------------------------------------------------- context -----

const mentionsFacet = (model, args) => model.facet !== undefined &&
  [args.category, args.color, args.field, args.by?.field].includes(model.facet);

/** The model after the call, or undefined when the call means nothing in this model. */
export function interpretStep(model, step, index) {
  const request = BY_KEY.get(step.key);
  if (request === undefined) throw new Error(`Unknown request "${step.key}".`);
  if (!requestsFor(model).includes(request)) return undefined;
  const { target, ...args } = step.args ?? {};
  // A request names the plot exactly when a second mark is drawn.
  const named = !GUIDE_OPS.has(step.op) && !STRUCTURE_REQUESTS.includes(request) && !model.family;
  if (named && (target !== undefined) !== model.layer) return undefined;
  if (target !== undefined && target !== MARK) return undefined;
  if (mentionsFacet(model, args)) return undefined;
  const plain = { ...step, args };
  const interpretation = STRUCTURE_REQUESTS.includes(request) || FAMILY_REQUESTS.includes(request)
    ? request.interpret(model, plain, index)
    : withProbes(model, interpretPlotStep(model, plain, index));
  return interpretation && inContext(model, interpretation, request);
}

// model.js does not know the structure fields; they carry over unchanged.
function withProbes(model, interpretation) {
  if (interpretation === undefined) return undefined;
  const carried = Object.fromEntries(["family", "canvas", "strict", "facet", "composed", "layer", "probes"]
    .map(name => [name, interpretation.model[name] ?? model[name]]));
  return { ...interpretation, model: freezeDeep({ ...interpretation.model, ...carried }) };
}

function inContext(model, interpretation, request) {
  let { expect, reasons } = interpretation;
  // A second mark must follow the plot it is drawn with: redrawing, turning or
  // remeasuring the plot may be refused for it.
  // The second mark shares the axes, so their titles describe both marks.
  if (model.layer && ["switchMark", "editPlot"].includes(request.op)) {
    if (expect === "ok") { expect = "may"; reasons = LAYER_REASONS; }
    else if (expect === "may" && reasons) reasons = [...reasons, ...LAYER_REASONS];
    if (interpretation.model && !isUncertain(interpretation.model, "axes")) {
      interpretation = { ...interpretation, model: freezeDeep({ ...interpretation.model, uncertain: [...interpretation.model.uncertain, "axes"] }) };
    }
  }
  // A call said to a composition lands on every view that takes it. One the
  // plot itself refuses may be taken by another view; when it is taken, the
  // model cannot tell by which, so it has no expectation for what follows.
  let unmodelled = interpretation.unmodelled === true;
  if (model.composed && request.key !== "removeCompositionChild") {
    if (expect === "refuse") { expect = "may"; reasons = undefined; unmodelled = true; }
    else if (expect === "may" && reasons) reasons = [...reasons, "composition"];
  }
  if (model.strict) {
    if (expect === "ok") { expect = "may"; reasons = STRICT_REASONS; }
    else if (expect === "may" && reasons) reasons = [...reasons, ...STRICT_REASONS];
  }
  return expect === interpretation.expect && reasons === interpretation.reasons
    ? interpretation : { ...interpretation, expect, reasons, ...(unmodelled ? { unmodelled } : {}) };
}

/** Draws one call that is meaningful for the model, or undefined when none could be drawn. */
export function generateStep(model, rng, index) {
  const requests = requestsFor(model);
  const total = requests.reduce((sum, request) => sum + request.weight, 0);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let roll = rng() * total;
    const request = requests.find(candidate => (roll -= candidate.weight) < 0) ?? requests.at(-1);
    const drawn = request.generate(model, rng);
    if (drawn === undefined) continue;
    const step = { key: request.key, op: request.op, ...drawn };
    if (step.args === undefined) step.args = request.args(model, step);
    const named = !GUIDE_OPS.has(step.op) && !STRUCTURE_REQUESTS.includes(request) && !model.family;
    if (named && model.layer) step.args = { target: MARK, ...step.args };
    const interpretation = interpretStep(model, step, index);
    if (interpretation === undefined) continue;
    if (interpretation.expect !== "refuse" && !viable(interpretation.model)) continue;
    return freezeDeep(step);
  }
  return undefined;
}

/**
 * A step written by hand, for a recorded repro: `input` is the call's options,
 * for reviseData the variant of the rows (see revisedRows), and for a family
 * editor `{ variant, op }` naming the entry of the base's editor list.
 */
export function makeStep(key, input, dataset, base) {
  const request = BY_KEY.get(key);
  if (request === undefined) throw new Error(`Unknown request "${key}".`);
  if (key.endsWith("reviseData")) return freezeDeep({ key, op: request.op, variant: input, args: { values: revisedRows(dataset, input) } });
  if (key === "family.edit") {
    const entry = base.editor[input];
    return freezeDeep({ key, op: entry.op, variant: input, args: structuredClone(entry.args) });
  }
  return freezeDeep({ key, op: request.op, args: input ?? {} });
}

export { KINDS, MARK, SECOND, SIDE };

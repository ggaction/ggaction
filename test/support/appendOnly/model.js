// The test model of the generated append-only property test.
//
// The model is what an author who appended the calls expects the chart to be,
// written from the public contract (docs/editing-charts.md) and never read back
// from the library. Each request is a call `{ key, op, args }` as data; the
// model interprets it and says whether the call must succeed (`ok`), is a
// documented refusal (`refuse`), or may go either way (`may`, with the reasons
// a refusal may give). Where the contract leaves the outcome open, the model
// marks the property `uncertain` and stops checking it instead of guessing.

import { DATASETS } from "./corpus.js";

export const REMOVED = "<removed>";

// What each kind draws. `split`: a series field splits the marks; `color`: a
// field only colours them; `none`: the kind has no series.
// A plot carries a series when it splits by a field, or when a kind that
// colours its rows by a field (strip, scatter) colours them by one other than
// its category: a kind with no series cannot keep it (series-not-kept).
function carriesSeries(model) {
  return model.series !== undefined || (KINDS[model.kind]?.series === "color" &&
    model.color?.field !== undefined && model.color.field !== model.category && !model.color.implicit);
}

export const KINDS = Object.freeze({
  bar: { family: "summary", oriented: true, series: "split", axes: true },
  dot: { family: "summary", oriented: true, series: "split", axes: true },
  lollipop: { family: "summary", oriented: true, series: "split", axes: true },
  line: { family: "summary", oriented: true, series: "split", axes: true },
  pie: { family: "summary", oriented: false, series: "none", axes: false },
  box: { family: "distribution", oriented: true, series: "split", axes: true },
  violin: { family: "distribution", oriented: true, series: "split", axes: true },
  strip: { family: "distribution", oriented: true, series: "color", axes: true, points: true },
  scatter: { family: "rows", oriented: false, series: "color", axes: true, points: true },
  histogram: { family: "bins", oriented: false, series: "split", axes: true }
});

const CATEGORY_KINDS = ["bar", "dot", "lollipop", "line", "box", "violin", "strip", "pie"];
const SUMMARY_TARGETS = ["bar", "dot", "lollipop", "line"];
const AGGREGATES = ["sum", "mean", "median", "min", "max"];
const COLORS = ["#c2410c", "#0f766e", "#7c3aed", "#be123c"];
const TITLES = ["Regional view", "What the data shows", "Totals by group, 2000 to 2005"];
const AXIS_TITLES = ["Measured value", "Group", "Custom axis title"];
const POSITIONS = ["top", "bottom", "left", "right"];
const SHAPES = ["square", "diamond", "triangle-up"];

const freezeDeep = value => {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
};

// ---------------------------------------------------------------- rows -----

/** Rows for `reviseData`, always derived from the dataset's own rows so a repro can rebuild them. */
export function revisedRows(dataset, variant) {
  const { rows, measures } = DATASETS[dataset];
  const [name, field, value] = variant.split(":");
  if (name === "scale") {
    return rows.map(row => ({ ...row, ...Object.fromEntries(measures.map(measure =>
      [measure, Math.round(row[measure] * Number(field) * 100) / 100])) }));
  }
  if (name === "drop") return rows.filter(row => String(row[field]) !== value).map(row => ({ ...row }));
  if (name === "half") return rows.filter((_, index) => index % 2 === 0).map(row => ({ ...row }));
  throw new Error(`Unknown row variant "${variant}".`);
}

const distinct = values => [...new Set(values)];

export function visibleRows(model) {
  return model.rows.filter(row => Object.entries(model.filters).every(([field, values]) => values.includes(row[field])));
}

export function aggregate(name, values) {
  if (name === "count") return values.length;
  if (values.length === 0) return undefined;
  if (name === "sum") return values.reduce((total, value) => total + value, 0);
  if (name === "mean") return values.reduce((total, value) => total + value, 0) / values.length;
  if (name === "min") return Math.min(...values);
  if (name === "max") return Math.max(...values);
  if (name === "median") {
    const sorted = [...values].sort((left, right) => left - right);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }
  throw new Error(`Unknown aggregate "${name}".`);
}

// ---------------------------------------------------------------- state ----

const emptyAxis = () => ({ title: undefined, labelColor: undefined, removed: false });

export function initialModel(base) {
  const { roles } = base;
  const kind = KINDS[roles.kind];
  const color = roles.series !== undefined ? { field: roles.series }
    : roles.color !== undefined ? { field: roles.color }
      : roles.kind === "pie" ? { field: roles.category, implicit: true } : undefined;
  return freezeDeep({
    base: base.id,
    dataset: base.dataset,
    rows: DATASETS[base.dataset].rows,
    kind: roles.kind,
    category: roles.category,
    value: roles.value,
    aggregate: roles.aggregate,
    x: roles.x,
    y: roles.y,
    orientation: kind.oriented ? roles.orientation ?? "vertical" : undefined,
    series: kind.series === "split" ? roles.series : undefined,
    color,
    size: undefined,
    shape: undefined,
    order: undefined,
    // A listed order belongs to its field: it comes back with the field.
    orders: {},
    previousCategory: undefined,
    opacity: undefined,
    filters: {},
    title: undefined,
    legend: { removed: false, position: undefined },
    labels: false,
    regression: false,
    axes: {},
    grid: {},
    gridRemoved: false,
    uncertain: [],
    setAt: {}
  });
}

function update(model, changes, { step, sets = [], uncertain = [], certain = [] } = {}) {
  const next = { ...model, ...changes };
  // Where a legend goes once it has nothing left to explain, and comes back
  // for a later field, is not specified.
  const explained = [next.color?.field, next.size?.field, next.shape?.field, next.series].some(field => field !== undefined);
  if (!explained && next.legend.position !== undefined) next.legend = { ...next.legend, position: undefined };
  next.uncertain = distinct([...model.uncertain.filter(name => !certain.includes(name)), ...uncertain]);
  next.setAt = { ...model.setAt, ...Object.fromEntries(sets.map(name => [name, step])) };
  return freezeDeep(next);
}

export const isUncertain = (model, property) => model.uncertain.includes(property);

/** The role an x or y axis shows: oriented kinds show category and value, others their own channels. */
export function axisRole(model, axis) {
  if (KINDS[model.kind].oriented) {
    return (axis === "x") === (model.orientation === "vertical") ? "category" : "value";
  }
  if (model.kind === "histogram") return axis === "x" ? "value" : "count";
  return axis;
}

export function axisFor(model, role) {
  return axisRole(model, "x") === role ? "x" : axisRole(model, "y") === role ? "y" : undefined;
}

const axisState = (model, role) => model.axes[role] ?? emptyAxis();
const withAxis = (model, role, changes) => ({ ...model.axes, [role]: { ...axisState(model, role), ...changes } });

// A view the checks can read: enough rows and, for a kind with categories,
// at least two of them. A sequence that leaves less is not generated, and a
// shrink candidate that leaves less is discarded.
export function viable(model) {
  const rows = visibleRows(model);
  if (rows.length < 4) return false;
  if (model.category !== undefined && distinct(rows.map(row => row[model.category])).length < 2) return false;
  return true;
}

// Fields a legend explains that no axis shows.
export function legendExpectation(model) {
  if (model.legend.removed) return false;
  if (isUncertain(model, "legend")) return undefined;
  const fields = [];
  if (model.color?.field !== undefined) fields.push(model.color.field);
  if (model.size?.field !== undefined) fields.push(model.size.field);
  if (model.shape?.field !== undefined) fields.push(model.shape.field);
  if (model.series !== undefined && !fields.includes(model.series)) return undefined;
  if (fields.length === 0) return false;
  const onAxis = field => KINDS[model.kind].axes && field === model.category;
  if (fields.some(field => !onAxis(field))) return true;
  return undefined;
}

// --------------------------------------------------------------- requests --
//
// A request entry generates a call from the model and interprets a call. The
// interpretation is a function of the model and the call alone, so a call
// generated in one context can be replayed in another while shrinking.

const pick = (rng, values) => values[Math.floor(rng() * values.length)];
const others = (values, current) => values.filter(value => value !== current);
const nominal = model => DATASETS[model.dataset].nominal;
const measures = model => DATASETS[model.dataset].measures;
const valuesOf = (model, field) => distinct(model.rows.map(row => row[field]));

function ok(model, changes, options) { return { expect: "ok", model: update(model, changes, options) }; }
function may(model, changes, options, reasons) { return { expect: "may", reasons, model: update(model, changes, options) }; }
function refuse(model) { return { expect: "refuse", model }; }

const hasCategory = model => model.category !== undefined;
const isSummary = model => KINDS[model.kind].family === "summary";

// How a field colours the marks of the current kind.
function colorField(model, field, step) {
  const kind = KINDS[model.kind];
  const sets = ["color"];
  // A line connects its categories: a colour field splits it into one series
  // per value, the category included (each then one point, with no segment).
  if ((field === model.category && model.kind !== "line") || kind.series === "color") {
    // A new colour field replaces the series the old one split.
    const uncertain = model.series !== undefined ? ["count"] : [];
    return ok(model, { color: { field }, series: undefined }, { step, sets, uncertain, certain: ["color", "legend"] });
  }
  if (kind.series === "none") return refuse(model);
  const changes = { color: { field }, series: field };
  const options = { step, sets: [...sets, "series"], certain: ["color", "legend", "count"] };
  if (model.kind === "violin" && valuesOf(model, field).length !== 2) {
    return may(model, changes, options, ["split-unavailable"]);
  }
  return ok(model, changes, options);
}

export const REQUESTS = Object.freeze([
  {
    key: "editPlot.aggregate", weight: 3,
    generate(model, rng) {
      if (!isSummary(model) || model.kind === "pie") {
        return rng() < 0.15 && model.kind !== "pie" ? { args: { aggregate: pick(rng, AGGREGATES) } } : undefined;
      }
      return { args: { aggregate: pick(rng, others(AGGREGATES, model.aggregate)) } };
    },
    op: "editPlot",
    interpret(model, { args }, step) {
      if (!isSummary(model)) return refuse(model);
      if (model.kind === "pie" && !["sum", "count"].includes(args.aggregate)) return refuse(model);
      return ok(model, { aggregate: args.aggregate }, { step, sets: ["aggregate"] });
    }
  },
  {
    key: "editPlot.value", weight: 3, op: "editPlot",
    generate(model, rng) {
      if (model.value === undefined) return undefined;
      const candidates = others(measures(model), model.value);
      return candidates.length ? { args: { value: pick(rng, candidates) } } : undefined;
    },
    interpret(model, { args }, step) {
      if (model.value === undefined || !measures(model).includes(args.value)) return undefined;
      return ok(model, { value: args.value }, { step, sets: ["value"] });
    }
  },
  {
    key: "editPlot.category", weight: 2, op: "editPlot",
    generate(model, rng) {
      if (!hasCategory(model)) return undefined;
      const candidates = nominal(model).filter(field => field !== model.category && field !== model.series &&
        field !== model.color?.field);
      // A field changed and changed back is where a decision kept for it shows.
      if (candidates.includes(model.previousCategory) && rng() < 0.5) return { args: { category: model.previousCategory } };
      return candidates.length ? { args: { category: pick(rng, candidates) } } : undefined;
    },
    interpret(model, { args }, step) {
      if (!hasCategory(model) || args.category === model.series || args.category === model.category) return undefined;
      if (model.color?.field === model.category || model.color?.field === args.category) return undefined;
      // An order listed for the new field comes back with it; any other order
      // of the old categories says nothing certain about the new ones.
      const listed = model.orders[args.category];
      const changes = { category: args.category, previousCategory: model.category,
        ...(listed === undefined ? {} : { order: listed }) };
      if (listed !== undefined) return ok(model, changes, { step, sets: ["category", "order"], certain: ["order"] });
      const uncertain = model.order !== undefined ? ["order"] : [];
      return ok(model, changes, { step, sets: ["category"], uncertain });
    },
    // The same request through the category channel's encoder draws the same chart.
    twin: (model, { args }) => ["bar", "line"].includes(model.kind)
      ? { op: model.orientation === "horizontal" ? "encodeY" : "encodeX", args: { field: args.category } } : undefined
  },
  {
    key: "editPlot.orientation", weight: 3, op: "editPlot",
    generate(model, rng) {
      if (KINDS[model.kind].oriented) {
        return { args: { orientation: model.orientation === "vertical" ? "horizontal" : "vertical" } };
      }
      return rng() < 0.15 ? { args: { orientation: "horizontal" } } : undefined;
    },
    interpret(model, { args }, step) {
      if (!KINDS[model.kind].oriented) return refuse(model);
      if (args.orientation === model.orientation) return undefined;
      return ok(model, { orientation: args.orientation }, { step, sets: ["orientation"] });
    }
  },
  {
    key: "editPlot.color", weight: 2, op: "editPlot",
    generate(model, rng) {
      const candidates = nominal(model).filter(field => field !== model.category && field !== model.color?.field);
      if (candidates.length === 0 || model.kind === "pie") return undefined;
      if (KINDS[model.kind].series === "none" && rng() > 0.2) return undefined;
      return { args: { color: pick(rng, candidates) } };
    },
    interpret(model, { args }, step) {
      if (args.color === model.category || model.kind === "pie") return undefined;
      return colorField(model, args.color, step);
    }
  },
  {
    key: "editPlot.colorOff", weight: 2, op: "editPlot",
    generate(model) {
      if (model.color?.field === undefined && model.series === undefined) return undefined;
      return model.color?.implicit ? undefined : { args: { color: false } };
    },
    interpret(model, _step, step) {
      if ((model.color?.field === undefined && model.series === undefined) || model.color?.implicit) return undefined;
      return ok(model, { color: undefined, series: undefined }, { step, sets: ["color", "series"], certain: ["color", "count", "legend"] });
    }
  },
  {
    key: "switchMark", weight: 4, op: "switchMark",
    generate(model, rng) {
      if (!CATEGORY_KINDS.includes(model.kind)) return undefined;
      const to = pick(rng, others(CATEGORY_KINDS, model.kind));
      const args = { to };
      const target = KINDS[to];
      if (carriesSeries(model) && target.series === "none" && rng() < 0.85) args.color = false;
      if (to === "pie" && !["sum", "count"].includes(model.aggregate) && rng() < 0.85) args.aggregate = "sum";
      if (SUMMARY_TARGETS.includes(to) && !isSummary(model)) args.aggregate = pick(rng, AGGREGATES);
      if (target.oriented && !KINDS[model.kind].oriented) args.orientation = pick(rng, ["vertical", "horizontal"]);
      return { args };
    },
    interpret(model, { args }, step) {
      if (!CATEGORY_KINDS.includes(model.kind) || !CATEGORY_KINDS.includes(args.to) || args.to === model.kind) return undefined;
      const target = KINDS[args.to];
      const dropsColor = args.color === false;
      if (carriesSeries(model) && target.series === "none" && !dropsColor) return refuse(model);
      let statistic = args.aggregate ?? (isSummary(model) ? model.aggregate : undefined);
      if (args.to === "pie" && !["sum", "count"].includes(statistic)) return refuse(model);
      if (SUMMARY_TARGETS.includes(args.to) && statistic === undefined) return undefined;
      if (target.family !== "summary") statistic = undefined;
      const uncertain = [];
      let color = dropsColor ? undefined : model.color;
      let series = dropsColor || target.series !== "split" ? undefined : model.series;
      if (args.to === "pie") {
        // A pie colours its sectors by category; a constant colour on a pie is not specified.
        if (color?.value !== undefined) uncertain.push("color");
        if (color === undefined || color.field === model.category) color = { field: model.category, implicit: true };
        uncertain.push("axes");
      }
      if (model.kind === "pie") {
        // What a pie's own category colour becomes on another kind is not specified.
        if (color?.implicit) { color = undefined; uncertain.push("color", "legend"); }
        uncertain.push("axes");
      }
      if (model.series !== undefined && series === undefined && !dropsColor && target.series === "color" &&
          color?.value === undefined) {
        color = { field: model.series };
      }
      // The reverse: a colour field on a kind that only colours its marks is a
      // series on a kind that splits by colour, as colorField says of that kind.
      if (series === undefined && !dropsColor && target.series === "split" && KINDS[model.kind].series === "color" &&
          color?.field !== undefined && color.field !== model.category) {
        series = color.field;
      }
      // Coloured by its own category, a path kind may draw one path per
      // category (one point each) or one path in many colours: not specified.
      if (target.series === "split" && color?.field !== undefined && color.field === model.category) uncertain.push("count");
      if (model.kind === "strip" && (model.size !== undefined || model.shape !== undefined)) uncertain.push("size", "shape");
      // Where a constant opacity lands on a composite kind's parts is not specified.
      if (model.opacity !== undefined && !SUMMARY_TARGETS.includes(args.to)) uncertain.push("opacity");
      const orientation = target.oriented ? args.orientation ?? model.orientation ?? "vertical" : undefined;
      const changes = { kind: args.to, aggregate: statistic, series, color, orientation };
      const options = { step, sets: ["kind", ...(dropsColor ? ["color", "series"] : [])], uncertain };
      // Labels on a box or violin need a field to show; the documented answer
      // is a typed refusal that names removeMarkLabels.
      if (["box", "violin"].includes(args.to) && model.labels) {
        return may(model, changes, { ...options, uncertain: [...uncertain, "labels"] }, ["labels-not-kept"]);
      }
      return ok(model, changes, options);
    }
  },
  {
    key: "reviseData", weight: 2, op: "reviseData",
    generate(model, rng) {
      const field = pick(rng, nominal(model));
      const variants = ["scale:1.5", "half", `drop:${field}:${pick(rng, valuesOf(model, field))}`];
      return { variant: pick(rng, variants) };
    },
    args: (model, step) => ({ values: revisedRows(model.dataset, step.variant) }),
    interpret(model, step, index) {
      return ok(model, { rows: revisedRows(model.dataset, step.variant) }, { step: index, sets: ["rows"] });
    }
  },
  {
    key: "encodeColor.field", weight: 3, op: "encodeColor",
    generate(model, rng) {
      const candidates = others(nominal(model), model.color?.field);
      if (candidates.length === 0) return undefined;
      const field = pick(rng, candidates);
      if (KINDS[model.kind].series === "none" && field !== model.category && rng() > 0.2) return undefined;
      return { args: { field } };
    },
    interpret(model, { args }, step) {
      if (!nominal(model).includes(args.field) || args.field === model.color?.field) return undefined;
      if (model.kind === "pie") return args.field === model.category ? undefined : refuse(model);
      return colorField(model, args.field, step);
    },
    twin: (model, { args }) => model.kind === "pie" ? undefined : { op: "editPlot", args: { color: args.field } }
  },
  {
    // A measure colours points along a gradient, through the encoder or the plot editor alike.
    key: "encodeColor.measure", weight: 1, op: "encodeColor",
    generate: (model, rng) => model.kind === "scatter"
      ? { args: { field: pick(rng, measures(model)), fieldType: "quantitative" } } : undefined,
    interpret(model, { args }, step) {
      if (model.kind !== "scatter" || !measures(model).includes(args.field)) return undefined;
      return ok(model, { color: { field: args.field, measure: true }, series: undefined },
        { step, sets: ["color"], certain: ["color", "legend"] });
    },
    twin: (_model, { args }) => ({ op: "editPlot", args: { color: { field: args.field, fieldType: "quantitative" } } })
  },
  {
    // A constant opacity is the author's paint: it stays through a redraw as another kind.
    key: "encodeOpacity.value", weight: 1, op: "encodeOpacity",
    generate: (model, rng) => SUMMARY_TARGETS.includes(model.kind) ? { args: { value: pick(rng, [0.45, 0.7]) } } : undefined,
    interpret(model, { args }, step) {
      if (!SUMMARY_TARGETS.includes(model.kind) || args.value === model.opacity) return undefined;
      return ok(model, { opacity: args.value }, { step, sets: ["opacity"], certain: ["opacity"] });
    }
  },
  {
    key: "encodeColor.value", weight: 3, op: "encodeColor",
    generate(model, rng) {
      if (model.kind === "pie") return undefined;
      return { args: { value: pick(rng, others(COLORS, model.color?.value)) } };
    },
    interpret(model, { args }, step) {
      if (model.kind === "pie" || args.value === model.color?.value) return undefined;
      // One colour for a split line keeps its series; for other split kinds the series is not specified.
      const keepsSeries = model.series !== undefined && model.kind === "line";
      const uncertain = model.series !== undefined && !keepsSeries ? ["count", "series"] : [];
      return ok(model, { color: { value: args.value }, series: keepsSeries ? model.series : undefined },
        { step, sets: ["color"], uncertain, certain: ["color"] });
    }
  },
  {
    key: "encodeSize.value", weight: 1, op: "encodeSize",
    generate(model, rng) {
      return KINDS[model.kind].points ? { args: { value: pick(rng, [36, 100, 196]) } } : undefined;
    },
    interpret(model, { args }, step) {
      if (!KINDS[model.kind].points) return undefined;
      return ok(model, { size: { value: args.value } }, { step, sets: ["size"], certain: ["size"] });
    }
  },
  {
    key: "encodeSize.field", weight: 1, op: "encodeSize",
    generate(model, rng) {
      return KINDS[model.kind].points ? { args: { field: pick(rng, measures(model)) } } : undefined;
    },
    interpret(model, { args }, step) {
      if (!KINDS[model.kind].points) return undefined;
      return ok(model, { size: { field: args.field } }, { step, sets: ["size"], certain: ["size", "legend"] });
    }
  },
  {
    key: "encodeShape.value", weight: 1, op: "encodeShape",
    generate(model, rng) {
      return KINDS[model.kind].points ? { args: { value: pick(rng, SHAPES) } } : undefined;
    },
    interpret(model, { args }, step) {
      if (!KINDS[model.kind].points) return undefined;
      return ok(model, { shape: { value: args.value } }, { step, sets: ["shape"], certain: ["shape"] });
    }
  },
  {
    key: "encodeShape.field", weight: 1, op: "encodeShape",
    generate(model, rng) {
      return KINDS[model.kind].points ? { args: { field: pick(rng, nominal(model)) } } : undefined;
    },
    interpret(model, { args }, step) {
      if (!KINDS[model.kind].points) return undefined;
      return ok(model, { shape: { field: args.field } }, { step, sets: ["shape"], certain: ["shape", "legend"] });
    }
  },
  {
    key: "orderCategories", weight: 3, op: "orderCategories",
    generate(model, rng) {
      if (!hasCategory(model) || model.kind === "line") return undefined;
      const direction = pick(rng, ["ascending", "descending"]);
      const variants = ["by", "values"];
      if (isSummary(model)) variants.push("direction");
      const variant = pick(rng, variants);
      if (variant === "direction") return { args: { direction } };
      if (variant === "by") return { args: { by: { field: pick(rng, measures(model)), aggregate: pick(rng, AGGREGATES) }, direction } };
      const values = valuesOf(model, model.category);
      for (let index = values.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(rng() * (index + 1));
        [values[index], values[swap]] = [values[swap], values[index]];
      }
      return { args: { values } };
    },
    interpret(model, { args }, step) {
      if (!hasCategory(model) || model.kind === "line") return undefined;
      if (args.direction !== undefined && args.by === undefined && !isSummary(model)) return undefined;
      if (args.values !== undefined && !valuesOf(model, model.category).every(value => args.values.includes(value))) return undefined;
      const { [model.category]: replaced, ...kept } = model.orders;
      void replaced;
      const orders = args.values === undefined ? kept : { ...kept, [model.category]: args };
      return ok(model, { order: args, orders }, { step, sets: ["order"], certain: ["order"] });
    }
  },
  {
    key: "filterMarks", weight: 3, op: "filterMarks",
    generate(model, rng) {
      const field = pick(rng, nominal(model));
      const all = valuesOf(model, field);
      if (all.length < 3) return undefined;
      const keep = all.filter(() => rng() < 0.7);
      if (keep.length < 2 || keep.length === all.length) return undefined;
      return { args: { field, op: "oneOf", values: keep } };
    },
    interpret(model, { args }, step) {
      if (!nominal(model).includes(args.field)) return undefined;
      const changes = { filters: { ...model.filters, [args.field]: args.values } };
      // A mark that stands for several rows keeps only the fields it is drawn
      // by; a filter on another field may be refused (`selection-grain`), and
      // when it is accepted it keeps the rows it names.
      // A line is one mark per series, so its category is not on the marks.
      const markFields = model.kind === "line" ? [model.series, model.color?.field]
        : [model.category, model.series, model.color?.field];
      const onMarks = markFields.includes(args.field) || ["scatter", "strip"].includes(model.kind);
      return onMarks && model.kind !== "histogram"
        ? ok(model, changes, { step, sets: ["filter"] })
        : may(model, changes, { step, sets: ["filter"] }, ["selection-grain"]);
    }
  },
  {
    key: "removeMarkFilter", weight: 1, op: "removeMarkFilter",
    generate: model => Object.keys(model.filters).length ? { args: {} } : undefined,
    interpret(model, _step, step) {
      if (Object.keys(model.filters).length === 0) return undefined;
      return ok(model, { filters: {} }, { step, sets: ["filter"] });
    }
  },
  {
    key: "editTitle", weight: 2, op: "editTitle",
    generate: (model, rng) => ({ args: { text: pick(rng, others(TITLES, model.title)) } }),
    interpret: (model, { args }, step) => args.text === model.title ? undefined
      : ok(model, { title: args.text }, { step, sets: ["title"] })
  },
  {
    key: "removeTitle", weight: 1, op: "removeTitle",
    generate: model => typeof model.title === "string" && model.title !== REMOVED ? { args: {} } : undefined,
    interpret: (model, _step, step) => model.title === undefined || model.title === REMOVED ? undefined
      : ok(model, { title: REMOVED }, { step, sets: ["title"] })
  },
  {
    key: "editLegend", weight: 2, op: "editLegend",
    generate(model, rng) {
      if (legendExpectation({ ...model, legend: { removed: false } }) !== true) return undefined;
      return { args: { position: pick(rng, others(POSITIONS, model.legend.position)) } };
    },
    interpret(model, { args }, step) {
      if (legendExpectation({ ...model, legend: { removed: false } }) !== true) return undefined;
      return ok(model, { legend: { removed: false, position: args.position } }, { step, sets: ["legend"] });
    }
  },
  {
    key: "removeLegend", weight: 1, op: "removeLegend",
    generate: model => legendExpectation(model) === true ? { args: {} } : undefined,
    interpret: (model, _step, step) => legendExpectation(model) !== true ? undefined
      : ok(model, { legend: { removed: true, position: undefined } }, { step, sets: ["legend"] })
  },
  ...["X", "Y"].flatMap(axis => [
    {
      key: `edit${axis}AxisTitle`, weight: 1, op: `edit${axis}AxisTitle`,
      generate: (model, rng) => KINDS[model.kind].axes ? { args: { text: pick(rng, AXIS_TITLES) } } : undefined,
      interpret(model, { args }, step) {
        if (!KINDS[model.kind].axes) return undefined;
        const role = axisRole(model, axis.toLowerCase());
        return ok(model, { axes: withAxis(model, role, { title: args.text, removed: axisState(model, role).removed && "partial" }) },
          { step, sets: [`axis:${role}`] });
      }
    },
    {
      key: `edit${axis}AxisLabels`, weight: 1, op: `edit${axis}AxisLabels`,
      generate: (model, rng) => KINDS[model.kind].axes ? { args: { color: pick(rng, COLORS) } } : undefined,
      interpret(model, { args }, step) {
        if (!KINDS[model.kind].axes) return undefined;
        const role = axisRole(model, axis.toLowerCase());
        return ok(model, { axes: withAxis(model, role, { labelColor: args.color, removed: axisState(model, role).removed && "partial" }) },
          { step, sets: [`axis:${role}`] });
      }
    },
    {
      key: `remove${axis}Axis`, weight: 1, op: `remove${axis}Axis`,
      generate: model => KINDS[model.kind].axes && axisState(model, axisRole(model, axis.toLowerCase())).removed !== true
        ? { args: {} } : undefined,
      interpret(model, _step, step) {
        if (!KINDS[model.kind].axes) return undefined;
        const role = axisRole(model, axis.toLowerCase());
        return ok(model, { axes: withAxis(model, role, { title: undefined, labelColor: undefined, removed: true }) },
          { step, sets: [`axis:${role}`] });
      }
    }
  ]),
  ...[["Horizontal", "y"], ["Vertical", "x"]].map(([direction, axis]) => ({
    key: `edit${direction}Grid`, weight: 1, op: `edit${direction}Grid`,
    generate: (model, rng) => KINDS[model.kind].axes ? { args: { color: pick(rng, COLORS) } } : undefined,
    interpret(model, { args }, step) {
      if (!KINDS[model.kind].axes) return undefined;
      const role = axisRole(model, axis);
      return ok(model, { grid: { ...model.grid, [role]: { color: args.color } } }, { step, sets: [`grid:${role}`] });
    }
  })),
  {
    key: "removeGrid", weight: 1, op: "removeGrid",
    generate: model => KINDS[model.kind].axes && !model.gridRemoved ? { args: {} } : undefined,
    interpret: (model, _step, step) => !KINDS[model.kind].axes ? undefined
      : ok(model, { grid: {}, gridRemoved: true }, { step, sets: ["grid"] })
  },
  {
    key: "createMarkLabels", weight: 2, op: "createMarkLabels",
    generate: model => model.labels || model.kind === "violin" ? undefined : { args: {} },
    interpret: (model, _step, step) => model.labels || model.kind === "violin" ? undefined
      : ok(model, { labels: true }, { step, sets: ["labels"], certain: ["labels"] })
  },
  {
    key: "removeMarkLabels", weight: 1, op: "removeMarkLabels",
    generate: model => model.labels ? { args: {} } : undefined,
    interpret: (model, _step, step) => !model.labels ? undefined
      : ok(model, { labels: false }, { step, sets: ["labels"], certain: ["labels"] })
  },
  {
    key: "removeEncoding.color", weight: 2, op: "removeEncoding",
    generate: model => model.color !== undefined && !model.color.implicit ? { args: { channel: "color" } } : undefined,
    interpret(model, _step, step) {
      if (model.color === undefined || model.color.implicit) return undefined;
      // Whether a split stays split once its colour is removed is not specified.
      // Nor which colour a later kind that colours by series then draws.
      const uncertain = model.series !== undefined ? ["count", "legend", "color"] : [];
      return ok(model, { color: undefined }, { step, sets: ["color"], uncertain });
    },
    // Removing a colour field is the plot editor's `color: false` on the same plot.
    twin: model => model.color?.field !== undefined && model.color.measure === undefined
      ? { op: "editPlot", args: { color: false } } : undefined
  },
  {
    key: "createRegression", weight: 1, op: "createRegression",
    generate: model => model.kind === "scatter" && !model.regression ? { args: {} } : undefined,
    interpret: (model, _step, step) => model.kind !== "scatter" || model.regression ? undefined
      : ok(model, { regression: true }, { step, sets: ["regression"] })
  },
  {
    key: "removeRegression", weight: 1, op: "removeRegression",
    generate: model => model.regression ? { args: {} } : undefined,
    interpret: (model, _step, step) => !model.regression ? undefined
      : ok(model, { regression: false }, { step, sets: ["regression"] })
  },
  {
    key: "editPlot.y", weight: 1, op: "editPlot",
    generate(model, rng) {
      if (model.kind !== "scatter") return undefined;
      const candidates = measures(model).filter(field => field !== model.x && field !== model.y);
      return candidates.length ? { args: { y: pick(rng, candidates) } } : undefined;
    },
    interpret(model, { args }, step) {
      if (model.kind !== "scatter" || args.y === model.y || args.y === model.x) return undefined;
      // A regression is fitted again to the fields the plot shows.
      return ok(model, { y: args.y }, { step, sets: ["y"] });
    }
  }
]);

const REQUEST_BY_KEY = new Map(REQUESTS.map(request => [request.key, request]));

/** Draws one call that is meaningful for the model, or undefined when none could be drawn. */
export function generateStep(model, rng, index) {
  const total = REQUESTS.reduce((sum, request) => sum + request.weight, 0);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let roll = rng() * total;
    const request = REQUESTS.find(candidate => (roll -= candidate.weight) < 0) ?? REQUESTS.at(-1);
    const drawn = request.generate(model, rng);
    if (drawn === undefined) continue;
    const step = { key: request.key, op: request.op, ...drawn };
    if (step.args === undefined) step.args = request.args(model, step);
    const interpretation = interpretStep(model, step, index);
    if (interpretation === undefined) continue;
    if (interpretation.expect !== "refuse" && !viable(interpretation.model)) continue;
    return freezeDeep(step);
  }
  return undefined;
}

/** The model after the call, or undefined when the call means nothing in this model. */
export function interpretStep(model, step, index) {
  const request = REQUEST_BY_KEY.get(step.key);
  if (request === undefined) throw new Error(`Unknown request "${step.key}".`);
  return request.interpret(model, step, index);
}

/** The same request through another door (an encoder, the plot editor), or undefined. */
export function twinOf(model, step) {
  return REQUEST_BY_KEY.get(step.key)?.twin?.(model, step);
}

/**
 * A step written by hand, for a recorded repro: `input` is the call's options,
 * or for reviseData the variant of the rows (see revisedRows).
 */
export function makeStep(key, input, dataset) {
  const request = REQUEST_BY_KEY.get(key);
  if (request === undefined) throw new Error(`Unknown request "${key}".`);
  if (key === "reviseData") return freezeDeep({ key, op: request.op, variant: input, args: { values: revisedRows(dataset, input) } });
  return freezeDeep({ key, op: request.op, args: input ?? {} });
}

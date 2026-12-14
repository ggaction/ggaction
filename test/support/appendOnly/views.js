// Reads the drawn chart of any structure the pool builds and compares it with
// the model: the plot's own view inside a composition, each cell of a facet
// with the rows of its value, and the probes of decisions that a mark count or
// a colour does not show (pool.js).

import { MARK } from "./corpus.js";
import { checkDrawn, rowIdsOf, textOf } from "./drawn.js";
import { REMOVED, isUncertain, visibleRows } from "./model.js";

const objectsOf = program => program?.graphicSpec?.objects ?? {};

// The plot's own view: a composition draws it as its `main` child.
function plotView(program, model) {
  return model.composed ? program.children?.[MARK] : program;
}

// Every view the model's rows are drawn in, with the model of that view.
function views(program, model) {
  const view = plotView(program, model);
  if (view === undefined) return [];
  // The title belongs to the whole figure, and a composition collects the
  // legends of its views: both are read once, from the whole figure.
  const shared = { title: undefined, uncertain: [...model.uncertain, ...(model.composed ? ["legend"] : [])] };
  if (model.facet === undefined || view.compositionSpec?.type !== "facet") return [{ program: view, model: { ...model, ...shared } }];
  const { values } = view.compositionSpec.facet;
  const cells = Object.values(view.children ?? {});
  // A facet shares its legend and its outer axes among the cells.
  return cells.map((cell, index) => ({
    program: cell,
    model: { ...model, ...shared, uncertain: [...shared.uncertain, "legend", "axes"],
      // A cell shows its facet value, and nothing when a filter excludes it.
      filters: { ...model.filters, [model.facet]: (model.filters[model.facet] ?? [values[index]]).filter(value => value === values[index]) },
      orderRows: visibleRows(model) }
  }));
}

function chartTitles(program, model) {
  const view = plotView(program, model);
  const texts = [program, view, ...Object.values(view?.children ?? {})]
    .map(candidate => textOf(objectsOf(candidate).chartTitle)).filter(Boolean);
  return [...new Set(texts)];
}

const violation = (model, property, decision, message) => ({ property, decision, setAt: model.setAt[decision], message });

// The graphics a plot draws: its own and its parts (`main`, `mainCenter`, `main-cell-…`).
function plotGraphics(program) {
  return Object.entries(objectsOf(program)).filter(([id]) => id === MARK || id.startsWith(MARK)).map(([, object]) => object);
}

function hasProperty(program, [property, value]) {
  return plotGraphics(program).some(object => object.properties?.[property] === value ||
    (object.items ?? []).some(item => item.properties?.[property] === value));
}

// `options` restates every key of `subset`.
function restates(options, subset) {
  if (subset === null || typeof subset !== "object") return options === subset;
  if (options === null || typeof options !== "object") return false;
  return Object.entries(subset).every(([key, value]) => restates(options[key], value));
}

// The labels of whichever position axis lays out the ordered field, in drawn order.
function axisOrder(program, values) {
  for (const axis of ["x", "y"]) {
    const labels = (objectsOf(program)[`${axis}AxisLabels`]?.items ?? [])
      .filter(item => values.includes(item.properties?.text))
      .sort((left, right) => left.properties[axis] - right.properties[axis]);
    if (labels.length >= 2) return labels.map(item => item.properties.text);
  }
  return undefined;
}

const PROBES = Object.freeze({
  "canvas-size": (program, model, { width, height }) => {
    const canvas = objectsOf(program).canvas?.properties;
    // The figure takes the size asked for, or grows past it to hold its guides.
    return canvas && canvas.width >= width - 0.5 && canvas.height >= height - 0.5 ? undefined
      : `asked for a ${width}x${height} Canvas, drew ${canvas?.width}x${canvas?.height}`;
  },
  facet: (program, model, { field }) => plotView(program, model)?.compositionSpec?.facet?.field === field ? undefined
    : `the chart is no longer faceted by ${field}`,
  side: (program, model, { present }) => (program.children?.side !== undefined) === present ? undefined
    : present ? "the adjacent chart is gone" : "the removed adjacent chart is still drawn",
  layer: (program, model, { present }) => {
    const drawn = views(program, model).filter(view => (objectsOf(view.program).second?.items ?? []).length > 0);
    if (present && drawn.length === 0) return "the second mark is no longer drawn";
    if (!present && drawn.length > 0) return "the removed second mark is still drawn";
    return undefined;
  },
  editor: (program, model, { options, drawn, absent }) => {
    const drawnViews = views(program, model);
    for (const view of drawnViews) {
      const stored = view.program.materializationConfigs?.plots?.[MARK]?.options;
      if (!restates(stored, options)) return `the plot no longer restates ${JSON.stringify(options)}`;
      if (absent && objectsOf(view.program)[absent] !== undefined) return `${absent} is drawn again`;
    }
    // A facet cell draws only the parts its rows call for (a cell of falling
    // steps has no rising bar), so the edited part shows in some view.
    const showing = drawnViews.filter(view => visibleRows(view.model).length > 0);
    if (drawn && showing.length && !isUncertain(model, "drawn-parts") && !showing.some(view => hasProperty(view.program, drawn))) {
      return `no graphic of the plot has ${drawn[0]} ${JSON.stringify(drawn[1])}`;
    }
    return undefined;
  },
  "label-order": (program, model, { values }) => {
    for (const view of views(program, model)) {
      const shown = new Set(visibleRows(view.model).map(row => String(row[model.category])));
      const expected = values.map(String).filter(value => shown.has(value));
      const drawn = axisOrder(view.program, expected);
      // A family may leave out a category it cannot draw from the rows it has
      // (a density of one row); the ones it draws keep the order asked for.
      if (drawn && JSON.stringify(drawn) !== JSON.stringify(expected.filter(value => drawn.includes(value)))) {
        return `expected categories ${JSON.stringify(expected)}, drew ${JSON.stringify(drawn)}`;
      }
    }
    return undefined;
  }
});

// What a family plot shows that the model decides: it is drawn, and no item
// stands for a row the filters exclude.
function checkFamily(program, model) {
  const found = [];
  if (plotGraphics(program).length === 0) found.push(violation(model, "mark", "kind", `the chart has no "${MARK}" plot`));
  else if (visibleRows(model).length > 0 && plotGraphics(program).every(object => (object.items ?? []).length === 0)) {
    found.push(violation(model, "mark-empty", "filter", `the plot draws nothing for ${visibleRows(model).length} rows`));
  }
  if (Object.keys(model.filters).length) {
    const visible = new Set(visibleRows(model).map(row => row.id));
    const outside = plotGraphics(program).flatMap(object => object.items ?? [])
      .map(item => rowIdsOf(item, model.dataset)).filter(Boolean).filter(ids => ids.some(id => !visible.has(id)));
    if (outside.length) found.push(violation(model, "filter", "filter", `${outside.length} items stand for rows outside ${JSON.stringify(model.filters)}`));
  }
  return found;
}

/** Every way the drawn chart disagrees with the model, in any structure. */
export function checkModel(program, model) {
  const found = [];
  const drawnViews = views(program, model);
  if (drawnViews.length === 0) return [violation(model, "view", "composition", "the plot's own view is gone")];
  for (const view of drawnViews) {
    found.push(...(model.family ? checkFamily(view.program, view.model) : checkDrawn(view.program, view.model)));
  }
  const titles = chartTitles(program, model);
  if (model.title === REMOVED && titles.length) found.push(violation(model, "title", "title", `removed title still reads "${titles[0]}"`));
  if (typeof model.title === "string" && model.title !== REMOVED && !isUncertain(model, "title") && !titles.includes(model.title)) {
    found.push(violation(model, "title", "title", `expected title "${model.title}", drew ${JSON.stringify(titles)}`));
  }
  for (const [name, probe] of Object.entries(model.probes ?? {})) {
    if (isUncertain(model, name) || isUncertain(model, `probe:${name}`)) continue;
    const message = PROBES[probe.kind](program, model, probe.args);
    if (message) found.push({ property: `probe:${name}`, decision: name, setAt: probe.setAt, message });
  }
  return found;
}

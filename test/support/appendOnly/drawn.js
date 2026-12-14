// Reads the drawn chart (`graphicSpec`) and compares it with the test model.
//
// Only concrete output is read: mark items, their paint and position, the
// rows each item stands for (its lineage), and guide text. A check that the
// model cannot decide is skipped; every violation names the model decision it
// contradicts so a failure says which earlier call lost what.

import { MARK } from "./corpus.js";
import {
  KINDS, REMOVED, aggregate, axisFor, axisRole, isUncertain, legendExpectation, visibleRows
} from "./model.js";

const distinct = values => [...new Set(values)];
const normalize = value => String(value).replace(/\s+/g, " ").trim();
const TOLERANCE = 1e-9;

const objectsOf = program => program.graphicSpec.objects;
const itemsOf = object => object?.items ?? [];

export function textOf(object) {
  if (object === undefined) return undefined;
  if (typeof object.properties?.text === "string") return object.properties.text;
  const texts = itemsOf(object).map(item => item.properties?.text).filter(text => typeof text === "string");
  return texts.length ? texts.join(" ") : undefined;
}

// The source row ids an item stands for, when its lineage points at the
// dataset (or a revision of it) rather than at derived rows.
export function rowIdsOf(item, dataset) {
  const lineage = item.identity?.lineage;
  if (lineage === undefined || typeof lineage.data !== "string" || !lineage.data.startsWith(dataset)) return undefined;
  if (!/^\d*$/.test(lineage.data.slice(dataset.length))) return undefined;
  const ids = [];
  for (const key of lineage.rowKeys ?? []) {
    let decoded;
    try { decoded = JSON.parse(key); } catch { return undefined; }
    if (!Array.isArray(decoded) || decoded[0] !== "scalar" || decoded[1]?.[0]?.[0] !== "string") return undefined;
    ids.push(decoded[1][0][1]);
  }
  return ids.length ? ids : undefined;
}

function itemRows(model, items) {
  const byId = new Map(model.rows.map(row => [row.id, row]));
  return items.map(item => {
    const ids = rowIdsOf(item, model.dataset);
    if (ids === undefined) return undefined;
    const rows = ids.map(id => byId.get(id));
    return rows.every(Boolean) ? rows : undefined;
  });
}

const uniqueValue = (rows, field) => {
  const values = distinct(rows.map(row => row[field]));
  return values.length === 1 ? values[0] : undefined;
};

function paintOf(item, kind) {
  return kind === "line" ? item.properties.stroke ?? item.properties.fill : item.properties.fill ?? item.properties.stroke;
}

// The box an item covers: a rectangle, a circle, or the points of a path.
function boxOf({ properties }) {
  if (Array.isArray(properties.commands)) {
    const points = properties.commands.filter(command => Number.isFinite(command.x) && Number.isFinite(command.y));
    if (points.length === 0) return undefined;
    const xs = points.map(point => point.x), ys = points.map(point => point.y);
    return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  }
  if (typeof properties.x !== "number" || typeof properties.y !== "number") return undefined;
  if (properties.radius !== undefined) {
    return { minX: properties.x - properties.radius, minY: properties.y - properties.radius,
      maxX: properties.x + properties.radius, maxY: properties.y + properties.radius };
  }
  const width = properties.width ?? 0, height = properties.height ?? 0;
  return { minX: Math.min(properties.x, properties.x + width), minY: Math.min(properties.y, properties.y + height),
    maxX: Math.max(properties.x, properties.x + width), maxY: Math.max(properties.y, properties.y + height) };
}

// Centre of an item along an axis.
function centreOf(item, axis) {
  const box = boxOf(item);
  if (box === undefined) return undefined;
  return axis === "x" ? (box.minX + box.maxX) / 2 : (box.minY + box.maxY) / 2;
}

function bounds(items) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const item of items) {
    const box = boxOf(item);
    if (box === undefined) return undefined;
    minX = Math.min(minX, box.minX); minY = Math.min(minY, box.minY);
    maxX = Math.max(maxX, box.maxX); maxY = Math.max(maxY, box.maxY);
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : undefined;
}

// ------------------------------------------------------------ expectations --

/** Categories in the order the model expects, as groups of tied categories. */
export function expectedOrder(model) {
  const { order } = model;
  const rows = visibleRows(model);
  // A facet cell draws its own categories in the order of the whole facet.
  const keyRows = model.orderRows ?? rows;
  const categories = distinct(rows.map(row => row[model.category]));
  if (order.values !== undefined) {
    return order.values.filter(value => categories.includes(value)).map(value => [value]);
  }
  const field = order.by?.field ?? model.value;
  const statistic = order.by?.aggregate ?? model.aggregate;
  if (statistic === undefined) return undefined;
  if (order.by === undefined && model.series !== undefined && !["sum", "count", "min", "max"].includes(statistic)) {
    return undefined;
  }
  const keyed = categories.map(category => ({
    category,
    key: aggregate(statistic, keyRows.filter(row => row[model.category] === category).map(row => row[field]))
  }));
  keyed.sort((left, right) => order.direction === "descending" ? right.key - left.key : left.key - right.key);
  const groups = [];
  for (const entry of keyed) {
    const last = groups.at(-1);
    if (last && Math.abs(last.key - entry.key) <= TOLERANCE * Math.max(1, Math.abs(entry.key))) last.categories.push(entry.category);
    else groups.push({ key: entry.key, categories: [entry.category] });
  }
  return groups.map(group => group.categories);
}

export function expectedMarkCount(model) {
  const rows = visibleRows(model);
  const pairs = field => distinct(rows.map(row => JSON.stringify([row[model.category], row[field]]))).length;
  const categories = model.category === undefined ? 0 : distinct(rows.map(row => row[model.category])).length;
  switch (model.kind) {
    case "bar": case "dot": case "lollipop":
      return model.series === undefined ? categories : pairs(model.series);
    case "pie":
      return categories;
    case "box":
      return model.series === undefined ? categories : pairs(model.series);
    // One path per series; a series of one point is a path with no segment.
    case "line":
      return model.series === undefined ? Math.min(categories, 1) : distinct(rows.map(row => row[model.series])).length;
    case "violin": {
      const groups = model.series === undefined ? [model.category] : [model.category, model.series];
      const sizes = new Map();
      for (const row of rows) {
        const key = JSON.stringify(groups.map(field => row[field]));
        sizes.set(key, (sizes.get(key) ?? 0) + 1);
      }
      return [...sizes.values()].every(size => size >= 2) ? sizes.size : undefined;
    }
    case "scatter": case "strip":
      return rows.length;
    default:
      return undefined;
  }
}

// ------------------------------------------------------------------ checks --

function violation(model, property, decision, message) {
  return { property, decision, setAt: model.setAt[decision], message };
}

/** Every way the drawn chart disagrees with the model. */
export function checkDrawn(program, model) {
  const objects = objectsOf(program);
  const found = [];
  const fail = (property, decision, message) => found.push(violation(model, property, decision, message));
  const main = objects[MARK];
  if (main === undefined) {
    fail("mark", "kind", `the chart has no "${MARK}" mark`);
    return found;
  }
  const items = itemsOf(main);
  const kind = KINDS[model.kind];
  const rowsOfItems = itemRows(model, items);
  const visible = visibleRows(model);
  const visibleIds = new Set(visible.map(row => row.id));

  // Mark count.
  if (!isUncertain(model, "count")) {
    const expected = expectedMarkCount(model);
    if (expected !== undefined && items.length !== expected) {
      fail("mark-count", model.series !== undefined ? "series" : "filter",
        `expected ${expected} ${model.kind} marks, drew ${items.length}`);
    }
  }

  // Filters: no item stands for a row the filters exclude.
  if (Object.keys(model.filters).length && rowsOfItems.some(rows => rows?.some(row => !visibleIds.has(row.id)))) {
    fail("filter", "filter", `an item stands for rows outside ${JSON.stringify(model.filters)}`);
  }

  // Colour.
  if (!isUncertain(model, "color") && items.length) {
    const paints = items.map(item => paintOf(item, model.kind));
    if (model.color?.value !== undefined) {
      const off = items.filter(item => item.properties.fill !== model.color.value && item.properties.stroke !== model.color.value);
      if (off.length) fail("color-value", "color", `${off.length} of ${items.length} marks are not ${model.color.value} (${distinct(paints).join(", ")})`);
    } else if (model.color?.field !== undefined) {
      const field = model.color.field;
      const groups = new Map();
      rowsOfItems.forEach((rows, index) => {
        const value = rows === undefined ? undefined : uniqueValue(rows, field);
        if (value === undefined) return;
        if (!groups.has(value)) groups.set(value, new Set());
        groups.get(value).add(paints[index]);
      });
      if (groups.size > 0) {
        const mixed = [...groups].filter(([, set]) => set.size > 1).map(([value]) => value);
        if (mixed.length) fail("color-field", "color", `marks of ${field} = ${mixed.join(", ")} have several colours`);
        const firstPaints = [...groups.values()].map(set => [...set][0]);
        if (groups.size <= 10 && !model.color.measure && distinct(firstPaints).length !== groups.size) {
          fail("color-field", "color", `${groups.size} values of ${field} share ${distinct(firstPaints).length} colours`);
        }
      } else if (field === model.category && !rowsOfItems.some(Boolean)) {
        const categories = distinct(visible.map(row => row[field])).length;
        if (categories <= 10 && distinct(paints).length !== categories) {
          fail("color-field", "color", `${categories} categories drawn in ${distinct(paints).length} colours`);
        }
      }
    } else if (model.series === undefined && !isUncertain(model, "series") && distinct(paints).length > 1) {
      fail("color-default", "color", `marks without a colour field are drawn in ${distinct(paints).length} colours`);
    }
  }

  // A constant opacity on every mark.
  if (model.opacity !== undefined && !isUncertain(model, "opacity") && items.length) {
    const off = items.filter(item => ![item.properties.opacity, item.properties.fillOpacity, item.properties.strokeOpacity]
      .some(value => Math.abs((value ?? 1) - model.opacity) <= TOLERANCE));
    if (off.length) fail("opacity", "opacity", `${off.length} of ${items.length} marks are not at opacity ${model.opacity}`);
  }

  // Category order along the category axis.
  if (model.order !== undefined && !isUncertain(model, "order") && kind.oriented && model.kind !== "line") {
    const expected = expectedOrder(model);
    const axis = axisFor(model, "category");
    const drawn = expected && drawnOrder(objects, items, rowsOfItems, model, axis);
    if (expected && drawn) {
      const groups = expected.map(group => group.map(normalize));
      const flat = drawn.map(normalize).filter(category => groups.some(group => group.includes(category)));
      let position = 0;
      for (const group of groups) {
        const slice = flat.slice(position, position + group.length);
        if (slice.length !== group.length || slice.some(category => !group.includes(category))) {
          fail("order", "order", `expected ${JSON.stringify(expected)}, drew ${JSON.stringify(drawn)}`);
          break;
        }
        position += group.length;
      }
    }
  }

  // Title.
  if (model.title === REMOVED) {
    if (textOf(objects.chartTitle)) fail("title", "title", `removed title still reads "${textOf(objects.chartTitle)}"`);
  } else if (model.title !== undefined && textOf(objects.chartTitle) !== model.title) {
    fail("title", "title", `expected title "${model.title}", drew "${textOf(objects.chartTitle)}"`);
  }

  // Legend.
  // A gradient legend draws strips rather than a "Legend" group.
  const legendIds = Object.keys(objects).filter(id => id.includes("Legend") || /GradientStrips$/.test(id));
  const legend = legendExpectation(model);
  if (legend === true && legendIds.length === 0) fail("legend-missing", "legend", "expected a legend, drew none");
  if (legend === false && legendIds.length > 0) fail("legend-unexpected", "legend", `expected no legend, drew ${legendIds.join(", ")}`);
  if (legend === true && legendIds.length && model.legend.position !== undefined) {
    const marks = bounds(items);
    const anchors = legendIds.flatMap(id => itemsOf(objects[id]).length ? itemsOf(objects[id]) : [objects[id]])
      .map(object => object.properties).filter(properties => typeof properties?.x === "number" && typeof properties?.y === "number");
    if (marks && anchors.length) {
      const x = anchors.reduce((sum, point) => sum + point.x, 0) / anchors.length;
      const y = anchors.reduce((sum, point) => sum + point.y, 0) / anchors.length;
      const placed = { top: y < marks.minY, bottom: y > marks.maxY, left: x < marks.minX, right: x > marks.maxX }[model.legend.position];
      if (!placed) fail("legend-position", "legend", `legend is not on the ${model.legend.position} of the marks`);
    }
  }

  // Mark labels.
  const labels = objects[`${MARK}-labels`];
  if (!isUncertain(model, "labels")) {
    if (model.labels && visibleRows(model).length > 0 && itemsOf(labels).length === 0) fail("labels", "labels", "expected mark labels, drew none");
    if (!model.labels && model.setAt.labels !== undefined && itemsOf(labels).length > 0) fail("labels", "labels", "removed labels are still drawn");
  }

  // Axes and grid, by the role each axis shows.
  if (kind.axes && !isUncertain(model, "axes")) {
    for (const axis of ["x", "y"]) {
      const role = axisRole(model, axis);
      const state = model.axes[role];
      const decision = `axis:${role}`;
      const parts = Object.keys(objects).filter(id => id.startsWith(`${axis}Axis`));
      if (state?.removed === true) {
        if (parts.length) fail("axis-removed", decision, `removed ${role} axis is drawn as ${parts.join(", ")}`);
        continue;
      }
      if (state?.title !== undefined && textOf(objects[`${axis}AxisTitle`]) !== state.title) {
        fail("axis-title", decision, `expected ${role} axis title "${state.title}", drew "${textOf(objects[`${axis}AxisTitle`])}"`);
      }
      if (state?.labelColor !== undefined) {
        const fills = itemsOf(objects[`${axis}AxisLabels`]).map(item => item.properties.fill);
        if (fills.length === 0 || fills.some(fill => fill !== state.labelColor)) {
          fail("axis-labels", decision, `expected ${role} axis labels in ${state.labelColor}, drew ${distinct(fills).join(", ") || "none"}`);
        }
      }
      if (state?.title === undefined && !state?.removed && objects[`${axis}AxisTitle`] !== undefined) {
        const text = textOf(objects[`${axis}AxisTitle`]) ?? "";
        if (role === "category" && text !== model.category) {
          fail("axis-title-inferred", "category", `category axis title reads "${text}", the category is ${model.category}`);
        }
        if (role === "value" && !text.includes(model.value)) {
          fail("axis-title-inferred", "value", `value axis title reads "${text}", the measured field is ${model.value}`);
        }
      }
      const grid = model.grid[role];
      const gridId = axis === "y" ? "horizontalGridLines" : "verticalGridLines";
      if (grid?.color !== undefined) {
        const strokes = itemsOf(objects[gridId]).map(item => item.properties.stroke);
        if (strokes.length === 0 || strokes.some(stroke => stroke !== grid.color)) {
          fail("grid", `grid:${role}`, `expected ${gridId} in ${grid.color}, drew ${distinct(strokes).join(", ") || "none"}`);
        }
      } else if (model.gridRemoved && objects[gridId] !== undefined && itemsOf(objects[gridId]).length) {
        fail("grid-removed", "grid", `removed grid is drawn as ${gridId}`);
      }
    }
  }

  // Point size and shape.
  if (kind.points && !isUncertain(model, "size") && model.size !== undefined && main.type === "circle") {
    const radii = distinct(items.map(item => Math.round(item.properties.radius * 1e6)));
    if (model.size.value !== undefined && radii.length !== 1) fail("size", "size", `a constant size drew ${radii.length} radii`);
    if (model.size.field !== undefined && distinct(visible.map(row => row[model.size.field])).length > 1 && radii.length < 2) {
      fail("size", "size", `size by ${model.size.field} drew one radius`);
    }
  }
  if (kind.points && !isUncertain(model, "shape") && model.shape?.value !== undefined && main.type === "circle") {
    fail("shape", "shape", `shape ${model.shape.value} is drawn as circles`);
  }

  // Regression.
  const regression = objects[`${MARK}RegressionLines`];
  if (model.regression && itemsOf(regression).length === 0) fail("regression", "regression", "expected a regression line, drew none");
  if (!model.regression && model.setAt.regression !== undefined && itemsOf(regression).length) {
    fail("regression", "regression", "removed regression is still drawn");
  }

  return found;
}

// Categories along the axis: from the rows each mark stands for, or else from
// the axis labels.
function drawnOrder(objects, items, rowsOfItems, model, axis) {
  const positions = new Map();
  items.forEach((item, index) => {
    const rows = rowsOfItems[index];
    const category = rows && uniqueValue(rows, model.category);
    const centre = centreOf(item, axis);
    if (category === undefined || centre === undefined) return;
    if (!positions.has(category)) positions.set(category, []);
    positions.get(category).push(centre);
  });
  if (positions.size >= 2) {
    const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
    return [...positions].sort((left, right) => mean(left[1]) - mean(right[1])).map(([category]) => category);
  }
  // A wrapped label is several text items close together along the axis: the
  // labels of `count` categories are the `count` groups between the widest gaps.
  // A facet cell labels every category of the facet's shared axis.
  const count = distinct((model.orderRows ?? visibleRows(model)).map(row => row[model.category])).length;
  const labels = itemsOf(objects[`${axis}AxisLabels`]).filter(item => typeof item.properties?.text === "string")
    .sort((left, right) => left.properties[axis] - right.properties[axis] ||
      left.properties[axis === "x" ? "y" : "x"] - right.properties[axis === "x" ? "y" : "x"]);
  if (labels.length < count || count < 2) return undefined;
  const gaps = labels.slice(1).map((label, index) => ({ index: index + 1, gap: label.properties[axis] - labels[index].properties[axis] }));
  const cuts = gaps.sort((left, right) => right.gap - left.gap).slice(0, count - 1).map(entry => entry.index).sort((left, right) => left - right);
  const groups = [0, ...cuts].map((start, index) => labels.slice(start, [...cuts, labels.length][index]));
  return groups.map(lines => lines.map(line => line.properties.text).join(" ").replace(/\s+/g, " ").trim());
}

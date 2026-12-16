import { registerActionArgumentReader } from "../../core/action.js";
import { isPlainObject } from "../../core/immutable.js";
import { axisThemeOffset } from "../theme/state.js";
import { PLOT_LEGEND_POSITIONS } from "../../layout/legend.js";
import { CATEGORICAL_LEGEND_KINDS } from "../../grammar/legendBlocks.js";

// One word restores a guide offset: "auto". It is read as the offset the
// guide has when its author states none, so an edit that sets an offset and
// an edit that says "auto" leave the chart as it was drawn before both. The
// axis title's offset is measured from its labels, so its own action reads
// the word; every other guide offset has a stated default, given here.
export const OFFSET_RESET = "auto";

const AXIS_LABEL_OFFSET = Object.freeze({ x: 18, y: 12 });
const channelOf = operation => /^(?:create|edit)X/u.test(operation) ? "x" : "y";

const DEFAULTS = Object.freeze({
  labels: (program, operation) => ({
    offset: axisThemeOffset(program.materializationConfigs.theme, "labels") ?? AXIS_LABEL_OFFSET[channelOf(operation)],
    alongOffset: 0
  }),
  ticks: () => ({ alongOffset: 0 }),
  title: () => ({ offset: 0, alongOffset: 0 }),
  // An axis request states its frame offset and, nested, its parts' offsets.
  frame(program, operation) {
    const labels = DEFAULTS.labels(program, operation), ticks = DEFAULTS.ticks();
    return { offset: 0, labels, ticks, ticksAndLabels: { labels, ticks } };
  }
});

function reset(args, defaults) {
  if (!isPlainObject(args)) return args;
  let next = args;
  for (const [key, value] of Object.entries(defaults)) {
    if (isPlainObject(value)) {
      const nested = reset(args[key], value);
      if (nested !== args[key]) next = { ...next, [key]: nested };
    } else if (args[key] === OFFSET_RESET) next = { ...next, [key]: value };
  }
  return next;
}

// One reader per kind, so registering a class again registers the same one.
const READERS = Object.freeze(Object.fromEntries(Object.keys(DEFAULTS).map(kind =>
  [kind, (program, args, operation) => reset(args, DEFAULTS[kind](program, operation))])));
const reader = kind => READERS[kind];

// An axis stated inside another request (a plot's `guides.axes`) is read as
// its own action reads it, so a check made before that action runs sees the
// offsets the action will draw.
export function readAxisOffsets(program, args, operation) {
  return READERS.frame(program, args, operation);
}

// A legend's default offset is its kind's, and the layout measures from it.
export function legendOffsetDefault(kind, config) {
  if (PLOT_LEGEND_POSITIONS.includes(config.position)) return 8;
  return CATEGORICAL_LEGEND_KINDS.includes(kind) ? 8 : 30;
}

export function registerGuideOffsetResets(ProgramClass) {
  const names = new Set(Object.getOwnPropertyNames(ProgramClass.prototype));
  const register = (operations, kind) => {
    for (const operation of operations) if (names.has(operation)) registerActionArgumentReader(operation, reader(kind));
  };
  register(["createXAxisLabels", "createYAxisLabels", "editXAxisLabels", "editYAxisLabels"], "labels");
  register(["createXAxisTicks", "createYAxisTicks", "editXAxisTicks", "editYAxisTicks"], "ticks");
  register(["createXAxis", "createYAxis", "editXAxis", "editYAxis"], "frame");
  register(["createTitle", "editTitle"], "title");
}

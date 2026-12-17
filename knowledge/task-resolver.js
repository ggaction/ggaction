import { plotKindOfAction, resolvePlotKind } from "../src/actions/charts/plotKinds.js";
import { SCALAR_AGGREGATE_OPERATIONS } from "../src/grammar/aggregate.js";
import { IMPUTE_REQUIRED_OPTIONS } from "../src/core/optionRequirements.js";
import { parsePaintColor } from "../src/grammar/color.js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const cardsArtifact = JSON.parse(readFileSync(
  path.join(root, "knowledge/action-cards.json"),
  "utf8"
));
const taxonomy = JSON.parse(readFileSync(
  path.join(root, "knowledge/intent-taxonomy.json"),
  "utf8"
));

const cards = new Map(cardsArtifact.cards.map(card => [card.name, card]));
// The cards are read once; the MCP adapter reads them from here.
export const actionCards = Object.freeze({ schemaVersion: cardsArtifact.schemaVersion,
  packageVersion: cardsArtifact.packageVersion, byName: cards });
const constraints = new Map(taxonomy.constraints.map(constraint => [constraint.id, constraint]));
const mainRuntimeImports = Object.freeze(["hconcat", "vconcat", "render"]);
const rendererImports = Object.freeze({
  renderToSVG: Object.freeze({ entry: "ggaction/svg", output: "svg" }),
  renderToPNG: Object.freeze({ entry: "ggaction/png", output: "png" }),
  renderToPDF: Object.freeze({ entry: "ggaction/pdf", output: "pdf" })
});
const authoringPrerequisiteNames = Object.freeze(["createCanvas", "createData"]);
// Size only: the Canvas makes room for guides, so a plan never carries margins.
const authoringCanvasOptions = Object.freeze({
  width: "800",
  height: "600"
});
const facadeGuideOwners = new Set([
  "createScatterPlot",
  "createLinePlot",
  "createAreaPlot",
  "createBarPlot",
  "createBoxPlot",
  "createGradientPlot",
  "createViolinPlot",
  "createPolarScatterPlot",
  "createPolarLinePlot",
  "createRadarPlot",
  "createRugPlot",
  "createStripPlot"
]);
const standaloneGuideNames = new Set([
  "createAxes",
  "createXAxis",
  "createYAxis",
  "createGrid",
  "createLegend",
  "createGuides"
]);
const docsResourceByDecision = Object.freeze({
  "chart.type": "ggaction://docs/choose-chart-type",
  "renderer.format": "ggaction://docs/choose-renderer",
  "layout.responsive": "ggaction://docs/responsive-layout",
  "output.accessibility": "ggaction://docs/accessibility",
  "renderer.svg.accessibleText": "ggaction://docs/accessibility",
  "renderer.pixelRatio": "ggaction://docs/responsive-layout",
  "query.intent": "ggaction://docs/getting-started",
  "query.language": "ggaction://docs/getting-started"
});

export class TaskPacketBudgetError extends Error {
  constructor(bytes) {
    super(`Compact task packet is ${bytes} bytes; the hard ceiling is 6144 bytes.`);
    this.name = "TaskPacketBudgetError";
    this.bytes = bytes;
  }
}

function unique(values) {
  return [...new Set(values)];
}

// Letters of every script are words: a request in another language is read
// as words, not erased to nothing.
function normalize(value) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const negationPattern = /\b(?:no|not|without|exclude|excluding|omit|omitting|avoid|avoiding|don['’]t|doesn['’]t|isn['’]t|aren['’]t|never|neither|nor)\b/i;

function hasUnresolvedNegation(query) {
  // Quoted field names are data, not clauses. Contractions such as "don't"
  // are not opening quotes because their apostrophe follows a letter.
  let clauses = query.normalize("NFKC").replace(
    /(^|[\s=:(,])("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g,
    (_match, prefix, quoted) => prefix + " ".repeat(quoted.length)
  );
  // Known positive idioms (for example "avoid label overlap") have an
  // explicit taxonomy owner and do not need a general negation inference.
  for (const constraint of taxonomy.constraints) {
    for (const phrase of constraint.phrases.filter(value => negationPattern.test(value))) {
      const words = normalize(phrase).split(" ").join("\\s+");
      clauses = clauses.replace(new RegExp(`\\b${words}\\b`, "gi"), " ");
    }
  }
  return negationPattern.test(clauses);
}

function phraseOccurrences(query, phrase) {
  const normalizedPhrase = normalize(phrase);
  const paddedQuery = ` ${query} `;
  const paddedPhrase = ` ${normalizedPhrase} `;
  const occurrences = [];
  let offset = 0;
  while (offset < paddedQuery.length) {
    const start = paddedQuery.indexOf(paddedPhrase, offset);
    if (start === -1) break;
    occurrences.push({ start: start + 1, end: start + paddedPhrase.length - 1 });
    offset = start + 1;
  }
  return occurrences;
}

// An action name is one identifier word of the request, in any letter case.
function exactActionNames(query) {
  const words = new Set((query.match(/[A-Za-z0-9]+/g) ?? []).map(word => word.toLowerCase()));
  return cardsArtifact.cards.map(card => card.name).filter(name => words.has(name.toLowerCase()));
}

function semanticMatchResult(normalizedQuery) {
  const occurrences = taxonomy.constraints.flatMap(constraint =>
    constraint.phrases.flatMap(phrase =>
      phraseOccurrences(normalizedQuery, phrase).map(span => ({ constraint, ...span }))
    )
  );
  const visible = occurrences.filter(occurrence =>
    !occurrences.some(candidate =>
      candidate.constraint.shadows?.includes(occurrence.constraint.id) &&
      candidate.start <= occurrence.start &&
      candidate.end >= occurrence.end
    )
  );
  const matched = taxonomy.constraints.filter(constraint =>
    visible.some(occurrence => occurrence.constraint.id === constraint.id)
  );
  const positions = new Map(matched.map(constraint => [
    constraint.id,
    Math.min(...visible
      .filter(occurrence => occurrence.constraint.id === constraint.id)
      .map(occurrence => occurrence.start))
  ]));
  return { matched, positions };
}

function orderForCard(card) {
  if (card.name === "createCanvas") return 10;
  if (card.name === "createData") return 20;
  if (card.name.endsWith("Data")) return 30;
  if (card.domain === "charts" || (card.domain === "marks" && card.name.startsWith("create"))) return 40;
  if (card.domain === "encodings") {
    if (/^encode(X|Y|X2|Y2|XRange|YRange|Theta|R|Radius|ParallelCoordinates)/.test(card.name)) return 50;
    if (card.name === "encodeGroup" || card.name === "encodePathOrder") return 52;
    return 55;
  }
  if (card.domain === "statistics") return 60;
  if (["axes", "grid", "legend_and_title"].includes(card.domain)) return 70;
  if (card.domain === "mark-selection") return 75;
  if (card.domain === "composition" || /^(layout|jitter|order|replace)/.test(card.name)) return 80;
  return 65;
}

function exactProvider(name, matchedIds) {
  const card = cards.get(name);
  const related = taxonomy.providers
    .filter(provider => provider.kind === "action" && provider.name === name)
    .map(provider => ({
      provider,
      coverage: provider.covers.filter(constraint => matchedIds.has(constraint)).length
    }))
    .filter(entry => entry.coverage > 0)
    .sort((left, right) =>
      right.coverage - left.coverage ||
      left.provider.order - right.provider.order ||
      left.provider.id.localeCompare(right.provider.id)
    )[0]?.provider;

  if (!related) {
    return {
      id: `exact.${name}`,
      kind: "action",
      name,
      order: orderForCard(card),
      anchors: [`action.${name}`],
      covers: [`action.${name}`],
      exactCall: card.snippet,
      exactOptionNames: card.options
        .filter(option => new RegExp(`\\b${option.name}\\s*:`).test(card.snippet))
        .map(option => option.name)
    };
  }
  return {
    ...related,
    id: `exact.${name}`,
    anchors: [`action.${name}`],
    covers: unique([
      `action.${name}`,
      ...related.covers.filter(constraint => matchedIds.has(constraint))
    ])
  };
}

function conflictResult(matched) {
  const byGroup = new Map();
  for (const constraint of matched) {
    if (!constraint.exclusiveGroup) continue;
    const group = byGroup.get(constraint.exclusiveGroup) ?? [];
    group.push(constraint);
    byGroup.set(constraint.exclusiveGroup, group);
  }
  const blocked = new Set();
  const unresolved = [];
  for (const [group, entries] of byGroup) {
    if (entries.length < 2) continue;
    for (const entry of entries) blocked.add(entry.id);
    for (const entry of entries) {
      unresolved.push({
        constraint: entry.id,
        reason: `This conflicts within ${group}: ${entries.map(candidate => candidate.id).join(", ")}.`,
        resources: [group === "legend.position"
          ? "ggaction://docs/legend-layout"
          : "ggaction://docs/choose-chart-type"]
      });
    }
  }
  return { blocked, unresolved };
}

function candidateProviders(supportedIds, exactNames) {
  const candidates = taxonomy.providers.filter(provider =>
    provider.anchors.some(anchor => supportedIds.has(anchor))
  );
  for (const name of exactNames) candidates.push(exactProvider(name, supportedIds));
  return candidates;
}

function selectProviders(supportedIds, providers) {
  const uncovered = new Set(supportedIds);
  const selected = [];
  while (uncovered.size > 0) {
    const ranked = providers
      .filter(provider => !selected.some(entry => entry.provider.id === provider.id))
      .map(provider => ({
        provider,
        coverage: provider.covers.filter(constraint => uncovered.has(constraint))
      }))
      .filter(entry => entry.coverage.length > 0)
      .sort((left, right) =>
        right.coverage.length - left.coverage.length ||
        left.provider.order - right.provider.order ||
        left.provider.id.localeCompare(right.provider.id)
      );
    if (ranked.length === 0) break;
    const winner = ranked[0];
    selected.push(winner);
    for (const constraint of winner.coverage) uncovered.delete(constraint);
  }
  return { selected, uncovered };
}

function adaptProviderDependencies(selected) {
  let adapted = selected;
  const hasStoredSelection = selected.some(entry => entry.provider.name === "selectMarks");
  if (hasStoredSelection) {
    adapted = adapted.map(entry => {
      if (entry.provider.name !== "highlightMarks") return entry;
      return {
        ...entry,
        provider: {
          ...entry.provider,
          baseOptions: {
            selection: "\"selection-1\"",
            color: "\"#f28e2b\""
          }
        }
      };
    });
  }

  const hasRegression = adapted.some(entry =>
    entry.provider.name === "createRegression" && !entry.provider.id.startsWith("exact.")
  );
  const hasPointSource = adapted.some(entry =>
    ["createPointMark", "createScatterPlot", "createPolarScatterPlot"].includes(
      entry.provider.name
    )
  );
  if (hasRegression && !hasPointSource) {
    adapted = [dependencyEntry("createPointMark", {}), ...adapted];
  }
  const legendLayout = adapted.find(entry =>
    entry.provider.name === "editLegend" &&
    entry.coverage.some(constraint => constraint.startsWith("layout.legend."))
  );
  if (legendLayout) {
    const owner = adapted.find(entry =>
      entry.coverage.includes("guide.legend") &&
      (
        entry.provider.name === "createLegend" ||
        entry.provider.optionsByConstraint?.["guide.legend"]?.guides !== undefined
      )
    );
    if (owner) {
      const position = legendLayout.provider.baseOptions?.position;
      if (position === undefined) {
        throw new Error(`${legendLayout.provider.id} lacks a legend position.`);
      }
      const layoutConstraints = legendLayout.coverage.filter(constraint =>
        constraint.startsWith("layout.legend.")
      );
      adapted = adapted.filter(entry => entry !== legendLayout).map(entry => {
        if (entry !== owner) return entry;
        const provider = entry.provider.name === "createLegend"
          ? {
              ...entry.provider,
              baseOptions: {
                ...(entry.provider.baseOptions ?? {}),
                position
              }
            }
          : {
              ...entry.provider,
              optionsByConstraint: {
                ...(entry.provider.optionsByConstraint ?? {}),
                "guide.legend": {
                  ...(entry.provider.optionsByConstraint?.["guide.legend"] ?? {}),
                  guides: `{ legend: { position: ${position} } }`
                }
              }
            };
        return {
          provider,
          coverage: [...entry.coverage, ...layoutConstraints]
        };
      });
    }
  }
  return adapted;
}

function withBaseOptions(entry, options) {
  return {
    ...entry,
    provider: {
      ...entry.provider,
      baseOptions: { ...(entry.provider.baseOptions ?? {}), ...options }
    }
  };
}

function dependencyEntry(name, baseOptions, coverage = []) {
  const card = cards.get(name);
  if (!card) throw new Error(`Unknown runtime dependency action ${name}.`);
  return {
    provider: {
      id: `action.${name}`,
      kind: "action",
      name,
      order: orderForCard(card),
      anchors: [],
      covers: [],
      baseOptions
    },
    coverage
  };
}

function absorbFacadeGuides(entries) {
  const owner = entries.find(entry =>
    !entry.provider.id.startsWith("exact.") &&
    facadeGuideOwners.has(entry.provider.name)
  );
  if (!owner) return entries;
  const guides = entries.filter(entry =>
    !entry.provider.id.startsWith("exact.") &&
    standaloneGuideNames.has(entry.provider.name)
  );
  if (guides.length === 0) return entries;
  const guideCoverage = guides.flatMap(entry => entry.coverage);
  return entries
    .filter(entry => !guides.includes(entry))
    .map(entry => entry === owner
      ? {
          ...entry,
          coverage: unique([...entry.coverage, ...guideCoverage])
        }
      : entry);
}

function replaceEntry(entries, target, replacements) {
  const index = entries.indexOf(target);
  if (index === -1) return entries;
  return [
    ...entries.slice(0, index),
    ...replacements,
    ...entries.slice(index + 1)
  ];
}

function orderInheritedTextOverlay(entries) {
  const semantic = name => entries.find(entry =>
    entry.provider.name === name && !entry.provider.id.startsWith("exact.")
  );
  const point = semantic("createPointMark");
  const text = semantic("createTextMark");
  const textEncoding = semantic("encodeText");
  const pointEncodingNames = new Set([
    "encodeX",
    "encodeY",
    "encodeColor",
    "encodeSize",
    "encodeShape",
    "encodeAngle",
    "encodeOpacity"
  ]);
  const pointEncodings = entries.filter(entry =>
    !entry.provider.id.startsWith("exact.") &&
    pointEncodingNames.has(entry.provider.name)
  );
  if (
    !point ||
    !text ||
    !textEncoding ||
    !pointEncodings.some(entry => entry.provider.name === "encodeX") ||
    !pointEncodings.some(entry => entry.provider.name === "encodeY")
  ) return entries;

  const ordered = [point, ...pointEncodings, text, textEncoding];
  const controlled = new Set(ordered);
  const first = Math.min(...ordered.map(entry => entries.indexOf(entry)));
  const insertion = entries
    .slice(0, first)
    .filter(entry => !controlled.has(entry)).length;
  const remaining = entries.filter(entry => !controlled.has(entry));
  return [
    ...remaining.slice(0, insertion),
    ...ordered,
    ...remaining.slice(insertion)
  ];
}

function orderBarCategoryBeforeMeasure(entries) {
  const bar = entries.find(entry =>
    entry.provider.name === "createBarMark" &&
    !entry.provider.id.startsWith("exact.")
  );
  if (!bar) return entries;
  const barIndex = entries.indexOf(bar);
  const nextMarkIndex = entries.findIndex((entry, index) =>
    index > barIndex &&
    !entry.provider.id.startsWith("exact.") &&
    entry.provider.name.startsWith("create") &&
    (entry.provider.name.endsWith("Mark") || entry.provider.name.endsWith("Plot"))
  );
  const limit = nextMarkIndex === -1 ? entries.length : nextMarkIndex;
  const positions = entries.slice(barIndex + 1, limit).filter(entry =>
    ["encodeX", "encodeY"].includes(entry.provider.name) &&
    !entry.provider.id.startsWith("exact.")
  );
  const categorical = positions.find(entry =>
    ['"nominal"', '"ordinal"', '"temporal"'].includes(
      entry.provider.baseOptions?.fieldType
    )
  );
  const quantitative = positions.find(entry =>
    entry.provider.baseOptions?.fieldType === '"quantitative"'
  );
  if (
    !categorical ||
    !quantitative ||
    entries.indexOf(categorical) < entries.indexOf(quantitative)
  ) return entries;
  const reordered = [...entries];
  const categoricalIndex = reordered.indexOf(categorical);
  const quantitativeIndex = reordered.indexOf(quantitative);
  reordered[quantitativeIndex] = categorical;
  reordered[categoricalIndex] = quantitative;
  return reordered;
}

function closeRuntimeDependencies(entries) {
  let closed = absorbFacadeGuides(entries);
  const semantic = name => closed.find(entry =>
    entry.provider.name === name && !entry.provider.id.startsWith("exact.")
  );
  const chartOwner = constraint => closed.find(entry =>
    entry.coverage.includes(constraint)
  );
  const expandChartOwner = (owner, { before = [], after = [] }) => {
    if (!owner) return;
    const index = closed.indexOf(owner);
    closed = [
      ...closed.slice(0, index),
      ...before,
      owner,
      ...after,
      ...closed.slice(index + 1)
    ];
  };
  const chartDependency = (name, options) => {
    const existing = closed.find(entry =>
      entry.provider.name === name && !entry.provider.id.startsWith("exact.")
    );
    if (!existing) return dependencyEntry(name, options);
    closed = closed.filter(entry => entry !== existing);
    return withBaseOptions(existing, options);
  };
  const expandChartConstraint = (constraint, dependencies) => {
    const owner = chartOwner(constraint);
    if (owner) expandChartOwner(owner, dependencies());
  };

  expandChartConstraint("chart.bar.horizontal", () => ({
    after: [
      chartDependency("encodeY", {
        field: `"category"`,
        fieldType: `"nominal"`
      }),
      chartDependency("encodeX", {
        field: `"value"`,
        fieldType: `"quantitative"`
      })
    ]
  }));
  expandChartConstraint("chart.radar", () => ({}));

  const explicitData = semantic("createData");
  if (explicitData) {
    closed = closed.map(entry => entry === explicitData
      ? withBaseOptions(entry, { values: "values" })
      : entry);
  }
  const explicitCanvas = semantic("createCanvas");
  if (explicitCanvas) {
    closed = closed.map(entry => entry === explicitCanvas
      ? withBaseOptions(entry, authoringCanvasOptions)
      : entry);
  }

  const scatter = semantic("createScatterPlot");
  if (scatter) {
    closed = closed.map(entry => entry === scatter
      ? withBaseOptions(entry, {
          x: `{ field: "x", fieldType: "quantitative" }`,
          y: `{ field: "y", fieldType: "quantitative" }`
        })
      : entry);
  }

  const line = semantic("createLinePlot");
  const lineOpacity = semantic("encodeOpacity");
  if (line && lineOpacity) {
    closed = closed
      .filter(entry => entry !== lineOpacity)
      .map(entry => entry === line
        ? {
            ...withBaseOptions(entry, { line: "{ opacity: 0.8 }" }),
            coverage: unique([...entry.coverage, ...lineOpacity.coverage])
          }
        : entry);
  }

  const barPlot = semantic("createBarPlot");
  if (barPlot) {
    const hasColorScale = semantic("createScale")?.provider.id === "action.createColorScale";
    const color = `{ field: "category", scale: { id: "color-scale" } }`;
    closed = closed.map(entry => {
      if (entry !== barPlot) return entry;
      const configured = withBaseOptions(entry, {
        x: `{ field: "category", fieldType: "nominal" }`,
        y: `{ field: "value", fieldType: "quantitative" }`,
        ...(hasColorScale ? { color } : {})
      });
      return hasColorScale
        ? {
            ...configured,
            provider: {
              ...configured.provider,
              optionsByConstraint: {
                ...(configured.provider.optionsByConstraint ?? {}),
                "encoding.color": { color }
              }
            }
          }
        : configured;
    });
  }

  const timeUnitData = semantic("createTimeUnitData");
  const timeUnitBar = semantic("createBarPlot");
  if (timeUnitData && timeUnitBar) {
    closed = closed.map(entry => entry === timeUnitBar
      ? withBaseOptions(entry, {
          data: `"monthly"`,
          x: `{ field: "month", fieldType: "ordinal" }`,
          y: `{ field: "value", fieldType: "quantitative" }`
        })
      : entry);
  }

  const boxOwner = semantic("createBoxPlot");
  if (boxOwner) {
    closed = closed.map(entry => entry === boxOwner
      ? withBaseOptions(entry, {
          x: `{ field: "category", fieldType: "nominal" }`,
          y: `{ field: "value", fieldType: "quantitative" }`
        })
      : entry);
  }

  const windowData = semantic("createWindowData");
  const windowLine = semantic("createLinePlot");
  if (windowData && windowLine) {
    const timeScale = semantic("createScale")?.provider.id === "action.createTimeScale";
    closed = closed.map(entry => entry === windowLine
      ? withBaseOptions(entry, {
          data: `"windowed"`,
          x: timeScale
            ? `{ field: "date", fieldType: "temporal", scale: { id: "scale-1" } }`
            : `{ field: "x", fieldType: "quantitative" }`,
          y: `{ field: "movingMean", fieldType: "quantitative" }`
        })
      : entry);
  }

  const intervalData = semantic("createIntervalData");
  const boxPlot = semantic("createBoxPlot");
  const errorBar = semantic("createErrorBar");
  if (intervalData && boxPlot && errorBar) {
    closed = closed.map(entry => {
      if (entry === intervalData) {
        return withBaseOptions(entry, {
          source: `"data"`,
          groupBy: `"category"`
        });
      }
      if (entry === boxPlot) {
        return withBaseOptions(entry, {
          data: `"data"`,
          x: `{ field: "category", fieldType: "nominal" }`,
          y: `{ field: "value", fieldType: "quantitative" }`
        });
      }
      if (entry === errorBar) {
        return withBaseOptions(entry, {
          data: `"interval"`,
          x: `{ field: "category", fieldType: "nominal", scale: { id: "errorBarX" } }`,
          y: `{ center: "__interval_center", lower: "__interval_lower", upper: "__interval_upper", scale: { id: "errorBarY" } }`
        });
      }
      return entry;
    });
  }

  const densityData = semantic("createDensityData");
  const violinPlot = semantic("createViolinPlot");
  if (densityData && violinPlot) {
    closed = closed
      .filter(entry => entry !== densityData)
      .map(entry => entry === violinPlot
        ? {
            ...withBaseOptions(entry, {
              data: `"data"`,
              ...(entry.coverage.includes("guide.legend")
                ? { color: `"category"` }
                : {})
            }),
            coverage: unique([...entry.coverage, ...densityData.coverage])
          }
        : entry);
  }

  const gradientPlot = semantic("createGradientPlot");
  const logarithmicScale = semantic("createScale")?.provider.id === "action.createLogScale"
    ? semantic("createScale")
    : undefined;
  if (gradientPlot) {
    closed = closed.map(entry => entry === gradientPlot
      ? withBaseOptions(entry, {
          data: `"data"`,
          x: `{ field: "value", fieldType: "quantitative"${logarithmicScale ? `, scale: { id: "scale-1" }` : ""} }`,
          y: `{ field: "category", fieldType: "nominal" }`
        })
      : entry);
  }

  const density = semantic("encodeDensity");
  const hasArea = semantic("createAreaMark");
  if (density && !hasArea) {
    const area = dependencyEntry("createAreaMark", { id: `"densityArea"` });
    const densityIndex = closed.indexOf(density);
    closed = [
      ...closed.slice(0, densityIndex),
      area,
      ...closed.slice(densityIndex)
    ].map(entry => entry === density
      ? withBaseOptions(entry, { target: `"densityArea"` })
      : entry);
  }

  const bin2d = semantic("createBin2DData");
  const rect = semantic("createRectMark");
  if (bin2d && rect) {
    closed = closed.map(entry => {
      if (entry === bin2d) return withBaseOptions(entry, { source: `"data"` });
      if (entry === rect) {
        return withBaseOptions(entry, { id: `"rect"`, data: `"bins"` });
      }
      if (entry.provider.id === "action.createColorScale") {
        return withBaseOptions(entry, {
          type: `"sequential"`,
          range: `{ palette: "viridis" }`
        });
      }
      return entry;
    });
    const x = semantic("encodeX");
    const y = semantic("encodeY");
    if (x) {
      closed = replaceEntry(closed, x, [
        withBaseOptions(x, {
          field: `"__bins_x0"`,
          fieldType: `"quantitative"`,
          target: `"rect"`
        }),
        dependencyEntry("encodeX2", {
          field: `"__bins_x1"`,
          fieldType: `"quantitative"`,
          target: `"rect"`
        })
      ]);
    }
    if (y) {
      closed = replaceEntry(closed, y, [
        withBaseOptions(y, {
          field: `"__bins_y0"`,
          fieldType: `"quantitative"`,
          target: `"rect"`
        }),
        dependencyEntry("encodeY2", {
          field: `"__bins_y1"`,
          fieldType: `"quantitative"`,
          target: `"rect"`
        })
      ]);
    }
    const color = semantic("encodeColor");
    if (color) {
      closed = closed.map(entry => entry === color
        ? withBaseOptions(entry, {
            field: `"__bins_count"`,
            fieldType: `"quantitative"`,
            target: `"rect"`,
            scale: `{ id: "color-scale" }`
          })
        : entry);
    }
    const legend = semantic("createLegend");
    if (legend) {
      closed = closed.map(entry => entry === legend
        ? withBaseOptions(entry, { target: `"rect"`, channels: `["color"]` })
        : entry);
    }
  }

  let currentMark;
  let currentMarkKind;
  let pendingScale;
  const defaultMarkIds = Object.freeze({
    createPointMark: "point",
    createLineMark: "line",
    createAreaMark: "area",
    createBarMark: "bar",
    createRuleMark: "rule",
    createArcMark: "arc",
    createRectMark: "rect",
    createTextMark: "text",
    createScatterPlot: "scatterPlot",
    createLinePlot: "linePlot",
    createPolarScatterPlot: "polarScatterPlot",
    createPolarLinePlot: "polarLinePlot",
    createRadarPlot: "radarPlot",
    createRugPlot: "rugPlot",
    createStripPlot: "stripPlot",
    createAreaPlot: "areaPlot",
    createBarPlot: "barPlot",
    createBoxPlot: "boxPlot",
    createGradientPlot: "gradientPlot",
    createViolinPlot: "violinPlot",
    createPiePlot: "piePlot",
    createRosePlot: "rosePlot",
    createRadialBarPlot: "radialBarPlot",
    createDensityPlot: "densityPlot",
    createHorizonPlot: "horizonPlot"
  });
  const markKinds = Object.freeze({
    createPointMark: "point",
    createLineMark: "line",
    createAreaMark: "area",
    createBarMark: "bar",
    createRuleMark: "rule",
    createArcMark: "arc",
    createRectMark: "rect",
    createTextMark: "text",
    createScatterPlot: "point",
    createLinePlot: "line",
    createPolarScatterPlot: "point",
    createPolarLinePlot: "line",
    createRadarPlot: "line",
    createRugPlot: "tick",
    createStripPlot: "point",
    createAreaPlot: "area",
    createBarPlot: "bar",
    createBoxPlot: "bar",
    createGradientPlot: "rect",
    createViolinPlot: "area",
    createPiePlot: "arc",
    createRosePlot: "arc",
    createRadialBarPlot: "arc",
    createDensityPlot: "area",
    createHorizonPlot: "area"
  });
  closed = closed.map(entry => {
    if (entry.provider.id.startsWith("exact.")) return entry;
    if (entry.provider.name === "createScale") {
      pendingScale = entry.provider.id === "action.createColorScale"
        ? undefined
        : entry.provider.baseOptions?.id;
      return entry;
    }
    const created = defaultMarkIds[entry.provider.name];
    if (created !== undefined) {
      currentMark = entry.provider.baseOptions?.id?.replaceAll('"', "") ?? created;
      currentMarkKind = entry.coverage.includes("chart.bar.horizontal")
        ? "bar-horizontal"
        : markKinds[entry.provider.name];
      return entry;
    }
    if (!currentMark || entry.provider.name === "createErrorBar") return entry;
    const options = {};
    if (
      ["area", "rule", "arc"].includes(currentMarkKind) &&
      ["encodeX", "encodeY", "encodeR"].includes(entry.provider.name)
    ) {
      options.fieldType = `"quantitative"`;
    }
    if (
      entry.provider.name === "encodeTheta" &&
      currentMarkKind === "arc" &&
      entry.provider.baseOptions?.fieldType === undefined
    ) {
      options.fieldType = `"ordinal"`;
    }
    if (currentMarkKind === "bar" && entry.provider.name === "encodeX") {
      options.field = `"category"`;
      options.fieldType = `"nominal"`;
    }
    if (currentMarkKind === "bar" && entry.provider.name === "encodeY") {
      options.field = `"value"`;
      options.fieldType = `"quantitative"`;
    }
    if (currentMarkKind === "bar-horizontal" && entry.provider.name === "encodeX") {
      options.field = `"value"`;
      options.fieldType = `"quantitative"`;
    }
    if (currentMarkKind === "bar-horizontal" && entry.provider.name === "encodeY") {
      options.field = `"category"`;
      options.fieldType = `"nominal"`;
    }
    if (pendingScale && ["encodeX", "encodeY"].includes(entry.provider.name)) {
      options.scale = `{ id: ${pendingScale} }`;
      pendingScale = undefined;
    }
    return Object.keys(options).length === 0 ? entry : withBaseOptions(entry, options);
  });
  return orderInheritedTextOverlay(orderBarCategoryBeforeMeasure(closed));
}

function providerRequestPosition(entry, positions) {
  const matchedPositions = entry.coverage
    .map(constraint => positions.get(constraint))
    .filter(position => position !== undefined);
  return matchedPositions.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...matchedPositions);
}

function mergeOptionValues(provider, covered) {
  const options = new Map(Object.entries(provider.baseOptions ?? {}));
  for (const constraint of covered) {
    for (const [name, value] of Object.entries(
      provider.optionsByConstraint?.[constraint] ?? {}
    )) {
      const previous = options.get(name);
      if (previous !== undefined && previous !== value) {
        if (name === "guides" && (previous === "{}" || value === "{}")) {
          options.set(name, previous === "{}" ? value : previous);
          continue;
        }
        throw new Error(
          `${provider.id} assigns conflicting values to option ${name}.`
        );
      }
      options.set(name, value);
    }
  }
  return options;
}

function actionCall(provider, options) {
  if (provider.exactCall) return provider.exactCall;
  const card = cards.get(provider.name);
  if (card.options.length === 0) return `program.${provider.name}()`;
  const body = [...options]
    .map(([name, value]) => `${name}: ${value}`)
    .join(", ");
  return `program.${provider.name}(${body.length === 0 ? "{}" : `{ ${body} }`})`;
}

function linkCreatedDataEditors(entries) {
  const created = new Map();
  return entries.map(entry => {
    if (entry.provider.kind !== "action") return entry;
    const name = entry.provider.name;
    const call = actionCall(entry.provider, mergeOptionValues(entry.provider, entry.coverage));
    if (/^create.+Data$/.test(name)) {
      const id = call.match(/\bid\s*:\s*"([A-Za-z0-9_-]+)"/)?.[1];
      if (id) created.set(name, id);
    }
    if (/^edit.+Data$/.test(name)) {
      const id = created.get(name.replace(/^edit/, "create"));
      if (id) return entryWithRequestedOptions(entry, new Map([["target", codeString(id)]]));
    }
    return entry;
  });
}

function requiredOptionNames(card, call) {
  const required = card.options.filter(option => option.required).map(option => option.name);
  if (["selectMarks", "editMarkSelection", "filterMarks"].includes(card.name) && !/\brows\s*:/.test(call)) required.push("op");
  if (card.name === "createImputedData") {
    const method = call.match(/\bmethod\s*:\s*["'](constant|forward|backward|linear|mean)["']/)?.[1];
    if (method && method !== "mean") required.push("method");
    required.push(...(IMPUTE_REQUIRED_OPTIONS[method] ?? []));
  }
  return unique(required);
}

function planEntry(entry, step) {
  const { provider, coverage } = entry;
  const mergedOptions = mergeOptionValues(provider, coverage);
  if (provider.kind === "runtime") {
    return {
      plan: {
        step,
        id: provider.id,
        kind: provider.kind,
        name: provider.name,
        constraints: coverage,
        requiredOptions: [],
        signature: provider.signature,
        route: provider.route
      },
      call: provider.call
    };
  }
  const card = cards.get(provider.name);
  const options = new Map(card.options
    .filter(option => mergedOptions.has(option.name))
    .map(option => [option.name, mergedOptions.get(option.name)]));
  return {
    plan: {
      step,
      id: provider.id,
      kind: provider.kind,
      name: provider.name,
      constraints: coverage,
      requiredOptions: requiredOptionNames(card, actionCall(provider, options)),
      signature: card.signature,
      route: card.route
    },
    call: actionCall(provider, options)
  };
}

function authoringImports(entries) {
  const runtimeNames = new Set(entries
    .filter(entry => entry.plan.kind === "runtime")
    .map(entry => entry.plan.name));
  const mainNames = [
    "chart",
    ...mainRuntimeImports.filter(name => runtimeNames.has(name))
  ];
  return [
    `import { ${mainNames.join(", ")} } from "ggaction";`,
    ...Object.entries(rendererImports)
      .filter(([name]) => runtimeNames.has(name))
      .map(([name, renderer]) => `import { ${name} } from "${renderer.entry}";`)
  ];
}

function authoringSteps(entries) {
  const outputRenderers = entries.filter(entry => rendererImports[entry.plan.name]);
  return entries.map(entry => {
    if (entry.plan.kind === "action" || ["hconcat", "vconcat"].includes(entry.plan.name)) {
      return `program = ${entry.call}`;
    }
    if (entry.plan.name === "render") return entry.call;
    const renderer = rendererImports[entry.plan.name];
    if (!renderer) throw new Error(`Unknown authoring runtime ${entry.plan.name}.`);
    const outputName = outputRenderers.length === 1
      ? "output"
      : `${renderer.output}Output`;
    return `const ${outputName} = ${entry.call}`;
  });
}

// A revision appends its steps to the caller's program, so it has nothing to prepare.
function authoringBlock(entries, revising = false) {
  const plannedPrerequisites = new Set(entries
    .map(entry => entry.plan.name)
    .filter(name => authoringPrerequisiteNames.includes(name)));
  return {
    imports: authoringImports(entries),
    initialize: "let program = chart()",
    prerequisites: authoringPrerequisiteNames
      .filter(name => !revising && !plannedPrerequisites.has(name))
      .map(name => {
      const card = cards.get(name);
      return {
        id: `action.${name}`,
        signature: card.signature,
        call: name === "createCanvas"
          ? `program = program.createCanvas({ width: ${authoringCanvasOptions.width}, height: ${authoringCanvasOptions.height} })`
          : "program = program.createData({ values })",
        bindings: name === "createData" ? ["values"] : []
      };
      }),
    steps: authoringSteps(entries)
  };
}

function codeString(value) {
  return JSON.stringify(value);
}

function mergeExactCallOptions(call, options) {
  if (!call || options.size === 0) return call;
  const objectEnd = call.lastIndexOf("})");
  const objectStart = call.indexOf("({");
  if (objectStart === -1 || objectEnd === -1 || objectEnd < objectStart) {
    throw new Error(`Cannot apply requested options to exact call: ${call}`);
  }
  let body = call.slice(objectStart + 2, objectEnd).trim();
  for (const [name, value] of options) {
    const simple = new RegExp(
      `(^|,\\s*)${name}\\s*:\\s*(?:"[^"]*"|'[^']*'|-?[0-9]+(?:\\.[0-9]+)?|true|false)(?=\\s*,|$)`
    );
    if (simple.test(body)) {
      body = body.replace(simple, (_match, prefix) => `${prefix}${name}: ${value}`);
    } else {
      body = `${body}${body.length === 0 ? "" : ", "}${name}: ${value}`;
    }
  }
  return `${call.slice(0, objectStart + 2)}${body}${call.slice(objectEnd)}`;
}

function entryWithRequestedOptions(entry, options) {
  if (entry.provider.exactCall) {
    return {
      ...entry,
      provider: {
        ...entry.provider,
        exactCall: mergeExactCallOptions(entry.provider.exactCall, options),
        exactOptionNames: unique([
          ...(entry.provider.exactOptionNames ?? []),
          ...options.keys()
        ])
      }
    };
  }
  const optionsByConstraint = Object.fromEntries(Object.entries(
    entry.provider.optionsByConstraint ?? {}
  ).map(([constraint, configured]) => [
    constraint,
    Object.fromEntries(Object.entries(configured).filter(([name]) => !options.has(name)))
  ]));
  const configured = withBaseOptions(entry, Object.fromEntries(options));
  return {
    ...configured,
    provider: {
      ...configured.provider,
      optionsByConstraint
    }
  };
}

function requestedText(match, ...indexes) {
  return indexes.map(index => match?.[index]).find(value => value !== undefined)?.trim();
}

const requestStopWords = new Set([
  "and", "as", "at", "axes", "axis", "coordinate", "coordinates",
  "encoding", "field", "for", "is", "legend", "on", "option", "options",
  "palette", "scale", "then", "to", "using", "with", "without", "no", "not"
]);

function fieldRequest(query, channel) {
  const match = query.match(new RegExp(
    `\\b${channel}(?:(?:\\s+(?:field|encoding|by|is))|\\s*[:=]|\\s+)\\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][A-Za-z0-9_$.-]*))`,
    "i"
  ));
  if (!match) return undefined;
  const value = requestedText(match, 1, 2, 3);
  return match[3] !== undefined && requestStopWords.has(value.toLowerCase())
    ? undefined
    : { value, source: match[0] };
}

function appearanceFieldRequest(query, channel) {
  // The channel word in any of its forms: "color", "colour", "colored".
  const word = channel === "color" ? "colou?r" : channel;
  const match = query.match(new RegExp(
    `\\b${word}(?:e?d)?\\b(?:\\s+(?:by|field|encoding))?\\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][A-Za-z0-9_$.-]*))`,
    "i"
  ));
  if (!match) return undefined;
  const value = requestedText(match, 1, 2, 3);
  if (match[3] !== undefined && requestStopWords.has(value.toLowerCase())) return undefined;
  return { value, source: match[0] };
}

function explicitOptionMention(query, optionName) {
  const escaped = optionName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const spaced = optionName.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  const escapedSpaced = spaced.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const assignment = query.match(new RegExp(
    `\\b(?:${escaped}|${escapedSpaced})\\b\\s*(?:=|:|\\bis\\b|\\bto\\b)\\s*[^,;]+`,
    "i"
  ));
  if (assignment) return assignment[0].trim();
  if (optionName !== spaced) {
    return query.match(new RegExp(`\\b${escaped}\\b`, "i"))?.[0];
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Revision requests
//
// A request to change the chart the caller already holds is answered with the
// calls to append to that program. Each frame below reads one such change and
// answers with one call. The words a frame reads are consumed, so they never
// also plan the creation of a chart. A frame states only what the request
// states: whether the chart can take the call is decided by the library, which
// refuses with the action to use instead.

const axisLabelRotationPattern = /\b(?:rotate|tilt)\s+(?:the\s+)?([xy])[ -]+axis\s+labels?(?:\s+(?:by|to))?\s+(-?\d+(?:\.\d+)?)\s*(degrees?|radians?)\b/gi;
const logScalePattern = /\b(?:logarithmic|log)\s+([xy])\s+(?:axis|scale)\b/gi;

const revisedSubject = String.raw`(?:it|this|that|these|those|them|(?:the|this|that|my|our)\s+(?:chart|plot|graph|figure|view|bars?|columns?|lines?|points?|dots?|marks?|slices?|series))`;
const revisionStopWords = new Set([
  ...requestStopWords, "a", "an", "the", "it", "its", "them", "their", "this", "that",
  "by", "in", "of", "per", "instead", "first", "last", "order", "each", "every", "all",
  "value", "values", "ascending", "descending"
]);
const statisticWords = Object.freeze({
  mean: "mean", average: "mean", averages: "mean", avg: "mean",
  median: "median", medians: "median",
  sum: "sum", sums: "sum", total: "sum", totals: "sum",
  count: "count", counts: "count",
  min: "min", minimum: "min", max: "max", maximum: "max"
});
const aggregateDestinations = new Map([
  ...Object.entries(statisticWords),
  ...SCALAR_AGGREGATE_OPERATIONS.map(name => [name.toLowerCase(), name]),
  ["false", false]
]);
const comparisonWords = Object.freeze({
  "=": "eq", "==": "eq", is: "eq", are: "eq", equals: "eq", equal: "eq", "equal to": "eq", "!=": "neq",
  ">": "gt", above: "gt", over: "gt", "greater than": "gt", "more than": "gt",
  ">=": "gte", "at least": "gte",
  "<": "lt", below: "lt", under: "lt", "less than": "lt", "fewer than": "lt",
  "<=": "lte", "at most": "lte"
});
const orientationWords = Object.freeze({
  horizontal: "horizontal", sideways: "horizontal", vertical: "vertical", upright: "vertical"
});
const plottedValueWords = new Set([
  "value", "values", "height", "heights", "length", "lengths", "size", "amount", "measure", "magnitude"
]);
const categoryNameWords = new Set([
  "name", "names", "label", "labels", "category", "categories", "alphabet"
]);
const plotKindNouns = new Set(["chart", "charts", "plot", "plots", "graph", "graphs", "mark", "marks"]);

function fieldToken(name) {
  return String.raw`(?:"(?<${name}Q>[^"]+)"|'(?<${name}S>[^']+)'|(?<${name}>[A-Za-z_$][A-Za-z0-9_$.-]*))`;
}

function textToken(name) {
  return String.raw`(?:"(?<${name}Q>[^"]+)"|'(?<${name}S>[^']+)'|(?<${name}>(?!(?:and|then|to|with|that|which|for|on|in|at)\b)[A-Za-z0-9][^,;]*?)(?=\s*(?:[,;]|$)|\s+(?:and|then)\s))`;
}

function statisticToken(name) {
  return `(?<${name}>${Object.keys(statisticWords).join("|")})`;
}

const predicateToken = String.raw`${fieldToken("field")}\s*(?<op>==?|!=|>=|<=|>|<|\b(?:(?:is|are)\s+)?(?:equals?|equal\s+to|above|over|greater\s+than|more\s+than|at\s+least|below|under|less\s+than|fewer\s+than|at\s+most)\b|\b(?:is|are)\b)\s*(?:"(?<valueQ>[^"]+)"|'(?<valueS>[^']+)'|(?<number>-?\d+(?:\.\d+)?)(?![\w.]*\w)|(?<value>[A-Za-z_][A-Za-z0-9_.-]*))`;

function readToken(groups, name) {
  const quoted = groups[`${name}Q`] ?? groups[`${name}S`];
  if (quoted !== undefined) return quoted.trim() || undefined;
  const bare = groups[name]?.trim().replace(/[.!?-]+$/, "");
  return bare === undefined || bare.length === 0 || revisionStopWords.has(bare.toLowerCase())
    ? undefined
    : bare;
}

function readPredicate(groups) {
  const field = readToken(groups, "field");
  // A copula before a comparison word ("is above") adds nothing; alone it means equality.
  const op = comparisonWords[groups.op.toLowerCase().replace(/\s+/g, " ").replace(/^(?:is|are) (?=\S)/, "")];
  const text = groups.valueQ ?? groups.valueS ?? groups.value?.replace(/[.!?-]+$/, "");
  if (field === undefined || op === undefined || (groups.number === undefined && !text)) return undefined;
  return { field: codeString(field), op: codeString(op), value: groups.number ?? codeString(text) };
}

function revisionCall(name, options = []) {
  return { name, options: new Map(options) };
}

// A plot kind is named by a chart phrase of the taxonomy whose provider is the
// kind's plain create action, or by a kind name of the library's own registry.
const plotKindPhrases = new Map(taxonomy.constraints
  .filter(constraint => constraint.id.startsWith("chart."))
  .flatMap(constraint => {
    const [provider, ...others] = taxonomy.providers.filter(candidate =>
      candidate.kind === "action" && candidate.anchors.includes(constraint.id)
    );
    const kind = others.length === 0 && provider !== undefined &&
      Object.values(provider.baseOptions ?? {}).every(value =>
        /^"[^"]*"$/.test(value) || /\bfield\s*:/.test(value) || value === "{}"
      )
      ? plotKindOfAction(provider.name)
      : undefined;
    return kind === undefined ? [] : constraint.phrases.map(phrase => [normalize(phrase), kind]);
  }));

function readPlotKind(words) {
  let offset = ["a", "an", "the"].includes(words[0]) ? 1 : 0;
  let orientation = orientationWords[words[offset]];
  if (orientation !== undefined) offset += 1;
  const rest = words.slice(offset);
  for (let length = Math.min(4, rest.length); length > 0; length -= 1) {
    const named = rest.slice(0, length);
    const bare = length > 1 && plotKindNouns.has(named.at(-1)) ? named.slice(0, -1) : named;
    const kind = plotKindPhrases.get(named.join(" ")) ?? resolvePlotKind(
      bare.map((word, index) => index === 0 ? word : word[0].toUpperCase() + word.slice(1)).join("")
    );
    if (kind !== undefined) return { kind, orientation, used: offset + length };
  }
  return undefined;
}

function plotKindCall({ kind, orientation }) {
  return revisionCall("switchMark", [
    ["to", codeString(kind)],
    ...(orientation === undefined ? [] : [["orientation", codeString(orientation)]])
  ]);
}

function readKindChange(match) {
  const operand = match.groups.operand;
  const tokens = [...operand.matchAll(/[A-Za-z]+/g)];
  const named = readPlotKind(tokens.map(token => token[0].toLowerCase()));
  if (named === undefined) return undefined;
  const last = tokens[named.used - 1];
  const length = match[0].length - operand.length + last.index + last[0].length;
  const trailing = match.input.slice(match.index + length).match(/^\s+instead\b/i)?.[0].length ?? 0;
  return { ...plotKindCall(named), length: length + trailing };
}

function readKindInstead(match) {
  const tokens = [...match.groups.before.matchAll(/[A-Za-z]+/g)];
  for (const [index, token] of tokens.entries()) {
    const words = tokens.slice(index).map(entry => entry[0].toLowerCase());
    const named = readPlotKind(words);
    if (named?.used === words.length) return { ...plotKindCall(named), start: token.index };
  }
  return undefined;
}

// An explicitly named editPlot keeps its original option vocabulary.
function readPlotChange(match, role, action, value) {
  return match.groups.edit
    ? revisionCall("editPlot", [[role, codeString(value)]])
    : revisionCall(action, [["to", codeString(value)]]);
}

function readOrientation(match) {
  return readPlotChange(match, "orientation", "changeOrientation", orientationWords[match.groups.orientation.toLowerCase()]);
}

function readStatistic(match) {
  const aggregate = statisticWords[match.groups.statistic.toLowerCase()];
  const field = readToken(match.groups, "field");
  if (field === undefined) return readPlotChange(match, "aggregate", "changeAggregate", aggregate);
  return revisionCall("editPlot", [["value", `{ field: ${codeString(field)}, aggregate: ${codeString(aggregate)} }`]]);
}

function readRole(match) {
  const field = readToken(match.groups, "field");
  if (field === undefined) return undefined;
  const role = /^categor/i.test(match.groups.role) ? "category" : "value";
  return revisionCall("editPlot", [[role, codeString(field)]]);
}

const orderKeyPattern = new RegExp(
  String.raw`^\s+(?:by|on|according\s+to)\s+(?:the\s+|their\s+|its\s+)?(?:${statisticToken("statistic")}\s+(?:of\s+(?:the\s+)?)?)?${fieldToken("key")}`,
  "i"
);
const orderDirectionPattern = /^\s+(?:in\s+)?(?:(?<direction>ascending|descending|increasing|decreasing)(?:\s+order)?|(?:from\s+)?(?:the\s+)?(?<extreme>largest|biggest|highest|greatest|smallest|lowest|least)(?:\s+first|\s+to\s+(?:the\s+)?(?:smallest|lowest|least|largest|biggest|highest|greatest))?|(?:from\s+)?(?<span>high|low)\s+to\s+(?:low|high)|(?<alphabetical>alphabetically|alphabetical(?:\s+order)?))(?![A-Za-z0-9])/i;

// The plotted value is not known here: a sort "by value" names the template
// field `value`, which the caller replaces with the chart's own field.
function readCategoryOrder(match) {
  const tail = match.groups.tail;
  let consumed = 0;
  let by;
  let direction;
  for (let part = 0; part < 3; part += 1) {
    const rest = tail.slice(consumed);
    const key = by === undefined ? rest.match(orderKeyPattern) : null;
    if (key) {
      const word = (key.groups.key ?? "").toLowerCase().replace(/[.!?-]+$/, "");
      const quoted = key.groups.keyQ ?? key.groups.keyS;
      const statistic = statisticWords[key.groups.statistic?.toLowerCase()] ?? statisticWords[word];
      if (quoted === undefined && (statistic === "count" || word === "frequency")) by = `"count"`;
      else if (quoted === undefined && categoryNameWords.has(word)) by = `"category"`;
      else {
        const field = quoted ?? (plottedValueWords.has(word) || statisticWords[word] !== undefined
          ? "value"
          : readToken(key.groups, "key"));
        if (field === undefined || statistic === "count") return undefined;
        by = `{ field: ${codeString(field)}, aggregate: ${codeString(statistic ?? "sum")} }`;
      }
      consumed += key[0].length;
      continue;
    }
    const ordered = direction === undefined ? rest.match(orderDirectionPattern) : null;
    if (!ordered) break;
    if (ordered.groups.alphabetical !== undefined) by ??= `"category"`;
    else {
      const word = (ordered.groups.direction ?? ordered.groups.extreme ?? ordered.groups.span).toLowerCase();
      direction = /^(?:descending|decreasing|largest|biggest|highest|greatest|high)$/.test(word)
        ? "descending"
        : "ascending";
    }
    consumed += ordered[0].length;
  }
  if (by === undefined && direction === undefined) return undefined;
  return {
    ...revisionCall("orderCategories", [
      ["by", by ?? `{ field: "value", aggregate: "sum" }`],
      ...(direction === undefined ? [] : [["direction", codeString(direction)]])
    ]),
    length: match[0].length - tail.length + consumed
  };
}

function readFieldEncoding(match) {
  const field = readToken(match.groups, "field");
  if (field === undefined) return undefined;
  const channel = match.groups.channel.toLowerCase().replace("colour", "color");
  return revisionCall(`encode${channel[0].toUpperCase()}${channel.slice(1)}`, [["field", codeString(field)]]);
}

function readFilter(match) {
  const predicate = readPredicate(match.groups);
  return predicate && revisionCall("filterMarks", Object.entries(predicate));
}

function readHighlight(match) {
  const predicate = readPredicate(match.groups);
  if (predicate === undefined) return undefined;
  return revisionCall("highlightMarks", [
    ["select", `{ field: ${predicate.field}, op: ${predicate.op}, value: ${predicate.value} }`],
    ...(match.groups.color === undefined ? [] : [["color", codeString(match.groups.color.toLowerCase())]])
  ]);
}

function readReferenceLine(match) {
  const axis = match.groups.axis?.toLowerCase() ??
    { horizontal: "y", vertical: "x" }[match.groups.direction?.toLowerCase()];
  return axis === undefined
    ? { unresolved: ["request.referenceLine.axis",
        "createReferenceLine needs the axis the value is read on: x or y. The request names neither."] }
    : revisionCall("createReferenceLine", [[axis, match.groups.at]]);
}

function readText(groups, name) {
  return (groups[`${name}Q`] ?? groups[`${name}S`] ?? groups[name]?.replace(/[.!]+$/, ""))?.trim() || undefined;
}

function readAxisTitle(match) {
  const text = readText(match.groups, "text");
  const axis = (match.groups.axis ?? match.groups.bareAxis).toUpperCase();
  return text && revisionCall(`edit${axis}AxisTitle`, [["text", codeString(text)]]);
}

const removalActions = Object.freeze([
  [/^grid/, "removeGrid"],
  [/^legend/, "removeLegend"],
  [/title$/, "removeTitle"],
  [/^x/, "removeXAxis"],
  [/^y/, "removeYAxis"],
  [/^filter/, "removeMarkFilter"],
  [/^highlight/, "removeMarkHighlight"],
  [/^(?:sort|category|ordering)/, "removeCategoryOrder"]
]);

function readRemoval(match) {
  const part = match.groups.part.toLowerCase();
  return revisionCall(removalActions.find(([pattern]) => pattern.test(part))[1]);
}

// What a request asks to take away is named by a phrase of the taxonomy; the
// card of the action that phrase is about says which remove action takes it
// away (`editableVia`). One table for every removable thing, read from the
// knowledge files, so a new remove action is reachable once its card names it.
// A remove action's own name also names what it takes away (removeFacet:
// "facet"), and so do the phrases of its own provider, less their verb.
const removalVerbWords = /^(?:remove|delete|drop|hide|clear)\s+/;
const removalByPhrase = (() => {
  const byPhrase = new Map();
  const name = (phrase, remover) => {
    const key = normalize(phrase).replace(removalVerbWords, "");
    if (key.length === 0) return;
    const existing = byPhrase.get(key);
    byPhrase.set(key, existing === undefined || existing === remover ? remover : null);
  };
  for (const card of cardsArtifact.cards) {
    if (/^remove[A-Z]/.test(card.name)) name(card.name.slice("remove".length).replace(/(?<=[a-z])(?=[A-Z])/g, " "), card.name);
  }
  for (const provider of taxonomy.providers) {
    if (provider.kind !== "action") continue;
    const removers = /^remove[A-Z]/.test(provider.name) ? [provider.name]
      : (cards.get(provider.name)?.editableVia ?? []).filter(candidate => /^remove[A-Z]/.test(candidate));
    if (removers.length !== 1) continue;
    for (const id of provider.anchors) {
      for (const phrase of constraints.get(id)?.phrases ?? []) {
        if (removers[0] === provider.name && !removalVerbWords.test(normalize(phrase))) continue;
        name(phrase, removers[0]);
      }
    }
  }
  return new Map([...byPhrase].filter(([, remover]) => remover !== null));
})();
const removalPhrasePattern = [...removalByPhrase.keys()]
  .sort((left, right) => right.length - left.length)
  .map(phrase => phrase.split(" ").map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s-]+") + "(?:e?s)?")
  .join("|");
const removalVerbs = String.raw`(?:remove|delete|drop|hide|clear|turn\s+off|get\s+rid\s+of|take\s+(?:out|away|off)|(?:do\s+not|don['’]t|dont|no\s+longer)\s+(?:show|draw|display|include|want)|without)`;

function readNamedRemoval(match) {
  const said = normalize(match.groups.named);
  const name = removalByPhrase.get(said) ?? removalByPhrase.get(said.replace(/e?s$/, ""));
  return name === undefined ? undefined : revisionCall(name);
}

// Frames are tried in this order, so a frame with a text operand consumes its
// words before any other frame can read them. `rank` orders the appended calls.
// A colour word is one the library paints with: a CSS colour name or hex.
function readPaint(match) {
  const color = match.groups.color.toLowerCase();
  try { parsePaintColor(color); } catch { return undefined; }
  return revisionCall("encodeColor", [["value", codeString(color)]]);
}

const revisionFrames = Object.freeze([
  {
    rank: 40,
    pattern: new RegExp(String.raw`\b(?:make|colou?r|paint|turn|draw|set|change)\s+(?:the\s+colou?r\s+of\s+)?${revisedSubject}(?:\s+colou?r)?\s+(?:to\s+|in\s+|as\s+)?(?<color>#[0-9a-f]{3,8}|[a-z]+)\b(?!\s+(?:chart|plot|graph))(?:\s+instead\b)?`, "gi"),
    read: readPaint
  },
  {
    rank: 70,
    pattern: new RegExp(String.raw`\b(?:(?:change|set|rename|update|edit|make)\s+(?:the\s+)?(?:chart\s+|plot\s+)?title\s+(?:to|as|say|read|be)|(?:add|give\s+it|use|put)\s+(?:an?\s+|the\s+)?(?:chart\s+)?title(?:\s+(?:of|saying))?|(?:retitle|title)\s+(?:it|this|the\s+chart)(?:\s+(?:to|as))?)\s*[:=]?\s*${textToken("text")}`, "gi"),
    read: match => {
      const text = readText(match.groups, "text");
      return text && revisionCall("editTitle", [["text", codeString(text)]]);
    }
  },
  {
    rank: 72,
    pattern: new RegExp(String.raw`\b(?:(?:change|set|rename|update|edit|label|title|name)\s+(?:the\s+)?(?<axis>[xy])[ -]?axis(?:\s+(?:title|label|name))?\s+(?:to|as)|(?<bareAxis>[xy])[ -]?axis\s+(?:title|label)\b\s*(?:[:=]|\b(?:to|as|is)\b)?)\s*${textToken("text")}`, "gi"),
    read: readAxisTitle
  },
  {
    rank: 10,
    pattern: new RegExp(String.raw`\b(?:switch|change|convert|turn|transform|redraw|swap)(?:\s+${revisedSubject})?(?:\s+(?:back|over))?\s+(?:in)?to\s+(?<operand>[A-Za-z]+(?:[ -]+[A-Za-z]+){0,4})`, "gi"),
    read: readKindChange
  },
  {
    rank: 10,
    pattern: new RegExp(String.raw`\b(?:make|show|draw|redraw|display|render|plot)\s+${revisedSubject}\s+(?:as\s+|into\s+)?(?<operand>[A-Za-z]+(?:[ -]+[A-Za-z]+){0,4})`, "gi"),
    read: readKindChange
  },
  {
    rank: 10,
    pattern: /\b(?:replace|swap)\s+(?:the\s+)?[A-Za-z]+\s+(?:with|for)\s+(?<operand>[A-Za-z]+(?:[ -]+[A-Za-z]+){0,4})/gi,
    read: readKindChange
  },
  {
    rank: 10,
    pattern: /(?<before>(?:[A-Za-z]+[ -]+){1,5})instead\b/gi,
    read: readKindInstead
  },
  {
    rank: 30,
    pattern: new RegExp(String.raw`\b(?:sort|order|reorder|rank|arrange)(?:ed)?\b(?:\s+(?:${revisedSubject}|(?:the\s+)?(?:categories|bars|columns|slices|groups|rows)))?(?<tail>(?:\s+[^\s,;]+){0,9})`, "gi"),
    read: readCategoryOrder
  },
  {
    // Read scalar names as written on the action, including false. A card's
    // example must never replace a destination the caller actually supplied.
    rank: 22,
    pattern: /\bchangeAggregate\b\s*(?<separator>[:=]|to\b)?\s*(?<destination>[a-z0-9]+)\b(?!\s+of\b)/gi,
    read: match => {
      const to = aggregateDestinations.get(match.groups.destination.toLowerCase());
      if (to !== undefined) return revisionCall("changeAggregate", [["to", codeString(to)]]);
      if (match.groups.separator) return { unresolved: ["request.aggregate",
        "Specify a scalar aggregate or false. A parameterized statistic needs the complete operation object."] };
    }
  },
  {
    rank: 22,
    pattern: new RegExp(String.raw`\b(?:(?:show|use|plot|display|take|compute)\s+(?:the\s+|an?\s+)?|(?:switch|change)\s+(?:it\s+|the\s+(?:aggregate|aggregation|statistic|summary)\s+)?to\s+(?:the\s+|an?\s+)?|(?:(?<edit>editPlot)\s+)?(?:changeAggregate|aggregate|aggregation|statistic|summary)\s*(?:=|:|\b(?:is|to|by|with|using)\b)?\s*(?:the\s+)?)${statisticToken("statistic")}\b(?:\s+of\s+(?:the\s+)?${fieldToken("field")})?(?:\s+(?:values?|instead)\b)*`, "gi"),
    read: readStatistic
  },
  {
    rank: 22,
    pattern: new RegExp(String.raw`\b${statisticToken("statistic")}\s+instead\b`, "gi"),
    read: readStatistic
  },
  {
    rank: 20,
    pattern: /\bchangeOrientation\b\s*(?:[:=]|to\b)\s*(?<orientation>[a-z]+)\b/gi,
    read: match => Object.hasOwn(orientationWords, match.groups.orientation.toLowerCase())
      ? readOrientation(match)
      : { unresolved: ["request.orientation", 'Specify "horizontal" or "vertical" for changeOrientation.'] }
  },
  {
    rank: 20,
    pattern: /\b(?:make|turn|flip|rotate|switch|change|set|lay|draw|show|display|orient)\b(?:\s+(?!(?:legend|grid|gridlines?|lines?|rule|labels?|axis|title|text)\b)[A-Za-z]+){0,4}?\s+(?<orientation>horizontal|vertical|sideways|upright)(?:ly)?\b(?!\s+(?:legend|grid|gridlines?|lines?|rule|reference|labels?|axis|direction))(?:\s+instead\b)?/gi,
    read: readOrientation
  },
  {
    rank: 20,
    pattern: /\b(?:(?:(?<edit>editPlot)\s+)?(?:changeOrientation|orientation)\s*(?:=|:|\bis\b|\bto\b)?\s*(?<orientation>horizontal|vertical)|(?<orientationWord>horizontal|vertical)(?:ly)?\s+(?:instead|orientation|layout))\b/gi,
    read: match => readOrientation({
      groups: { edit: match.groups.edit, orientation: match.groups.orientation ?? match.groups.orientationWord }
    })
  },
  {
    rank: 20,
    pattern: /\b(?:flip|swap|transpose|rotate)\s+(?:it|(?:the\s+)?(?:chart|plot|axes|x\s+and\s+y|orientation|bars))\b/gi,
    read: () => ({ unresolved: ["request.orientation",
      "changeOrientation({ to }) takes the orientation wanted, \"horizontal\" or \"vertical\"; the request names neither."] })
  },
  {
    rank: 24,
    pattern: new RegExp(String.raw`\b(?:set|change|switch|update)\s+(?:the\s+)?(?<role>value|values|measure|metric|category|categories)(?:\s+field)?\s+(?:to|as)\s+${fieldToken("field")}`, "gi"),
    read: readRole
  },
  {
    rank: 24,
    pattern: new RegExp(String.raw`\buse\s+${fieldToken("field")}\s+(?:as|for)\s+(?:the\s+)?(?<role>value|values|measure|metric|category|categories)\b`, "gi"),
    read: readRole
  },
  {
    rank: 40,
    pattern: new RegExp(String.raw`\b(?:re)?(?<channel>colou?r|size|shape)(?:ed|d)?(?:\s+${revisedSubject})?\s+by\s+${fieldToken("field")}`, "gi"),
    read: readFieldEncoding
  },
  {
    rank: 50,
    pattern: new RegExp(String.raw`\b(?:only\s+show|show\s+only|keep\s+only|keep|filter|restrict|limit)(?:\s+(?:${revisedSubject}|marks|bars|points|rows|data))?(?:\s+(?:to|for|by|on))?(?:\s+(?:the\s+)?(?:rows|marks|bars|points|ones))?(?:\s+(?:where|with|whose))?\s+${predicateToken}`, "gi"),
    read: readFilter
  },
  {
    rank: 52,
    pattern: new RegExp(String.raw`\b(?:highlight|emphasi[sz]e)(?:\s+(?:${revisedSubject}|marks|bars|points|rows|ones|slices))?(?:\s+(?:where|with|whose))?\s+${predicateToken}(?:\s+in\s+(?<color>#[0-9a-f]{3,8}\b|[a-z]+))?`, "gi"),
    read: readHighlight
  },
  {
    rank: 60,
    pattern: /\b(?:(?:add|show|display|put|include|turn\s+on)\s+(?:the\s+)?(?:data\s+|value\s+|mark\s+|bar\s+)?labels\b(?:\s+(?:on|to|for|above|over)\s+(?:the\s+|each\s+|every\s+)?(?:bars?|points?|marks?|lines?|slices?|chart|columns?)\b)?|label\s+(?:the\s+|each\s+|every\s+)(?:bars?|points?|marks?|slices?|columns?)\b(?:\s+with\s+(?:its|their|the)\s+values?\b)?)/gi,
    read: () => revisionCall("createMarkLabels")
  },
  {
    rank: 62,
    pattern: /\b(?:add|draw|show|put|place)\s+(?:an?\s+)?(?:(?<direction>horizontal|vertical)\s+)?(?:(?:reference|target|threshold|goal|benchmark|guide)\s+)?(?:line|rule)\s+(?:at|on)\s+(?:(?<axis>[xy])\s*(?:=|:|\bof\b)?\s*)?(?<at>-?\d+(?:\.\d+)?)(?![\w.]*\w)/gi,
    read: readReferenceLine
  },
  {
    rank: 74,
    pattern: new RegExp(String.raw`\b${removalVerbs}\s+(?:the\s+|all\s+(?:the\s+)?|its\s+|any\s+)?(?<named>${removalPhrasePattern})\b`, "gi"),
    read: readNamedRemoval
  },
  {
    rank: 74,
    pattern: /\b(?:remove|delete|drop|hide|clear|turn\s+off|get\s+rid\s+of)\s+(?:the\s+|all\s+(?:the\s+)?)?(?<part>grid\s*lines?|gridlines?|grid|legend|(?:chart\s+)?title|[xy][ -]?axis|filters?|highlights?|highlighting|sorting|sort\s+order|category\s+order|ordering)\b/gi,
    read: readRemoval
  },
  {
    rank: 50,
    pattern: /\b(?:set|change)\s+(?:the\s+)?point\s+radius\s+to\s+(?<radius>\d+(?:\.\d+)?)(?![\w.]*\w)/gi,
    read: match => {
      const radius = Number(match.groups.radius);
      if (!Number.isFinite(radius)) return undefined;
      return revisionCall("encodePointRadius", [["value", String(radius)]]);
    }
  },
  {
    rank: 76,
    pattern: /\b(?:show|add)\s+(?:(?:the|a)\s+)?legend\s+border\b/gi,
    read: () => revisionCall("editLegend", [["border", "true"]])
  },
  {
    rank: 76,
    pattern: /\bset\s+(?:the\s+)?legend\s+sample\s+count\s+to\s+(?<count>[1-9]\d*)(?![\w.]*\w)/gi,
    read: match => {
      const count = Number(match.groups.count);
      if (!Number.isSafeInteger(count) || count < 2) return undefined;
      return revisionCall("editLegend", [["count", match.groups.count]]);
    }
  },
  {
    rank: 76,
    pattern: /\b(?:move|put|place|position|set|shift)\s+(?:the\s+)?legend\s+(?:(?:to|at|on|in)\s+)?(?:the\s+)?(?<position>top|bottom|left|right)\b/gi,
    read: match => revisionCall("editLegend", [["position", codeString(match.groups.position.toLowerCase())]])
  },
  {
    rank: 78,
    pattern: axisLabelRotationPattern,
    read: match => revisionCall(`edit${match[1].toUpperCase()}AxisLabels`, [[
      "rotation",
      `{ value: ${Number(match[2])}, unit: "${match[3].toLowerCase().startsWith("degree") ? "degrees" : "radians"}" }`
    ]])
  },
  {
    rank: 78,
    pattern: logScalePattern,
    read: match => revisionCall(`edit${match[1].toUpperCase()}Scale`, [["type", '"log"']])
  },
  {
    rank: 80,
    pattern: /\b(?:(?:resize|size)(?:\s+(?:it|(?:the\s+)?(?:canvas|chart|plot|figure)))?(?:\s+to)?|(?:make|set)\s+(?:it|(?:the\s+)?(?:canvas|chart|plot|figure))(?:\s+to)?)\s+(?<width>\d+)\s*(?:x|by|×)\s*(?<height>\d+)\b(?:\s*(?:px|pixels)\b)?/gi,
    read: match => revisionCall("editCanvas", [["width", match.groups.width], ["height", match.groups.height]])
  },
  {
    rank: 80,
    pattern: /\b(?:set|change|make)\s+(?:the\s+)?(?:canvas\s+|chart\s+)?(?<dimension>width|height)\s*(?:=|:|\bto\b)?\s*(?<size>\d+)\b(?:\s*(?:px|pixels)\b)?/gi,
    read: match => revisionCall("editCanvas", [[match.groups.dimension.toLowerCase(), match.groups.size]])
  },
  {
    rank: 80,
    pattern: /\b(?:make|set|resize)\s+(?:it|(?:the\s+)?(?:canvas|chart|plot|figure))(?:\s+to)?\s+(?<size>\d+)\s*(?:px|pixels)?\s*(?<extent>wide|tall|high)\b(?:\s*(?:and|by|,)?\s*(?<otherSize>\d+)\s*(?:px|pixels)?\s*(?<otherExtent>wide|tall|high)\b)?/gi,
    read: match => {
      const dimension = extent => extent.toLowerCase() === "wide" ? "width" : "height";
      const sizes = new Map([[dimension(match.groups.extent), match.groups.size]]);
      if (match.groups.otherExtent) sizes.set(dimension(match.groups.otherExtent), match.groups.otherSize);
      return revisionCall("editCanvas", [...sizes]);
    }
  },
  {
    rank: 82,
    pattern: /\bfit\s+(?:the\s+)?canvas\b(?:\s+to\s+(?:the\s+|its\s+)?(?:content|contents|chart|plot)\b)?/gi,
    read: () => revisionCall("fitCanvas")
  },
  {
    rank: 90,
    pattern: /\b(?:(?:update|replace|refresh|swap|change|revise)\s+(?:the\s+)?(?:data|dataset|rows)\b(?:\s+(?:with|to|for)\s+(?:the\s+)?(?:new|these|latest|updated)\s+(?:rows|values|data|numbers)\b)?|(?:use|load|take)\s+(?:the\s+)?(?:new|these|latest|updated)\s+(?:rows|values|data|numbers)\b)/gi,
    read: () => revisionCall("reviseData", [["values", "values"]])
  }
]);

// Every action a frame can answer with; each must have an action card.
const revisionActionNames = Object.freeze([
  "editPlot", "changeAggregate", "changeOrientation", "switchMark", "orderCategories", "encodeColor", "encodeSize", "encodeShape", "encodePointRadius",
  "filterMarks", "highlightMarks", "createMarkLabels", "createReferenceLine",
  "editTitle", "editXAxisTitle", "editYAxisTitle", ...removalActions.map(([, name]) => name), ...removalByPhrase.values(),
  "editLegend", "editXAxisLabels", "editYAxisLabels", "editXScale", "editYScale",
  "editCanvas", "fitCanvas", "reviseData"
]);

function createsChartOwner(name) {
  return (name.startsWith("create") && (name.endsWith("Mark") || name.endsWith("Plot"))) ||
    ["createHistogram", "createHeatmap", "createParallelCoordinates"].includes(name);
}

function revisionRequests(query) {
  let residual = query;
  const found = [];
  for (const frame of revisionFrames) {
    for (const match of [...residual.matchAll(frame.pattern)]) {
      const read = frame.read(match);
      if (!read || (read.name !== undefined && !cards.has(read.name))) continue;
      const start = match.index + (read.start ?? 0);
      const end = read.length === undefined ? match.index + match[0].length : start + read.length;
      found.push({ ...read, rank: frame.rank, start, source: query.slice(start, end).trim().slice(0, 180) });
      residual = residual.slice(0, start) + " ".repeat(end - start) + residual.slice(end);
    }
  }
  found.sort((left, right) => left.rank - right.rank || left.start - right.start);
  const calls = found.filter(entry => entry.name !== undefined);
  const open = found.filter(entry => entry.unresolved !== undefined);
  return {
    found,
    calls,
    residual: residual.replace(/\s+/g, " ").trim(),
    appliedOptions: calls.flatMap(call => [...call.options].map(([option, value]) => ({
      owner: call.name,
      option,
      value,
      source: call.source
    }))),
    unmatchedRequirements: open.map(entry => entry.source),
    unresolved: open.map(entry => unresolvedDecision(...entry.unresolved))
  };
}

// One appended call per frame. An exact action name in the same request is
// that call: its sample options give way to the options the request states.
function appendRevisions(entries, calls) {
  let appended = [...entries];
  const claimed = new Set();
  for (const call of calls) {
    const baseOptions = Object.fromEntries(call.options);
    const exact = appended.find(entry =>
      entry.provider.id === `exact.${call.name}` && !claimed.has(entry.provider)
    );
    if (exact) {
      const provider = { ...exact.provider, exactCall: undefined, exactOptionNames: undefined, baseOptions };
      claimed.add(provider);
      appended = appended.map(entry => entry === exact ? { ...exact, provider } : entry);
      continue;
    }
    const provider = {
      id: `request.${call.name}`,
      kind: "action",
      name: call.name,
      order: orderForCard(cards.get(call.name)),
      anchors: [],
      covers: [],
      baseOptions
    };
    claimed.add(provider);
    const rendererIndex = appended.findIndex(entry => entry.provider.kind === "runtime");
    appended.splice(rendererIndex < 0 ? appended.length : rendererIndex, 0, { provider, coverage: [] });
  }
  return appended;
}

function applyRequestedOptions(entries, query, revising = false) {
  let configured = entries;
  const appliedOptions = [];
  const unmatchedRequirements = [];
  const unresolved = [];

  const apply = (names, optionValues, source) => {
    const target = configured.find(entry => names.includes(entry.provider.name));
    if (!target || optionValues.size === 0) return false;
    configured = configured.map(entry => entry === target
      ? entryWithRequestedOptions(entry, optionValues)
      : entry);
    for (const [option, value] of optionValues) {
      appliedOptions.push({
        owner: target.provider.name,
        option,
        value,
        source
      });
    }
    return true;
  };

  const rejectRequirement = (source, constraint, reason) => {
    unmatchedRequirements.push(source);
    unresolved.push(unresolvedDecision(constraint, reason));
  };
  const singleFacade = names => {
    const owners = configured.filter(entry => names.includes(entry.provider.name));
    const allCharts = configured.filter(entry => entry.provider.kind === "action" &&
      cards.get(entry.provider.name)?.domain === "charts");
    return owners.length === 1 && allCharts.length === 1 ? owners[0] : undefined;
  };
  const addEditor = (name, values, source) => {
    let target = configured.find(entry => entry.provider.name === name);
    if (!target) {
      const card = cards.get(name);
      // Start from the requested options, never from a sample edit that could
      // reset unrelated user state (for example reverse or labelMap).
      target = { provider: {
        id: `request.${name}`, kind: "action", name, order: orderForCard(card),
        anchors: [], covers: [], baseOptions: Object.fromEntries(values)
      }, coverage: [] };
      const rendererIndex = configured.findIndex(entry => entry.provider.kind === "runtime");
      configured = [...configured];
      configured.splice(rendererIndex < 0 ? configured.length : rendererIndex, 0, target);
    }
    apply([name], values, source);
  };
  const pointColors = [...query.matchAll(/\b(red|blue|green|orange|purple|black|white|yellow|pink|gray|grey)\s+(?:points|markers)\b/gi)];
  if (pointColors.length) {
    const colors = unique(pointColors.map(match => match[1].toLowerCase()));
    const owner = singleFacade(["createScatterPlot", "createPolarScatterPlot"]);
    if (colors.length === 1 && owner) {
      for (const match of pointColors) apply([owner.provider.name], new Map([
        ["point", `{ fill: ${codeString(colors[0])} }`]
      ]), match[0]);
    } else {
      for (const match of pointColors) rejectRequirement(match[0], "request.pointColor",
        "Point color requires one unambiguous point chart and one requested color.");
    }
  }
  const cartesianFacades = ["createScatterPlot", "createLinePlot", "createAreaPlot", "createBarPlot", "createHeatmap"];
  const rotations = [...query.matchAll(axisLabelRotationPattern)];
  for (const match of rotations) {
    const channel = match[1].toUpperCase();
    const value = Number(match[2]);
    const unit = match[3].toLowerCase().startsWith("degree") ? "degrees" : "radians";
    const peers = rotations.filter(other => other[1].toUpperCase() === channel);
    if (singleFacade(cartesianFacades) && Number.isFinite(value) &&
        unique(peers.map(other => `${other[2]}:${other[3]}`)).length === 1) {
      addEditor(`edit${channel}AxisLabels`, new Map([
        ["rotation", `{ value: ${value}, unit: "${unit}" }`]
      ]), match[0]);
    } else rejectRequirement(match[0], `request.${channel.toLowerCase()}AxisRotation`,
      "Axis label rotation requires one Cartesian chart and an unambiguous angle with units.");
  }
  for (const match of query.matchAll(logScalePattern)) {
    if (singleFacade(cartesianFacades)) {
      addEditor(`edit${match[1].toUpperCase()}Scale`, new Map([
        ["type", '"log"']
      ]), match[0]);
    } else rejectRequirement(match[0], "request.logScale",
      "A logarithmic scale requires one unambiguous Cartesian chart and compatible nonzero data.");
  }

  const bands = query.match(
    /\b(?:(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+bands?|bands?\s*(?:of|=|:)?\s*(one|two|three|four|five|six|seven|eight|nine|ten|\d+))\b/i
  );
  if (bands) {
    const requestedBands = requestedText(bands, 1, 2);
    const value = Number({
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
      seven: 7,
      eight: 8,
      nine: 9,
      ten: 10
    }[requestedBands.toLowerCase()] ?? requestedBands);
    if (Number.isInteger(value) && value > 0) {
      apply(["createHorizonPlot", "encodeHorizon", "editHorizon"], new Map([
        ["bands", String(value)]
      ]), bands[0]);
    } else {
      unmatchedRequirements.push(bands[0]);
      unresolved.push(unresolvedDecision(
        "request.option.horizon.bands",
        "Horizon bands must be a positive integer."
      ));
    }
  }

  const legendRequested = /\b(?:legend|encoding key)\b/i.test(query);
  const exactLegendAction = configured.some(entry =>
    entry.provider.id.startsWith("exact.") && /Legend/.test(entry.provider.name)
  );
  const hasLegendPolicyOwner = configured.some(entry =>
    entry.provider.name === "facet"
  );
  const legendChannelConstraints = new Set([
    "encoding.color",
    "encoding.opacity",
    "encoding.shape",
    "encoding.size",
    "encoding.strokeDash",
    "encoding.strokeWidth"
  ]);
  const hasLegendChannel = configured.some(entry =>
    ["createPiePlot", "createRosePlot", "createRadialBarPlot"].includes(entry.provider.name) ||
    entry.coverage.some(constraint => legendChannelConstraints.has(constraint))
  );
  // A chart under revision may already encode the channel its legend describes.
  if (
    legendRequested &&
    !revising &&
    !hasLegendChannel &&
    !exactLegendAction &&
    !hasLegendPolicyOwner
  ) {
    const openLegendConstraints = unique(configured.flatMap(entry => entry.coverage)
      .filter(constraint =>
        constraint === "guide.legend" || constraint.startsWith("layout.legend.")
      ));
    configured = configured
      .map(entry => ({
        ...entry,
        coverage: entry.coverage.filter(constraint =>
          constraint !== "guide.legend" && !constraint.startsWith("layout.legend.")
        )
      }))
      .filter(entry => entry.coverage.length > 0 || entry.provider.id.startsWith("exact."));
    unmatchedRequirements.push("legend channel");
    for (const constraint of openLegendConstraints) {
      unresolved.push(unresolvedDecision(
        constraint,
        "A legend requires a concrete compatible encoding channel such as color, shape, size, opacity, stroke dash, or stroke width."
      ));
    }
  }

  const position = query.match(/\blegend\s+(?:at|on)\s+(top|bottom|left|right)\b/i);
  const columns = legendRequested
    ? query.match(/\b(?:(\d+)\s+columns?|columns?\s*(?:=|:)?\s*(\d+))\b/i)
    : undefined;
  const unscopedColumns = !legendRequested
    ? query.match(/\b(?:(\d+)\s+columns?|columns?\s*(?:=|:)?\s*(\d+))\b/i)
    : undefined;
  const direction = legendRequested ? query.match(
    /\b(?:(horizontal|vertical)(?:\s+direction)?\s+legend|legend(?:\s+direction)?\s*(?:=|:|is)?\s*(horizontal|vertical)|direction\s*(?:=|:|is)?\s*(horizontal|vertical)|legend\b[^,;]{0,60}\b(horizontal|vertical)|(horizontal|vertical)\s+direction)\b/i
  ) : undefined;
  const legendOptions = new Map();
  if (position) legendOptions.set("position", codeString(position[1].toLowerCase()));
  if (columns) {
    const value = Number(requestedText(columns, 1, 2));
    if (Number.isInteger(value) && value > 0) {
      legendOptions.set("columns", String(value));
    } else {
      unmatchedRequirements.push(columns[0]);
      unresolved.push(unresolvedDecision(
        "request.option.legend.columns",
        "Legend columns must be a positive integer."
      ));
    }
  }
  if (direction) {
    legendOptions.set(
      "direction",
      codeString(requestedText(direction, 1, 2, 3, 4, 5).toLowerCase())
    );
  }
  if (unscopedColumns) {
    unmatchedRequirements.push(unscopedColumns[0]);
    unresolved.push(unresolvedDecision(
      "request.option.columns",
      "A column count requires a concrete owner such as a legend or composition layout."
    ));
  }
  if (
    legendOptions.size > 0 &&
    (hasLegendChannel || exactLegendAction || hasLegendPolicyOwner)
  ) {
    const source = [position?.[0], columns?.[0], direction?.[0]].filter(Boolean).join(", ");
    if (!apply(["editLegend", "editLegendLayout", "createLegend"], legendOptions, source)) {
      const legend = [...legendOptions]
        .map(([name, value]) => `${name}: ${value}`)
        .join(", ");
      apply([...facadeGuideOwners], new Map([
        ["guides", `{ legend: { ${legend} } }`]
      ]), source);
    }
  }

  const xBins = query.match(/\b(\d+)\s+x[ -]?bins?\b/i);
  const yBins = query.match(/\b(\d+)\s+y[ -]?bins?\b/i);
  const allBins = query.match(/\b(\d+)\s+(?:bins?|bins? per axis)\b/i);
  const binOptions = new Map();
  const binSources = [];
  if (xBins || yBins) {
    if (xBins && yBins) {
      const x = Number(xBins[1]);
      const y = Number(yBins[1]);
      if (x > 0 && y > 0) {
        binOptions.set("bins", `{ x: ${x}, y: ${y} }`);
        binSources.push(xBins[0], yBins[0]);
      } else {
        const source = `${xBins[0]}; ${yBins[0]}`;
        unmatchedRequirements.push(source);
        unresolved.push(unresolvedDecision(
          "request.option.bin2d.bins",
          "Two-dimensional x and y bin counts must be positive integers."
        ));
      }
    } else {
      const missingAxis = xBins ? "y" : "x";
      const source = (xBins ?? yBins)[0];
      unmatchedRequirements.push(source);
      unresolved.push(unresolvedDecision(
        `transform.bin2d.bins.${missingAxis}`,
        `Two-dimensional bin counts require both x and y; the request specifies only ${source}.`
      ));
    }
  } else if (allBins) {
    const value = Number(allBins[1]);
    if (Number.isInteger(value) && value > 0) {
      binOptions.set("bins", String(value));
      binSources.push(allBins[0]);
    } else {
      unmatchedRequirements.push(allBins[0]);
      unresolved.push(unresolvedDecision(
        "request.option.bin2d.bins",
        "Two-dimensional bin counts must be positive integers."
      ));
    }
  }
  const emptyCells = query.match(/\b(include|exclude|omit)\s+empty\s+(?:bins|cells)\b/i);
  if (emptyCells) {
    binOptions.set("includeEmpty", String(emptyCells[1].toLowerCase() === "include"));
    binSources.push(emptyCells[0]);
  }
  if (binOptions.size > 0) {
    const source = binSources.join("; ");
    if (!apply(["createBin2DData", "editBin2DData"], binOptions, source)) {
      const nested = [...binOptions]
        .map(([name, value]) => `${name}: ${value}`)
        .join(", ");
      const appliedHeatmap = apply(
        ["createHeatmap"],
        new Map([["bin", `{ ${nested} }`]]),
        source
      );
      const scalarBins = binOptions.get("bins");
      const appliedHistogram = !appliedHeatmap &&
        scalarBins !== undefined &&
        /^\d+$/.test(scalarBins) &&
        !binOptions.has("includeEmpty") &&
        apply(["createHistogram"], new Map([["maxBins", scalarBins]]), source);
      if (!appliedHeatmap && !appliedHistogram) {
        unmatchedRequirements.push(source);
        unresolved.push(unresolvedDecision(
          "request.option.bin2d",
          "Two-dimensional bin options require a heatmap or a create/edit Bin2D data action."
        ));
      }
    }
  }

  const title = query.match(
    /\b(?:titled\b|(?:chart\s+)?title\b(?:\s+(?:is|text))?)\s*[:=]?\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9][^,;]*?))(?=\s+(?:(?:and|with)\s+)?(?:font(?:[ -]?size)?|subtitle|on\s+|as\s+)|$)/i
  );
  const titleText = requestedText(title, 1, 2, 3);
  if (titleText && !requestStopWords.has(titleText.toLowerCase())) {
    apply(["createTitle", "editTitle"], new Map([
      ["text", codeString(titleText)]
    ]), title[0]);
  }
  const subtitle = query.match(
    /\bsubtitle(?:\s+(?:is|text))?\s*[:=]?\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9][^,;]*?))(?=\s+(?:(?:and|with)\s+)?(?:font(?:[ -]?size)?|title|on\s+|as\s+)|$)/i
  );
  const subtitleText = requestedText(subtitle, 1, 2, 3);
  if (subtitleText && !requestStopWords.has(subtitleText.toLowerCase())) {
    apply(["createTitle", "editTitle"], new Map([
      ["subtitle", codeString(subtitleText)]
    ]), subtitle[0]);
  }
  const fontSize = query.match(/\bfont[ -]?size\s*(?:=|:)?\s*(\d+(?:\.\d+)?)\b/i);
  if (fontSize) {
    const value = Number(fontSize[1]);
    const applied = value > 0 && apply(["createTitle", "editTitle"], new Map([
      ["titleStyle", `{ fontSize: ${fontSize[1]} }`]
    ]), fontSize[0]);
    if (!applied) {
      unmatchedRequirements.push(fontSize[0]);
      unresolved.push(unresolvedDecision(
        "request.option.fontSize",
        value > 0
          ? "A font size requires a concrete text owner such as a chart title, axis, legend, or text mark."
          : "Font size must be a positive finite number."
      ));
    }
  }

  const fieldOwners = Object.freeze({
    x: [
      "createScatterPlot", "createLinePlot", "createAreaPlot", "createBarPlot", "createHeatmap",
      "createBoxPlot", "createViolinPlot", "createGradientPlot",
      "createRegressionData", "createBin2DData", "encodeHorizon", "createHorizonPlot"
    ],
    y: [
      "createScatterPlot", "createLinePlot", "createAreaPlot", "createBarPlot", "createHeatmap",
      "createBoxPlot", "createViolinPlot", "createGradientPlot",
      "createRegressionData", "createBin2DData", "encodeHorizon", "createHorizonPlot"
    ]
  });
  const appliedFieldChannels = new Set();
  // "a plot of A versus B" names both positions at once: its words are its
  // operands, never a channel's field ("x versus y" binds no x to "versus").
  const versus = query.match(
    /\b(?:plot|chart)\s+of\s+(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][A-Za-z0-9_$.-]*))\s+(?:vs\.?|versus|against)\s+(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][A-Za-z0-9_$.-]*))/i
  );
  for (const channel of versus ? [] : ["x", "y"]) {
    const request = fieldRequest(query, channel);
    if (!request || /^(?:bins?|axis|encoding|field)$/i.test(request.value)) continue;
    const direct = apply(fieldOwners[channel], new Map([
      [channel, codeString(request.value)]
    ]), request.source);
    const encoded = direct || apply([`encode${channel.toUpperCase()}`], new Map([
      ["field", codeString(request.value)]
    ]), request.source);
    if (encoded) appliedFieldChannels.add(channel);
  }
  if (versus) {
    const y = requestedText(versus, 1, 2, 3);
    const x = requestedText(versus, 4, 5, 6);
    for (const [channel, value] of [["x", x], ["y", y]]) {
      const direct = apply(fieldOwners[channel], new Map([
        [channel, codeString(value)]
      ]), versus[0]);
      if (!direct) apply([`encode${channel.toUpperCase()}`], new Map([
        ["field", codeString(value)]
      ]), versus[0]);
    }
  }

  const appearanceOwners = Object.freeze({
    color: ["createScatterPlot", "createLinePlot", "createAreaPlot", "createBarPlot", "createViolinPlot", "createPiePlot", "createRosePlot", "createRadialBarPlot", "createPolarScatterPlot", "createPolarLinePlot", "createRadarPlot"],
    size: ["createScatterPlot", "createPolarScatterPlot"],
    shape: ["createScatterPlot", "createPolarScatterPlot"]
  });
  for (const channel of ["color", "size", "shape"]) {
    const request = appearanceFieldRequest(query, channel);
    if (!request) continue;
    const direct = apply(appearanceOwners[channel], new Map([
      [channel, codeString(request.value)]
    ]), request.source);
    if (!direct) apply([
      `encode${channel[0].toUpperCase()}${channel.slice(1)}`
    ], new Map([["field", codeString(request.value)]]), request.source);
  }

  const svg = configured.find(entry => entry.provider.name === "renderToSVG");
  if (svg) {
    const svgTitle = query.match(/\bsvg\s+title\s*(?:=|:)?\s*(?:"([^"]+)"|'([^']+)')/i);
    const svgDescription = query.match(/\bdescription\s*(?:=|:)?\s*(?:"([^"]+)"|'([^']+)')/i);
    const svgOptions = new Map();
    if (svgTitle) svgOptions.set("title", codeString(requestedText(svgTitle, 1, 2)));
    if (svgDescription) {
      svgOptions.set("description", codeString(requestedText(svgDescription, 1, 2)));
    }
    if (svgOptions.size > 0) {
      const body = [...svgOptions].map(([name, value]) => `${name}: ${value}`).join(", ");
      configured = configured.map(entry => entry === svg ? {
        ...entry,
        provider: { ...entry.provider, call: `renderToSVG(program, { ${body} })` }
      } : entry);
      for (const [option, value] of svgOptions) {
        appliedOptions.push({ owner: "renderToSVG", option, value, source: option === "title" ? svgTitle[0] : svgDescription[0] });
      }
    }
  }

  const pixelRatio = query.match(/\bpixel[ -]?ratio\s*(?:=|:)?\s*(\d+(?:\.\d+)?)\b/i);
  if (pixelRatio) {
    const value = Number(pixelRatio[1]);
    const renderer = configured.find(entry =>
      ["render", "renderToPNG"].includes(entry.provider.name)
    );
    if (renderer && value > 0) {
      const call = renderer.provider.name === "render"
        ? `render(program, context, { pixelRatio: ${pixelRatio[1]} })`
        : renderer.provider.call.replace(/\s*}\)$/, `, pixelRatio: ${pixelRatio[1]} })`);
      configured = configured.map(entry => entry === renderer ? {
        ...entry,
        provider: { ...entry.provider, call }
      } : entry);
      appliedOptions.push({
        owner: renderer.provider.name,
        option: "pixelRatio",
        value: pixelRatio[1],
        source: pixelRatio[0]
      });
    } else {
      unmatchedRequirements.push(pixelRatio[0]);
      unresolved.push(unresolvedDecision(
        "renderer.pixelRatio",
        value > 0
          ? "pixelRatio applies only to Browser Canvas or PNG output; choose one of those renderers or remove the requirement."
          : "pixelRatio must be a positive finite number."
      ));
    }
  } else if (/\b(?:high[ -]?dpi|retina)\b/i.test(query)) {
    const source = query.match(/\b(?:high[ -]?dpi|retina)\b/i)[0];
    unmatchedRequirements.push(source);
    unresolved.push(unresolvedDecision(
      "renderer.pixelRatio",
      "High-density raster or Canvas output requires an explicit positive pixelRatio."
    ));
  }

  if (/\bresponsive\b/i.test(query)) {
    unmatchedRequirements.push("responsive");
    unresolved.push(unresolvedDecision(
      "layout.responsive",
      "Responsive charts require host resize observation and immutable program rebuilding; no container size was supplied."
    ));
  }
  if (/\b(?:accessible|accessibility|aria)\b/i.test(query)) {
    const hasAccessibleSvgText = appliedOptions.some(entry =>
      entry.owner === "renderToSVG" && entry.option === "title"
    ) && appliedOptions.some(entry =>
      entry.owner === "renderToSVG" && entry.option === "description"
    );
    if (!hasAccessibleSvgText) {
      unmatchedRequirements.push("accessible output");
      unresolved.push(unresolvedDecision(
        svg ? "renderer.svg.accessibleText" : "output.accessibility",
        svg
          ? "Accessible SVG output requires concrete title and description strings."
          : "Accessibility requires an output-specific accessible name, description, and host fallback strategy."
      ));
    }
  }

  const appliedKeys = new Set(appliedOptions.map(entry =>
    `${entry.owner}.${normalize(entry.option)}`
  ));
  const normalizedQuery = normalize(query);
  for (const entry of configured.filter(candidate => candidate.provider.kind === "action")) {
    const card = cards.get(entry.provider.name);
    const configuredOptions = mergeOptionValues(entry.provider, entry.coverage);
    for (const option of card?.options ?? []) {
      const optionPhrase = normalize(option.name);
      if (optionPhrase.length < 3 || !phraseOccurrences(normalizedQuery, optionPhrase).length) continue;
      if (appliedKeys.has(`${entry.provider.name}.${optionPhrase}`)) continue;
      if (configuredOptions.has(option.name)) continue;
      if (
        (option.name === "stroke" && /\b(?:stroke[ -]?dash|dashed?\s+stroke)\b/i.test(query)) ||
        (option.name === "bins" && unresolved.some(decision =>
          decision.constraint.startsWith("transform.bin2d.bins.")
        ))
      ) continue;
      const source = explicitOptionMention(query, option.name);
      if (!source) continue;
      const requirement = `${entry.provider.name}.${option.name}: ${source}`;
      if (unmatchedRequirements.includes(requirement)) continue;
      unmatchedRequirements.push(requirement);
      unresolved.push(unresolvedDecision(
        `request.option.${entry.provider.name}.${option.name}`,
        `The request mentions ${option.name}, but its value could not be parsed safely for ${entry.provider.name}.`
      ));
    }
  }

  return {
    entries: configured,
    appliedOptions,
    unmatchedRequirements: unique(unmatchedRequirements),
    unresolved
  };
}

function placeholderBindings(entries, appliedOptions = [], revising = false) {
  const placeholders = new Map();
  const add = (name, kind, usedBy, reason, required = true) => {
    const key = `${kind}:${name}`;
    const current = placeholders.get(key) ?? {
      name,
      kind,
      required,
      usedBy: [],
      reason
    };
    current.usedBy = unique([...current.usedBy, usedBy]);
    placeholders.set(key, current);
  };
  const plannedData = entries.find(entry => entry.plan.name === "createData");
  if (revising) {
    for (const entry of entries.filter(candidate => candidate.plan.kind === "action")) {
      add(
        "program",
        "program",
        entry.plan.name,
        "Bind program to the ChartProgram being revised and append authoring.steps to it; do not run authoring.initialize."
      );
      // A revision acts on the chart's only plot when no target is given;
      // the program itself lists the plots a target can name.
      if (cards.get(entry.plan.name)?.options.some(option => option.name === "target")) {
        add(
          "target",
          "resource",
          entry.plan.name,
          "With more than one plot, pass target as the id of one from listPlots(program) (ggaction/inspection); its kind and roles say which plot the request means.",
          false
        );
      }
      if (/\bvalues\s*:\s*values\b/.test(entry.call)) {
        add(
          "values",
          "binding",
          entry.plan.name,
          "Supply the caller-owned dataset rows before running the authoring block."
        );
      }
    }
  } else if (!plannedData || /\bvalues\s*:\s*values\b/.test(plannedData.call)) {
    add(
      "values",
      "binding",
      "createData",
      "Supply the caller-owned dataset rows before running the authoring block."
    );
  }
  for (const entry of entries) {
    if (entry.plan.name === "render") {
      add(
        "context",
        "runtime",
        "render",
        "Supply a CanvasRenderingContext2D from the host page."
      );
    }
    if (["hconcat", "vconcat"].includes(entry.plan.name)) {
      add(
        "programs",
        "program",
        entry.plan.name,
        "Replace the repeated sample program with two complete child ChartPrograms."
      );
    }
    const fieldMatches = entry.call.matchAll(
      /\b(?:field|x|y|theta|radius|color|size|shape|groupBy|weight):\s*"(x|y|value|category|label|angle|distance|date|a|b|series)"/g
    );
    for (const match of fieldMatches) {
      add(
        match[1],
        "field",
        entry.plan.name,
        revising
          ? "Replace this template name with the field the revised chart plots, and keep any statistic beside it in step with the chart."
          : "Replace this template name unless the input dataset declares the same field."
      );
    }
    if (entry.call.includes('"Chart title"')) {
      add(
        "Chart title",
        "text",
        entry.plan.name,
        "Replace the sample title with user-approved chart text."
      );
    }
    if (entry.plan.id.startsWith("exact.")) {
      const card = cards.get(entry.plan.name);
      for (const prerequisite of card?.resources.prerequisites ?? []) {
        add(
          prerequisite,
          "resource",
          entry.plan.name,
          "Provide or create this action-card prerequisite before applying the exact call."
        );
      }
    }
  }
  for (const applied of appliedOptions) {
    if (
      !new Set(["color", "field", "groupBy", "shape", "size", "weight", "x", "y", "theta", "radius"])
        .has(applied.option)
    ) continue;
    // A highlight color is a paint, not a field.
    if (applied.owner === "highlightMarks") continue;
    let field;
    try {
      field = JSON.parse(applied.value);
    } catch {
      continue;
    }
    if (typeof field !== "string" || field.length === 0) continue;
    add(
      field,
      "field",
      applied.owner,
      "Confirm that this request-supplied field exists in the caller-owned dataset."
    );
  }
  return [...placeholders.values()];
}

function hasIncompleteRulePrimaryPair(entries) {
  let insideRule = false;
  let endpoints = new Set();
  const incomplete = () =>
    insideRule &&
    endpoints.has("encodeX") &&
    endpoints.has("encodeY") &&
    !endpoints.has("encodeX2") &&
    !endpoints.has("encodeY2");
  for (const entry of entries) {
    if (entry.provider.id.startsWith("exact.")) continue;
    const name = entry.provider.name;
    if (
      name.startsWith("create") &&
      (name.endsWith("Mark") || name.endsWith("Plot"))
    ) {
      if (incomplete()) return true;
      insideRule = name === "createRuleMark";
      endpoints = new Set();
      continue;
    }
    if (
      insideRule &&
      ["encodeX", "encodeY", "encodeX2", "encodeY2"].includes(name)
    ) {
      endpoints.add(name);
    }
  }
  return incomplete();
}

function unconsumedScaleIds(entries) {
  const scaleEntries = entries.filter(entry =>
    entry.provider.name === "createScale" &&
    !entry.provider.id.startsWith("exact.")
  );
  return scaleEntries
    .filter(scale => {
      const id = scale.provider.baseOptions?.id;
      if (id === undefined) return false;
      const reference = `id: ${id}`;
      return !entries.some(entry =>
        entry !== scale &&
        [...mergeOptionValues(entry.provider, entry.coverage).values()]
          .some(value => value.includes(reference))
      );
    })
    .map(scale => scale.provider.baseOptions.id.replaceAll('"', ""));
}

function runtimeClosureDecisions(entries, revising = false) {
  const names = new Set(entries
    .filter(entry => !entry.provider.id.startsWith("exact."))
    .map(entry => entry.provider.name));
  const unresolved = [];
  const unsupported = [];
  const chartConstraints = new Set(entries.flatMap(entry => entry.coverage));
  // The chart under revision is the owner that selection and guides address.
  const hasChartOwner = revising || [...names].some(createsChartOwner);

  if (
    ["selectMarks", "filterMarks", "highlightMarks", "facet"].some(name => names.has(name)) &&
    !hasChartOwner
  ) {
    unresolved.push(unresolvedDecision(
      "chart.type",
      "Selection and faceting require one explicit chart or mark owner before those actions can be addressed."
    ));
  }
  if (
    ["hconcat", "vconcat"].some(name => names.has(name)) &&
    !hasChartOwner
  ) {
    unresolved.push(unresolvedDecision(
      "composition.children",
      "Composition requires at least two complete child ChartPrograms; name or provide the child charts first."
    ));
  }
  if (
    names.has("layoutLabels") && names.has("createTextMark") &&
    !names.has("encodeX") && !names.has("encodeY")
  ) {
    unresolved.push(unresolvedDecision(
      "encoding.position",
      "Collision-aware labels require a positioned source layer or explicit x and y encodings."
    ));
  }
  if (
    names.has("createLegend") &&
    !revising &&
    !["encodeColor", "encodeSize", "encodeShape", "encodeOpacity", "encodeStrokeDash", "encodeStrokeWidth"]
      .some(name => names.has(name))
  ) {
    unresolved.push(unresolvedDecision(
      "guide.legend.channel",
      "A legend requires an explicit compatible visual encoding such as color, size, shape, opacity, dash, or width."
    ));
  }
  if (hasIncompleteRulePrimaryPair(entries)) {
    unresolved.push(unresolvedDecision(
      "encoding.rule.endpoint",
      "A rule with both x and y primary positions also requires x2 or y2; otherwise choose one primary position for a full-span rule."
    ));
  }
  for (const id of unconsumedScaleIds(entries)) {
    unresolved.push(unresolvedDecision(
      "scale.consumer",
      `Scale "${id}" is not connected to a compatible encoding; choose the channel that should consume it.`
    ));
  }
  if ((names.has("createAreaMark") || names.has("createAreaPlot")) && names.has("encodeStrokeDash")) {
    unsupported.push({
      constraint: "unsupported.areaStrokeDash",
      reason: "Field-driven stroke dash is not supported for area marks; use a line or rule mark for dash encoding."
    });
  }
  return { unresolved, unsupported };
}

function otherScript(text) {
  return /(?=\p{L})\P{Script=Latin}/u.test(text);
}

function unresolvedDecision(constraint, reason) {
  const resource = docsResourceByDecision[constraint] ??
    (constraint.startsWith("layout.legend.")
      ? "ggaction://docs/legend-layout"
      : "ggaction://docs/action-reference");
  return { constraint, reason, resources: [resource] };
}

function completeChartBoundaries(matchedIds, blocked) {
  const unresolved = [];
  const pie = ["chart.pie", "chart.donut"].some(id => matchedIds.has(id) && !blocked.has(id));
  const horizon = matchedIds.has("chart.horizon") && !blocked.has("chart.horizon");
  const density = matchedIds.has("chart.density") && !blocked.has("chart.density");
  for (const constraint of matchedIds) {
    let reason;
    if (pie && ["encoding.x", "encoding.y", "guide.axes", "guide.xAxis", "guide.yAxis", "guide.grid"].includes(constraint)) {
      reason = "A pie has categorical sectors and a color legend. Cartesian positions, axes, and grids require a different chart or an explicit lower-level recipe.";
    }
    if (horizon && (constraint === "guide.yAxis" || constraint === "encoding.color" ||
      constraint === "guide.legend" || constraint.startsWith("layout.legend."))) {
      reason = "Horizon's y scale and palette describe internal folded bands. Choose an explicit lower-level guide or a separate original-amplitude guide; the facade only creates original-x guides.";
    }
    if (density && (constraint === "encoding.color" || constraint === "guide.legend" ||
      constraint.startsWith("layout.legend."))) {
      reason = "Density color requires an explicit groupBy field and matching color field. Its derived data does not retain arbitrary raw categories; choose that grouping before requesting a color legend.";
    }
    if (reason) {
      blocked.add(constraint);
      unresolved.push(unresolvedDecision(constraint, reason));
    }
  }
  return unresolved;
}

function unconsumedRequirements(query, matched, exactNames, requested) {
  const normalizeWords = value => value.normalize("NFKC").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
  const normalized = ` ${normalizeWords(query)} `;
  const covered = new Uint8Array(normalized.length);
  const consumed = [
    ...requested.appliedOptions.map(option => option.source),
    ...requested.unmatchedRequirements,
    ...(requested.unresolved.some(entry => ["renderer.svg.accessibleText", "output.accessibility"].includes(entry.constraint)) ||
      ["title", "description"].every(option => requested.appliedOptions.some(entry => entry.owner === "renderToSVG" && entry.option === option))
      ? ["accessible", "accessibility"] : []),
    ...(requested.entries.some(entry => entry.provider.name === "facet" &&
      /legend:\s*"shared"/.test(mergeOptionValues(entry.provider, entry.coverage).get("guides") ?? ""))
      ? ["shared legend"] : []),
    ...matched.flatMap(constraint => constraint.phrases), ...exactNames
  ].map(normalizeWords).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const phrase of consumed) {
    const needle = ` ${phrase} `;
    let start = normalized.indexOf(needle);
    while (start !== -1) {
      covered.fill(1, start, start + needle.length);
      start = normalized.indexOf(needle, start + 1);
    }
  }
  const remaining = normalized.split("").map((character, index) => covered[index] ? " " : character).join("");
  const syntax = new Set(("a an the and then with using use as at on in to of for by from " +
    "create draw make build show add apply set please chart plot output export render " +
    "i want would like me can you it this that is be should must into also put charts").split(" "));
  const unknown = remaining.trim().split(/\s+/).filter(word => word && !syntax.has(word));
  if (unknown.length === 0) return [];
  // Return original text, including non-English words and punctuation, so no
  // rejected requirement is disguised as an executable or silently discarded.
  return query.trim().match(/[\s\S]{1,176}/g) ?? [];
}

function genericUnresolved(normalizedQuery, matchedIds, exactNames) {
  const unresolved = [];
  const taskSpecificMatches = [...matchedIds].filter(id =>
    !id.startsWith("renderer.") && !id.startsWith("unsupported.")
  );
  if (
    /\b(chart|plot)\b/.test(normalizedQuery) &&
    taskSpecificMatches.length === 0 &&
    ![...matchedIds].some(id => id.startsWith("unsupported.")) &&
    exactNames.length === 0
  ) {
    unresolved.push(unresolvedDecision(
      "chart.type",
      "A chart or mark type is required; for example scatter plot, line chart, bar chart, or tick mark."
    ));
  }
  if (
    /\b(render|export|output)\b/.test(normalizedQuery) &&
    ![...matchedIds].some(id => id.startsWith("renderer."))
  ) {
    unresolved.push(unresolvedDecision(
      "renderer.format",
      "A supported output format is required: Browser Canvas, SVG, PNG, or PDF."
    ));
  }
  return unresolved;
}

export function validateResolverKnowledge() {
  if (cardsArtifact.schemaVersion !== 3 || taxonomy.schemaVersion !== 2) {
    throw new Error("Compact action cards must use schemaVersion 3 and the intent taxonomy must use schemaVersion 2.");
  }
  if (taxonomy.packageVersion !== cardsArtifact.packageVersion) {
    throw new Error("Compact action cards and the intent taxonomy must use one packageVersion.");
  }
  if (constraints.size !== taxonomy.constraints.length) {
    throw new Error("Intent constraint IDs must be unique.");
  }
  const providerIds = new Set(taxonomy.providers.map(provider => provider.id));
  if (providerIds.size !== taxonomy.providers.length) {
    throw new Error("Intent provider IDs must be unique.");
  }
  const anchored = new Set();
  for (const constraint of taxonomy.constraints) {
    for (const shadowed of constraint.shadows ?? []) {
      if (!constraints.has(shadowed) || shadowed === constraint.id) {
        throw new Error(`${constraint.id} shadows invalid constraint ${shadowed}.`);
      }
    }
  }
  for (const provider of taxonomy.providers) {
    for (const id of [...provider.anchors, ...provider.covers]) {
      if (!constraints.has(id)) throw new Error(`${provider.id} references unknown constraint ${id}.`);
    }
    if (provider.anchors.some(anchor => !provider.covers.includes(anchor))) {
      throw new Error(`${provider.id} does not cover every anchor.`);
    }
    for (const anchor of provider.anchors) anchored.add(anchor);
    if (provider.kind === "action") {
      const card = cards.get(provider.name);
      if (!card) throw new Error(`${provider.id} references unknown action ${provider.name}.`);
      const declaredOptions = new Set(card.options.map(option => option.name));
      const optionGroups = [
        provider.baseOptions ?? {},
        ...Object.values(provider.optionsByConstraint ?? {})
      ];
      for (const group of optionGroups) {
        for (const [name, value] of Object.entries(group)) {
          if (!declaredOptions.has(name)) {
            throw new Error(`${provider.id} references undeclared option ${name}.`);
          }
          if (typeof value !== "string" || value.length === 0) {
            throw new Error(`${provider.id}.${name} must be a JavaScript expression string.`);
          }
        }
      }
    } else if (
      provider.kind !== "runtime" ||
      typeof provider.signature !== "string" ||
      typeof provider.call !== "string" ||
      !provider.route.startsWith("/reference/")
    ) {
      throw new Error(`${provider.id} has an invalid runtime contract.`);
    } else if (
      !mainRuntimeImports.includes(provider.name) &&
      rendererImports[provider.name] === undefined
    ) {
      throw new Error(`${provider.id} lacks an authoring runtime mapping.`);
    }
  }
  const missing = taxonomy.constraints.filter(constraint =>
    constraint.unsupported === undefined && !anchored.has(constraint.id)
  );
  if (missing.length > 0) {
    throw new Error(`Supported constraints lack providers: ${missing.map(entry => entry.id).join(", ")}.`);
  }
  const invalidTerminal = taxonomy.constraints.filter(constraint =>
    (constraint.unsupported !== undefined) !== constraint.id.startsWith("unsupported.") ||
    (constraint.unsupported !== undefined && anchored.has(constraint.id))
  );
  if (invalidTerminal.length > 0) {
    throw new Error(
      `Terminal constraints must use unsupported.* IDs without providers: ${invalidTerminal.map(entry => entry.id).join(", ")}.`
    );
  }
  for (const name of authoringPrerequisiteNames) {
    if (!cards.has(name)) throw new Error(`Missing authoring prerequisite action card: ${name}.`);
  }
  for (const name of revisionActionNames) {
    if (!cards.has(name)) throw new Error(`Missing revision action card: ${name}.`);
  }
  return {
    cards: cards.size,
    constraints: constraints.size,
    providers: taxonomy.providers.length,
    supported: taxonomy.constraints.filter(entry => entry.unsupported === undefined).length,
    unsupported: taxonomy.constraints.filter(entry => entry.unsupported !== undefined).length
  };
}

export function searchGgaction(query) {
  if (typeof query !== "string" || query.trim().length === 0) {
    throw new TypeError("searchGgaction query must be a non-empty string.");
  }
  if (query.length > 500) {
    throw new RangeError("searchGgaction query must be at most 500 characters.");
  }
  // A request to take something away is said with a negation ("do not show
  // the legend"): the removal reads those words, and only a negation left
  // over needs an interpretation of its own.
  // A phrase of the taxonomy that a remove action owns ("remove labels from
  // bar") is planned by that action with its own options.
  const ownedRemoval = semanticMatchResult(normalize(query)).matched.some(constraint =>
    taxonomy.providers.some(provider => /^remove[A-Z]/.test(provider.name) && provider.anchors.includes(constraint.id)));
  const revisions = revisionRequests(query);
  if (!ownedRemoval && !hasUnresolvedNegation(revisions.residual)) {
    // A request that also names a chart to create is planned as creation alone.
    const packet = revisions.found.length > 0 ? taskPacket(query, false, revisions) : undefined;
    if (packet !== undefined) return packet;
  }
  return taskPacket(query, hasUnresolvedNegation(query));
}

function taskPacket(query, negation, revisions) {
  const revising = revisions !== undefined;
  // Do not partially close a negative request: even an otherwise positive
  // facade can introduce an excluded feature through its defaults.
  const planningQuery = negation ? "" : revising ? revisions.residual : query;
  const normalizedQuery = normalize(planningQuery);
  const exactNames = exactActionNames(planningQuery);
  const { matched, positions } = semanticMatchResult(normalizedQuery);
  for (const name of exactNames) {
    const [occurrence] = phraseOccurrences(normalizedQuery, normalize(name));
    if (occurrence) positions.set(`action.${name}`, occurrence.start);
  }
  const matchedIds = new Set([
    ...matched.map(constraint => constraint.id),
    ...exactNames.map(name => `action.${name}`)
  ]);
  const unsupported = matched
    .filter(constraint => constraint.unsupported !== undefined)
    .map(constraint => ({ constraint: constraint.id, reason: constraint.unsupported }));
  const unresolved = negation ? [unresolvedDecision(
    "request.negation",
    "Negation or exclusion requires explicit interpretation. No authoring steps are proposed; preserve the restriction when choosing action options."
  )] : [];
  const { blocked, unresolved: conflicts } = conflictResult(matched);
  unresolved.push(...conflicts);
  unresolved.push(...completeChartBoundaries(matchedIds, blocked));

  const supportedIds = new Set([...matchedIds].filter(id => {
    const constraint = constraints.get(id);
    return !blocked.has(id) && (constraint === undefined || constraint.unsupported === undefined);
  }));
  const providers = candidateProviders(supportedIds, exactNames);
  const { selected, uncovered } = selectProviders(supportedIds, providers);
  for (const constraint of uncovered) {
    unresolved.push(unresolvedDecision(
      constraint,
      "No current action or runtime operation covers this recognized constraint."
    ));
  }
  if (!revising) unresolved.push(...genericUnresolved(normalizedQuery, matchedIds, exactNames));
  if (!revising && matchedIds.size === 0 && unresolved.length === 0) {
    // The chart words this resolver knows are English words and action names:
    // a request in another script is told so, with the way that is read.
    unresolved.push(otherScript(query) ? unresolvedDecision(
      "query.language",
      "Chart words are read in English and as action names; restate the request in English (\"show the mean\") or name the action (\"editPlot aggregate mean\")."
    ) : unresolvedDecision(
      "query.intent",
      "No current ggaction constraint was recognized; use an exact action name or a supported chart task."
    ));
  }

  let ordered = closeRuntimeDependencies(adaptProviderDependencies(selected).sort((left, right) =>
    left.provider.order - right.provider.order ||
    providerRequestPosition(left, positions) - providerRequestPosition(right, positions) ||
    left.provider.id.localeCompare(right.provider.id)
  ));
  const requested = applyRequestedOptions(linkCreatedDataEditors(ordered), planningQuery, revising);
  ordered = requested.entries;
  unresolved.push(...requested.unresolved);
  if (revising) {
    if (ordered.some(entry => createsChartOwner(entry.provider.name))) return undefined;
    ordered = appendRevisions(ordered, revisions.calls);
    requested.appliedOptions.unshift(...revisions.appliedOptions);
    requested.unmatchedRequirements.push(...revisions.unmatchedRequirements);
    unresolved.push(...revisions.unresolved);
  }
  const unconsumed = negation ? [] : unconsumedRequirements(planningQuery, matched, exactNames, requested);
  if (unconsumed.length > 0) {
    requested.unmatchedRequirements.push(...unconsumed);
    unresolved.push(unresolvedDecision("request.unconsumed",
      "Part of the original request was not interpreted. Review unmatchedRequirements before claiming the requested chart is complete."));
  }
  const closure = runtimeClosureDecisions(ordered, revising);
  unsupported.push(...closure.unsupported);
  unresolved.push(...closure.unresolved);
  if (closure.unsupported.some(entry => entry.constraint === "unsupported.areaStrokeDash")) {
    ordered = ordered.filter(entry => entry.provider.name !== "encodeStrokeDash");
  }
  const planned = ordered.map((entry, index) => planEntry(entry, index + 1));
  // A plan too large for the packet is cut from its end, one step at a time,
  // and says where it was cut: the request is answered in part, never refused.
  let packet;
  for (let kept = planned.length; ; kept -= 1) {
    packet = compactPacket(planned.slice(0, kept), planned.length - kept);
    if (taskPacketBytes(packet) <= 6144 || kept === 0) break;
  }
  if (taskPacketBytes(packet) > 6144) throw new TaskPacketBudgetError(taskPacketBytes(packet));
  return packet;

  function compactPacket(entries, cut) {
    const budget = cut === 0 ? [] : [unresolvedDecision("packet.budget",
      `The plan was cut after step ${entries.length} to fit the packet; ask again for the remaining ${cut} step${cut === 1 ? "" : "s"}: ${
        planned.slice(entries.length).map(entry => entry.plan.name).join(", ")}`.slice(0, 240))];
    // The options a cut step stated are not part of the plan any more.
    const statedIn = options => cut === 0 ? options : options.filter(option => entries.some(entry => entry.plan.name === option.owner));
    return {
      schemaVersion: 5,
      packageVersion: cardsArtifact.packageVersion,
      query: query.trim(),
      matchedConstraints: [...matchedIds],
      actionPlan: entries.map(entry => entry.plan),
      exactCalls: entries.map(entry => entry.call),
      appliedOptions: statedIn(requested.appliedOptions),
      placeholderBindings: placeholderBindings(entries, statedIn(requested.appliedOptions), revising),
      unmatchedRequirements: negation
        ? (query.trim().length <= 180
            ? [query.trim()]
            : query.trim().match(/[\s\S]{1,176}/g).map((part, index) => `${index + 1}. ${part}`))
        : requested.unmatchedRequirements,
      authoring: authoringBlock(entries, revising),
      unsupported,
      unresolved: unique([...unresolved, ...budget].map(entry => JSON.stringify(entry))).map(JSON.parse).slice(-30),
      candidates: entries.slice(0, 3).map(entry => ({
        id: entry.plan.id,
        kind: entry.plan.kind,
        name: entry.plan.name,
        route: entry.plan.route
      }))
    };
  }
}

export function taskPacketBytes(packet) {
  return Buffer.byteLength(JSON.stringify(packet), "utf8");
}

validateResolverKnowledge();

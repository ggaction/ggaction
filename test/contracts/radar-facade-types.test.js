import { compileTypeScript } from "../support/typescript.js";
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../../", import.meta.url));

test("declares full-only long and explicit-wide Radar contracts", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "ggaction-radar-facade-types-"));
  try {
    const file = path.join(directory, "radar.mts");
    await writeFile(file, `
import type { ChartProgram } from ${JSON.stringify(path.join(root, "types/program.js"))};
import type { BasicChartProgram } from ${JSON.stringify(path.join(root, "types/basic.js"))};
declare const p: ChartProgram;
declare const basic: BasicChartProgram;
p.createRadarPlot({ category: "dimension", value: "score" });
p.createRadarPlot({ category: { field: "dimension", fieldType: "ordinal", scale: { type: "point" } }, value: { field: "score", scale: { type: "sqrt" } }, groupBy: ["series", "region"], order: ["speed", "quality", "cost"], color: "series", strokeDash: { field: "region" }, line: { closed: true } });
p.createRadarPlot({ wide: { fields: ["speed", "quality", "cost"] }, groupBy: "product" });
p.createRadarPlot({ wide: { fields: ["speed", "quality", "cost"], as: { key: "metric", value: "score" } }, order: ["quality", "cost", "speed"] });
p.editRadarPlot({ target: "radar", wide: { fields: ["quality", "speed", "cost"] } });
p.editRadarPlot({ wide: { fields: ["quality", "speed"] } });
p.createRadarPlot({ wide: { fields: ["speed", "quality", "cost"], summary: "mean", normalize: "minmax" }, groupBy: "class", color: "class" });
p.editRadarPlot({ wide: { fields: ["quality", "speed"], summary: "median", normalize: false } });
// @ts-expect-error Radar summaries are explicitly mean or median
p.createRadarPlot({ wide: { fields: ["speed", "quality", "cost"], summary: "sum" } });
// @ts-expect-error Radar does not silently choose an arbitrary normalization
p.editRadarPlot({ wide: { fields: ["quality", "speed"], normalize: "zscore" } });
// @ts-expect-error Wide Radar revision requires at least two fields
p.editRadarPlot({ wide: { fields: ["speed"] } });
// @ts-expect-error Aliases remain owned by the existing Radar
p.editRadarPlot({ wide: { fields: ["quality", "speed"], as: { key: "metric" } } });
// @ts-expect-error The Radar editor takes createRadarPlot's options, which have no x position
p.editRadarPlot({ x: "category" });
// @ts-expect-error Full only
basic.editRadarPlot({ wide: { fields: ["quality", "speed"] } });
// @ts-expect-error categorical theta axes use exact values instead of numeric tick counts
p.createRadarPlot({ category: "dimension", value: "score", guides: { axes: { theta: { ticksAndLabels: { count: 4 } } } } });
// @ts-expect-error categorical theta labels accept auto formatting only
p.createRadarPlot({ category: "dimension", value: "score", guides: { axes: { theta: { ticksAndLabels: { labels: { format: ".1f" } } } } } });
// @ts-expect-error categorical theta grids use exact values instead of numeric tick counts
p.createRadarPlot({ category: "dimension", value: "score", guides: { grid: { theta: { count: 4 } } } });
// @ts-expect-error Radar path legends cannot link order to the varying theta category
p.createRadarPlot({ category: "dimension", value: "score", guides: { legend: { order: { channel: "theta" } } } });
// @ts-expect-error long form requires value
p.createRadarPlot({ category: "dimension" });
// @ts-expect-error long and wide forms are exclusive
p.createRadarPlot({ category: "dimension", value: "score", wide: { fields: ["a", "b", "c"] } });
p.createRadarPlot({ wide: { fields: ["speed", "quality"] } });
p.createRadarPlot({ category: "dimension", value: "score", order: ["speed", "quality"] });
// @ts-expect-error Radar requires at least two wide fields, as its editor does
p.createRadarPlot({ wide: { fields: ["speed"] } });
// @ts-expect-error Radar order requires at least two categories
p.createRadarPlot({ category: "dimension", value: "score", order: ["speed"] });
// @ts-expect-error Radar category is categorical
p.createRadarPlot({ category: { field: "dimension", fieldType: "quantitative" }, value: "score" });
// @ts-expect-error Radar values are quantitative
p.createRadarPlot({ category: "dimension", value: { field: "score", fieldType: "nominal" } });
// @ts-expect-error Radar paths cannot be opened
p.createRadarPlot({ category: "dimension", value: "score", line: { closed: false } });
// @ts-expect-error Radar interpolation is currently linear only
p.createRadarPlot({ category: "dimension", value: "score", line: { curve: "basis" } });
// @ts-expect-error Full only
basic.createRadarPlot({ category: "dimension", value: "score" });
`);
    const result = compileTypeScript(["--noEmit", "--strict", "--skipLibCheck", "--target", "ES2022",
      "--module", "NodeNext", "--moduleResolution", "NodeNext", file
    ], { encoding: "utf8", cwd: root });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

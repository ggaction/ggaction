import type { ChartProgram } from "./program.js";
import type { BasicChartProgram } from "./basic.js";

export function serializeProgram(program: ChartProgram | BasicChartProgram): string;
/**
 * Loads an editable snapshot as a program of the full entry, also when a
 * `ggaction/basic` program saved it: the full entry has every Basic action.
 */
export function deserializeProgram(text: string): ChartProgram;
export interface SliceOptions {
  /** Longest intended synchronous slice in milliseconds, 1..1000 (default 40). */
  readonly sliceMs?: number;
  /** Aborting rejects with the signal's reason; no program is returned. */
  readonly signal?: AbortSignal;
}
/** Same result and errors as deserializeProgram, run in bounded host turns. */
export function loadProgramInSlices(text: string, options?: SliceOptions): Promise<ChartProgram>;
export function serializeGraphic(program: Pick<ChartProgram, "graphicSpec">): string;
export function deserializeGraphic(text: string): Readonly<Pick<ChartProgram, "graphicSpec">>;
/** One call a program was written with: its action and, when replayable, the options as written. */
export type RecordedCall =
  | { readonly action: string; readonly options: Readonly<Record<string, unknown>> }
  | { readonly action: string; readonly replayable: false; readonly summary: Readonly<Record<string, unknown>> };
/**
 * The calls the program was written with, in order. Calling each replayable
 * one on a new `chart()` draws the same chart (`sameChart`). A call whose
 * options were not plain data of bounded size (more than 4096 values, a
 * program, a function) is `replayable: false` with its bounded summary.
 */
export function recordedCalls(program: ChartProgram | BasicChartProgram): readonly RecordedCall[];

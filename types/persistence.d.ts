import type { ChartProgram } from "./program.js";
import type { BasicChartProgram } from "./basic.js";

/**
 * The text of a saved program. It is a string, and its type remembers the
 * entry of the program it was saved from, so loading what was just saved
 * returns a program of the same entry.
 */
export type ProgramSnapshot<P extends ChartProgram | BasicChartProgram = ChartProgram | BasicChartProgram> =
  string & { readonly __savedFrom?: P };
export function serializeProgram<P extends ChartProgram | BasicChartProgram>(program: P): ProgramSnapshot<P>;
/**
 * Loads an editable snapshot as a program of the entry that saved it: a
 * snapshot of a `ggaction/basic` program records `entry: "basic"` and loads
 * as a Basic program; any other loads as a program of the full entry.
 * `chart(program)` from `ggaction` continues a Basic program with every action.
 * A text whose origin the type does not know (a plain `string`) loads as
 * either.
 */
export function deserializeProgram<P extends ChartProgram | BasicChartProgram>(text: ProgramSnapshot<P>): P;
export function deserializeProgram(text: string): ChartProgram | BasicChartProgram;
export interface SliceOptions {
  /** Longest intended synchronous slice in milliseconds, 1..1000 (default 40). */
  readonly sliceMs?: number;
  /** Aborting rejects with the signal's reason; no program is returned. */
  readonly signal?: AbortSignal;
}
/** Same result and errors as deserializeProgram, run in bounded host turns. */
export function loadProgramInSlices<P extends ChartProgram | BasicChartProgram>(text: ProgramSnapshot<P>, options?: SliceOptions): Promise<P>;
export function loadProgramInSlices(text: string, options?: SliceOptions): Promise<ChartProgram | BasicChartProgram>;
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

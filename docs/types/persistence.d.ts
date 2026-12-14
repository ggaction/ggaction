import type { ChartProgram } from "./program.js";
import type { BasicChartProgram } from "./basic.js";

export function serializeProgram(program: ChartProgram | BasicChartProgram): string;
/**
 * Loads an editable snapshot. A snapshot of a `ggaction/basic` program (its
 * envelope has `entry: "basic"`) loads as a `BasicChartProgram`; name that type
 * to read it as one.
 */
export function deserializeProgram<P extends ChartProgram | BasicChartProgram = ChartProgram>(text: string): P;
export interface SliceOptions {
  /** Longest intended synchronous slice in milliseconds, 1..1000 (default 40). */
  readonly sliceMs?: number;
  /** Aborting rejects with the signal's reason; no program is returned. */
  readonly signal?: AbortSignal;
}
/** Same result and errors as deserializeProgram, run in bounded host turns. */
export function loadProgramInSlices<P extends ChartProgram | BasicChartProgram = ChartProgram>(text: string, options?: SliceOptions): Promise<P>;
export function serializeGraphic(program: Pick<ChartProgram, "graphicSpec">): string;
export function deserializeGraphic(text: string): Readonly<Pick<ChartProgram, "graphicSpec">>;

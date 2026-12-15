import type { BasicChartProgram } from "./basic.js";
import type { ErrorCode } from "./diagnostics.js";
import type { ChartProgram, DatasetSchema, PlotRecord, InputRowRef, StoredResourceKind, PartitionViewState, ProjectionParameters, ProjectionViewport } from "./program.js";
export type ProgramInput = ChartProgram | BasicChartProgram;
export interface ResourceRef { readonly kind: "data" | "mark" | "scale" | "coordinate" | "guide" | "canvas" | "composition" | StoredResourceKind; readonly id: string; readonly childPath?: readonly string[]; }
export interface InspectionTarget { readonly kind: "data" | "mark" | "scale" | "coordinate" | "guide" | StoredResourceKind; readonly id: string; readonly childPath?: readonly string[]; }
/** What an inspection finding is about: a refusal's code, or one of the findings inspection itself reports. */
export type InspectionCode = "authored-state-kept" | "canvas-grown" | "clipped-items" | "empty-mark" | "execution-failed" | "missing-input" |
  "orphan-style" | "preparation-required" | "resolved-target" | "unsupported-combination" | "unused-resource";
export interface Finding { readonly severity: "error" | "warning" | "info"; readonly code: ErrorCode | InspectionCode; readonly reason: string; readonly message: string; readonly resource?: ResourceRef; readonly optionPath?: string; /** Set on a failed execution: the innermost action that failed. */ readonly operation?: string; /** Set when the failure names the action or call to use instead. */ readonly use?: string; readonly candidates?: readonly string[]; }
export interface CheckResult { readonly name: string; readonly status: "not_run" | "passed" | "failed" | "not_applicable"; readonly evidencePaths: readonly string[]; readonly findings: readonly Finding[]; }
export interface ParameterDefinition { readonly path: string; readonly kind: "field" | "enum" | "number" | "string" | "boolean" | "range" | "array" | "object" | "resource"; readonly required: boolean; readonly active: boolean; readonly choices?: readonly (string | number | boolean | null)[]; readonly minimum?: number; readonly maximum?: number; readonly unit?: string; readonly fieldRole?: string; /** An option an ordinary request never states (a prepared hand-over, a dependents policy); given only when the call states it. */ readonly advanced?: true; /** For a plot editor: the value the target plot's request holds now. */ readonly current?: unknown; }
export interface ActionDescription { readonly version: 1; readonly action: string; readonly applicability: "supported" | "needs-input" | "incompatible" | "unsupported" | "unverified"; /** The card layer of a built-in action ("user-facing", "advanced", "primitive"), or "internal" for a step other actions take. */ readonly layer?: "user-facing" | "advanced" | "primitive" | "internal"; /** The advanced options the action also takes, by name; each is described when the call states it. */ readonly advancedOptions?: readonly string[]; readonly parameterDefinitions: readonly ParameterDefinition[]; readonly requirements: readonly { readonly reason: string; readonly optionPath?: string }[]; /** Static descriptions: the actions that change or remove what this action makes. */ readonly editableVia?: readonly string[]; readonly checks: readonly CheckResult[]; readonly findings: readonly Finding[]; }
/** One changed path inside a resource (`config.barAppearance.fill`, `semantic.domain`); `before`/`after` are absent where the path had no value. An array longer than 16 items is shown as `{ length }`. */
export interface ValueDifference { readonly path: string; readonly before?: unknown; readonly after?: unknown; }
export interface Change { readonly resource: ResourceRef; readonly operation: "add" | "remove" | "modify"; readonly effect: "data" | "binding" | "structure" | "scale" | "guide" | "style"; readonly roles: readonly string[];
  /** On `modify`: each changed path with its value before and after (a mark's drawn items only when nothing else changed). */
  readonly differences?: readonly ValueDifference[];
  /** Set when more than 24 paths changed and only the first 24 are listed. */
  readonly truncated?: true; }
export interface ProgramComparison { readonly version: 1; readonly equivalence: "equal" | "different" | "unknown"; readonly completeProgramComparison: boolean; readonly changes: readonly Change[]; readonly affected: readonly ResourceRef[]; readonly findings: readonly Finding[]; }
export interface PartitionInspection {
  readonly focusKey: string | null; readonly breadcrumbKeys: readonly string[]; readonly levels: number;
  readonly diagnostics: Readonly<{emptyHierarchy:boolean;emptyValue:boolean;emptyChildrenView:boolean}>;
  readonly recovery?: PartitionViewState["recovery"];
}
export interface PartitionNavigation {
  readonly key: string; readonly parent: string | null; readonly firstChild: string | null;
  readonly previousSibling: string | null; readonly nextSibling: string | null; readonly root: string | null;
}
export type AppearanceSource =
  | { readonly kind: "defaults" | "family"; readonly action?: string }
  | { readonly kind: "theme"; readonly owner: string; readonly name: "light" | "dark"; readonly token: keyof import("./program.js").ThemeTokens }
  | { readonly kind: "style"; readonly action?: string; readonly key?: string }
  | { readonly kind: "explicit"; readonly action: string; readonly channel?: string }
  | { readonly kind: "interaction"; readonly selection: string; readonly token?: "highlight"; readonly complement?: true }
  | { readonly kind: "unknown" };
export interface AppearanceProvenance {
  readonly owner: ResourceRef; readonly itemKey?: string; readonly component: string;
  readonly primitive?: number; readonly property: string; readonly value: unknown; readonly source: AppearanceSource;
}
export interface OwnerInspection { readonly appearance: readonly AppearanceProvenance[]; readonly partition?: PartitionInspection; readonly owner: ResourceRef; /** A mark that is part of a plot: the plot's id. */ readonly plot?: string; /** A mark: the action that revises it (its plot's editor for a part). */ readonly edit?: string; readonly grain: "item" | "series" | "composite" | "unknown"; readonly rawRows: number | null; readonly logicalDataItems: number | null; readonly drawablePrimitives: number | null; readonly visibleCandidates: number | null; readonly flags: readonly { readonly reason: "opacity-zero" | "zero-size" | "outside-clip" | "missing-skipped"; readonly count: number | null }[]; readonly bounds: Readonly<{x:number;y:number;width:number;height:number}> | null; readonly sourceRefs: readonly ResourceRef[]; readonly checks: readonly CheckResult[]; }
export interface ResponsiveLayoutInspection {
  readonly childPath: readonly string[];
  readonly policy: Readonly<{ minPlotSize: Readonly<{ width: number; height: number }> }>;
  readonly result: Readonly<{
    status: "satisfied"; reason: "converged"; iterations: number; change: number;
    requiredBounds: ResponsiveBounds;
    requiredPlotSize: Readonly<{ width: number; height: number }>;
    snapshot: Readonly<{ plot: ResponsiveBounds; occupied: ResponsiveBounds;
      lanes: readonly Readonly<{ id: string; bounds: ResponsiveBounds }>[] }>;
  }>;
  readonly labels: readonly Readonly<{ id: string;
    policy: Readonly<{ sequence: readonly ["wrap", "skip", "rotate"]; maxLines: number; skipStride: number; rotationCandidates: readonly number[] }>;
    result: Readonly<{ stage: "native" | "wrap" | "skip" | "rotate";
      reason: "native-fit" | "label-overlap" | "label-lines" | "label-size";
      indices: readonly number[]; rotation: number; maxWidth?: number; wrap?: "word" | "character" }>;
  }>[];
}
export interface ResponsiveBounds { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number; }
export interface ProgramInspection { readonly version: 1; readonly layouts?: readonly ResponsiveLayoutInspection[]; readonly views: readonly OwnerInspection[]; readonly calculations: readonly unknown[]; readonly checks: readonly CheckResult[]; readonly findings: readonly Finding[]; readonly coverage: Readonly<{partial:boolean;unsupported:readonly ResourceRef[]}>; }
export function getDatasetSchema(program: ProgramInput, options: {readonly data:string;readonly childPath?:readonly string[]}): Readonly<{data:string;/** A dataset a plot made: that plot's id. */owner?:string;/** The action that revises it (the plot's editor). */edit?:string;schema:DatasetSchema}>;
/**
 * Describe whether an action applies. The call is run on the immutable program (unless
 * `execute: false`), so `applicability` reports what the call would do and a failure carries
 * the error message, its reason and, when known, the action to `use`. With `execute: false`
 * only the static checks run, and a call that passes them is `unverified`, never `supported`.
 */
export function describeAction(program: ProgramInput, options: {readonly action:string;readonly target?:InspectionTarget;readonly options?:Readonly<Record<string,unknown>>;readonly execute?:boolean}): ActionDescription;
export function comparePrograms(before: ProgramInput, after: ProgramInput, options?: {readonly target?:InspectionTarget}): ProgramComparison;
export function inspectProgram(program: ProgramInput, options?: {readonly target?:InspectionTarget}): ProgramInspection;
/** What a program says and draws, without the identity it allocated (dataset lineage, generated row keys, the graphic IDs derived from them). */
export interface ProgramMeaning {
  readonly semanticSpec: unknown;
  readonly graphicSpec: unknown;
  readonly compositionSpec?: unknown;
  readonly children?: Readonly<Record<string, ProgramMeaning>>;
}
export function programMeaning(program: ProgramInput): ProgramMeaning;
/** True when two programs say and draw the same chart; allocated identity is ignored. */
export function sameChart(first: ProgramInput, second: ProgramInput): boolean;

export interface PlotCompositionChannel {
  readonly field?: string;
  readonly fields?: readonly string[];
  readonly fieldType: string;
  readonly scale: string;
  readonly data: string;
  readonly measurement: Readonly<{ unit: string; operations: readonly string[]; parameters?: Readonly<Record<string, unknown>> }>;
  readonly bin?: Readonly<Record<string, unknown>>;
  readonly temporalUnit?: string;
  /**
   * Where the channel's statistic is computed: in a dataset the chart made for
   * the plot (`owner: "chart"`, revised with `editPlot`) or in one the author
   * made (`owner: "user"`, revised with `editSummaryData({ target: data })`).
   */
  readonly summary?: Readonly<{ data: string; owner: "chart" | "user"; use: "editPlot" | "editSummaryData" }>;
}
/** The role words every plot answers to, each naming the field (or setting) that plays it. */
export interface PlotRoleFields {
  /** The discrete field the marks stand on. */
  readonly category?: string;
  /** The continuous field the marks run along, on the axis it runs along. */
  readonly x?: string;
  readonly y?: string;
  readonly value?: string;
  readonly aggregate?: unknown;
  /** The field that separates the marks into series. */
  readonly color?: string;
  readonly orientation?: "vertical" | "horizontal";
}
/** One plot as the program records it, with the calls that revise it. */
export interface PlotView {
  readonly id: string;
  /** The plot kind (`switchMark` `to` word) when the plot reads as one. */
  readonly kind?: string;
  readonly mark: string;
  /** Whether a complete-plot action recorded its request (`false` for a mark built with encoders). */
  readonly recorded: boolean;
  /** The create action the plot is built with now. */
  readonly action?: string;
  /** The request it was created with, every revision merged in: what the author decided. */
  readonly request?: PlotRecord["options"];
  readonly reencoded?: true;
  readonly roles: PlotRoleFields;
  /** Every mark the plot owns, by the role it plays; `of` names the part a part belongs to. */
  readonly parts: readonly Readonly<{ role: string; id: string; of?: string }>[];
  /** The dataset the author gave the plot. */
  readonly data: string;
  /** Datasets the chart derived for the plot (its own summary, fit, filter). */
  readonly ownedData: readonly string[];
  readonly scales: readonly string[];
  /** Legend kinds that describe the plot's marks. */
  readonly legends?: readonly string[];
  readonly graphics?: readonly string[];
  /** The calls that revise (`plot`), redraw as another kind (`switch`) and remove (`remove`) it, with `target: id`. */
  readonly edit: Readonly<{ plot?: string; switch?: "switchMark"; remove?: "removeMark" }>;
  /** The composed view the plot is drawn in, from the program `listPlots` was given: name it with `target: { childPath, id }`. */
  readonly childPath?: readonly string[];
}
/**
 * One resource of a program, by the id the author wrote, with the call that
 * edits it (`edit`), the call that removes it (`remove`), and the options
 * that name it in those calls (`address`; `removeOptions` when removal names
 * it otherwise). A part of a plot is addressed through its plot.
 */
export interface ResourceEntry {
  readonly kind: "plot" | "mark" | "data" | "scale" | "coordinate" | "guide" | StoredResourceKind;
  readonly id: string;
  readonly edit?: string;
  readonly remove?: string;
  readonly address: Readonly<Record<string, unknown>>;
  readonly removeOptions?: Readonly<Record<string, unknown>>;
  /** For a plot: the call that redraws it as another kind. */
  readonly switch?: "switchMark";
  /** For a plot: its kind (`switchMark` `to` word). */
  readonly plotKind?: string;
  readonly mark?: string;
  /** For a mark that is a part, and a legend: the plot it belongs to. */
  readonly plot?: string;
  readonly overlayOf?: string;
  /** For a dataset the chart derived for a plot: that plot. */
  readonly owner?: string;
  readonly source?: string;
  readonly type?: string;
  /** For a guide: `axis`, `grid`, `legend` or `title`. */
  readonly guide?: "axis" | "grid" | "legend" | "title";
  readonly scale?: string;
  readonly channel?: string;
  readonly title?: unknown;
  /** What still reads the resource: its removal is refused until nothing does. */
  readonly usedBy?: readonly string[];
  readonly childPath?: readonly string[];
}
export interface PlotComposition {
  readonly version: 1;
  readonly owner: string;
  readonly ownedMarks: readonly string[];
  readonly data: string;
  /** Datasets the chart derived for this plot. */
  readonly ownedData?: readonly string[];
  /** The plot as the program records it. */
  readonly plot?: PlotView;
  readonly coordinate?: Readonly<{ id: string; type: string }>;
  readonly mark: string;
  readonly channels: Readonly<Record<string, PlotCompositionChannel>>;
  readonly dimensions?: readonly PlotCompositionChannel[];
  readonly role?: string;
  readonly groupBy?: string | readonly string[];
}
/** The plots of a program (or of the view at `childPath`), in layer order, then those of the views it composes with their `childPath`. */
export function listPlots(program: ProgramInput, options?: { readonly childPath?: readonly string[] }): readonly PlotView[];
/** Every resource of a program (or of the view at `childPath`) with the calls that edit and remove it; composed views follow with their `childPath`. */
/** One built-in action as its card states it; `layer: "internal"` is a step the library's own actions take. */
export interface ActionListEntry { readonly name: string; readonly layer: "user-facing" | "advanced" | "primitive" | "internal"; readonly entryPoints: readonly string[]; readonly wraps: readonly string[]; readonly lifecycle?: string; readonly editableVia: readonly string[]; readonly advancedOptions: readonly string[]; }
/** Every built-in action with its layer, entries, wrapped actions, lifecycle, editors and advanced options. */
export function listActions(): readonly ActionListEntry[];
export function listResources(program: ProgramInput, options?: { readonly childPath?: readonly string[] }): readonly ResourceEntry[];
export function getPlotComposition(program: ProgramInput, options?: { readonly target?: string | { readonly childPath: readonly string[]; readonly id: string }; readonly childPath?: readonly string[] }): PlotComposition;

export interface MarkItemInspection {
  /** Original logical keys represented by this current geographic detail item. The hit key remains key. */
  readonly representationKeys?: readonly string[];
  readonly appearance: readonly AppearanceProvenance[];
  readonly visible?: boolean; readonly navigation?: PartitionNavigation;
  readonly key: string; readonly target: string; readonly markType: string; readonly grain: "item" | "stack";
  readonly fields: Readonly<Record<string, unknown>>; readonly channels: Readonly<Record<string, unknown>>;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly geometry: readonly {readonly type: string; readonly properties: Readonly<Record<string, unknown>>}[];
  readonly rows: readonly (InputRowRef & { readonly index: number })[];
  readonly bounds: Readonly<{left:number;top:number;right:number;bottom:number}> | null;
}
export function getMarkItems(program: ProgramInput, options?: {target?: string | {childPath?:readonly string[];id:string};grain?:"item"|"stack"}): readonly MarkItemInspection[];
export interface ExpressionFunctionDescriptor {
  readonly name: import("./program.js").ExpressionCall["name"];
  readonly min: number;
  readonly max: number;
  readonly inputs: readonly ("number" | "string" | "boolean" | "array")[];
  readonly output: "number" | "string" | "boolean" | "unknown";
  readonly options?: "angle" | "parse" | "part" | "floor";
  readonly lazy?: true;
}
export function getExpressionFunctions(options?: { readonly registry?: "standard@1" }): readonly ExpressionFunctionDescriptor[];

/** Immutable native view; Canvas-free resource programs report viewport:null. */
export interface ProjectionView {
  readonly projection: { readonly kind: "projection"; readonly id: string; readonly revision: number };
  readonly parameters: ProjectionParameters & { readonly scalePx: number; readonly translatePx: readonly [number, number] };
  readonly viewport: ProjectionViewport | null;
}
export function getProjectionView(program: ProgramInput, options?: { readonly target?: string; readonly childPath?: readonly string[] }): ProjectionView;

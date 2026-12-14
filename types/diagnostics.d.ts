export type ErrorCode = "invalid-option" | "invalid-value" | "missing-resource" |
  "ambiguous-resource" | "incompatible-resource" | "resource-in-use" |
  "resource-limit" | "unsupported-format" | "action-failed" | "duplicate-id" | "ambiguous-identity" | "cyclic-dependency" | "stale-result" | "prepared-data-required";

export interface ErrorDetails {
  readonly code: ErrorCode;
  readonly operation?: string;
  readonly optionPath?: string;
  readonly resourceId?: string;
  readonly ownerId?: string;
  readonly expected?: number | string;
  readonly dependencies?: readonly string[];
  readonly candidates?: readonly string[];
  readonly limit?: number;
  readonly actual?: number;
  /** The public action that was called when the error was raised. */
  readonly action?: string;
  /**
   * A stable, more specific cause within `code`, such as "role-missing" or
   * "guide-space". A plot edit that cannot carry an earlier decision reports
   * "<decision>-not-kept" ("encoding-not-kept", "mark-filter-not-kept",
   * "category-order-not-kept", "labels-not-kept", "selection-not-kept",
   * "overlay-not-kept", "statistic-not-kept", "legend-not-kept") and names the releasing action in `use`.
   * A resource a plot made for itself is changed through the plot: "chart-owned"
   * (a dataset) and "owned-mark" (a part) name the plot in `target` and its
   * editor in `use`.
   * A request the chart cannot take as it stands names what stands in the way:
   * "encoded-property" (a constant over a field encoding), "series-layout",
   * "selection-reference", "shared-scale", "data-order" (category order on a
   * plot that draws its rows in order), each with the next call in `use`.
   * Every other refusal of a built-in action has the reason of its family:
   * "unknown-option", "bad-option", "bad-value", "unsupported-request",
   * "step-required" (another call comes first, in `use` when one does it),
   * "ambiguous-target", "missing-resource", or the code itself.
   * "no-change" marks a request that restates the chart; like a removal with
   * nothing to remove ("missing-resource") or an edit that states nothing
   * ("invalid-option"), it is answered with the chart unchanged when it is the
   * called action's own refusal.
   */
  readonly reason?: string;
  /** The action to call instead of, or before, the rejected one. Only an action the program has. */
  readonly use?: string;
  /**
   * The resource the `use` call addresses, or the mark or plot the rejected call
   * addressed: pass it as that call's `target` (`source` for `reviseData`, `id`
   * for `removeData`).
   */
  readonly target?: string;
  /** The role a plot kind lacks ("along", "value" or "series") when `reason` is "role-missing". */
  readonly role?: string;
  /**
   * The statistic no group defines when `reason` is "statistic-undefined" (a
   * deviation or a confidence bound of one value, any statistic of no finite
   * value): the operation name, or the statistic object the request stated.
   * `candidates` lists statistics one value defines.
   */
  readonly statistic?: string | { readonly op: string; readonly [key: string]: unknown };
  /** The data field a refusal is about. */
  readonly field?: string;
  /** The row of the data a mark reads at which a value could not be read. */
  readonly row?: number;
  /** The encoding channel a rejected decision belongs to. */
  readonly channel?: string;
  /** The field a role or channel named: a column the data lacks, or a series a kind cannot draw. */
  readonly field?: string;
  /** The counts an ambiguous identity join measured (duplicate geometry and data keys). */
  readonly diagnostics?: Readonly<Record<string, number>>;
  /** How much larger the plot would have to be, in pixels, for the refused content to fit. */
  readonly plotShortfall?: { readonly width: number; readonly height: number };
  /** The space the refused content needs on each side of the plot, in pixels. */
  readonly requiredCanvas?: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
  /** How far the refused content reaches past each Canvas edge, in pixels. */
  readonly canvasOverflow?: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** True when a placement the author wrote (a legend `at` or `offset`, a negative title `offset`) is the cause, not the room: no margin or larger Canvas is made for it. */
  readonly requiresExplicitCanvas?: boolean;
  /** On a Canvas with exact `plot` dimensions: the whole-pixel plot that holds the refused content, for `editCanvas({ plot })`. */
  readonly requiredPlot?: { readonly width: number; readonly height: number };
  /** The Canvas size the refusal was measured against. */
  readonly canvas?: { readonly width: number; readonly height: number };
  /** The smallest plot the layout keeps. */
  readonly minPlotSize?: { readonly width: number; readonly height: number };
  /** The measured layout the refusal came from. */
  readonly measuredLayout?: string | { readonly status: string; readonly reason: string };
  /** The layout constraint that could not be satisfied. */
  readonly layout?: { readonly status: "unsatisfied"; readonly reason: string; readonly [key: string]: unknown };
}

export function getErrorDetails(error: unknown): ErrorDetails | undefined;

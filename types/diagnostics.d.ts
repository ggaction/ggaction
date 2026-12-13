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
   * "overlay-not-kept", "statistic-not-kept") and names the releasing action in `use`.
   */
  readonly reason?: string;
  /** The action to call instead of, or before, the rejected one. */
  readonly use?: string;
  /** The mark or plot the rejected call addressed. */
  readonly target?: string;
  /** The role a plot kind lacks ("along", "value" or "series") when `reason` is "role-missing". */
  readonly role?: string;
  /** The encoding channel a rejected decision belongs to. */
  readonly channel?: string;
}

export function getErrorDetails(error: unknown): ErrorDetails | undefined;

---
layout: default
title: Errors and Recovery
---

# Errors and Recovery

ggaction rejects ambiguous state, invalid options, incompatible resources, and
renderer allocation failures instead of guessing. Actions are immutable: when
an action throws, the input program remains usable. Async file renderers also
return rejected promises for validation or filesystem failures.

To choose the next call after a rejection, see the recovery table in
[Editing a Chart](./editing-charts.md#when-a-call-is-rejected).

## Error categories

| Category | Typical meaning | Response |
| --- | --- | --- |
| `TypeError` | Wrong value shape, unknown closed option, or invalid primitive type | Correct the caller contract before retrying |
| `RangeError` | A numeric value or output allocation is outside an accepted range | Reduce or clamp only according to product intent |
| `Error` | Missing/ambiguous resource, incompatible chart state, unsupported combination, or named lookup failure | Add an explicit ID or revise the authoring sequence |
| Rejected renderer promise | Invalid renderer options or filesystem/native output failure | Keep the program, inspect the environment, and retry output separately |

## Structured diagnostics

Import `getErrorDetails` from the browser-safe `ggaction/diagnostics` entry.
`getErrorDetails(error)` returns frozen metadata for classified ggaction failures
and `undefined` for an unrelated error or non-error value. Error classes and
identity are preserved, including extension errors that are already frozen.

The stable `code` values are `invalid-option`, `invalid-value`,
`missing-resource`, `ambiguous-resource`, `incompatible-resource`,
`resource-in-use`, `resource-limit`, `unsupported-format`, `action-failed`,
`duplicate-id`, `ambiguous-identity`, `cyclic-dependency`, `stale-result`, and
`prepared-data-required` (a parameter used by a URL source changed; use
`prepareDataUpdate` with a `parameter` request).
Shared input validation and named-resource selectors assign specific codes.
Wrapped actions attach `action-failed` to other errors without guessing their
category from English message text. Not every individual domain failure has a
more specific code yet. Standalone renderer errors carry details where their
option or resource-limit validator supplies them; native/filesystem failures
can return `undefined`.

Optional fields are `action`, `operation`, `reason`, `use`, `optionPath`, `resourceId`, `candidates`,
`limit`, `actual`, `ownerId`, `expected`, and `dependencies`. `action` is the action you called and `operation` identifies the innermost wrapped action that
observed the error (or an explicitly named renderer); they differ when a chart-level action fails inside one of its steps.
`reason` narrows the code (`duplicate-resource`, `duplicate-id`, `missing-resource`, `mark-type`, `encoded-property`, `discrete-axis`,
`selection-grain`, `composition`, `facet-header-space`, `guide-space`, `outside-domain`, `channel`, `field-unavailable`, `no-series`, `split-unavailable`), and `use` names the action to call instead when the library knows it: a
`createHorizontalGrid` that names another scale than the grid already follows reports `use: "editHorizontalGrid"`. `optionPath` identifies
the supplied key or the validator's named quantity. `candidates` lists resource
IDs. `ownerId` identifies a failed dependency owner; `dependencies` lists its
blocking resources. `expected` is a string or number describing the required
identity or revision. `actual` and `limit` are numeric measurements or bounds. For insufficient
facet header spacing, `optionPath: "gap"` reports the requested gap in `actual`
and the minimum header clearance in `limit`. Retry with that clearance and
validate again: other retained guides can require additional space. No row values or complete program
state are included. Use codes and available fields for recovery, and retain
the message for human diagnosis. Do not parse complete message text.

## Recover without losing the previous chart

```javascript
let current = buildChart(rows);

function applyRevision(revise) {
  try {
    const candidate = revise(current);
    render(candidate, context);
    current = candidate;
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

const result = applyRevision(program =>
  program.editCanvas({ width: 840, height: 480 })
);
```

Commit the candidate only after authoring and rendering succeed. This preserves the previous program reference on output failure; Canvas pixels can still be partially drawn. If atomic visual replacement is required, render to a separate surface and replace the visible output only after success. Preserve the
request, action name, explicit resource IDs, and package version in diagnostic
logs; do not log sensitive row contents by default.

## Common failures

- **Ambiguous dataset or mark:** provide the documented `data`, `target`,
  `scale`, or coordinate ID. The library does not invent numeric suffixes.
- **Missing field or incompatible field type:** inspect the input schema and
  choose the intended field; do not substitute the first numeric column.
- **Insufficient margin:** increase the appropriate Canvas margin or simplify
  the title/legend layout. CSS overflow does not fix graphic bounds.
- **Scale has no consumer:** attach the named scale to a compatible encoding.
- **Raster allocation rejected:** reduce logical size or `pixelRatio` before
  retrying Canvas or PNG output.
- **Unsupported static capability:** static renderers do not add tooltips,
  animation or event handling; use [`ggaction/live`](./api/live.md),
  [`ggaction/animation`](./api/animation.md) or
  [`ggaction/interaction`](./api/interaction.md) explicitly. Geographic maps use
  [Geometry and projections](./api/geometry.md). 3D charts and JPEG rendering are
  not supported.

## Diagnosis order

1. Reduce the failure to the shortest complete program with fixed rows.
2. Confirm the exact installed version and public TypeScript signature.
3. Identify the first throwing action; later immutable calls did not run.
4. Inspect the relevant semantic resource and explicit IDs, then the concrete
   `graphicSpec` only if materialization had already succeeded.
5. Test rendering independently from authoring when the program is complete.

## Related

[Troubleshooting](./troubleshooting.md) · [Versioning](./versioning.md) ·
[Action reference](./reference/actions.md) · [Supported features](./supported-features.md)

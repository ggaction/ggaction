---
layout: default
title: Repair missing observations
---

# Repair missing observations

Restore an omitted time key, impute its measure, and recompute a trailing window when new source observations arrive.

{% include chart-example.html id="repair-missing-observations" lead=true %}

## Prerequisites

Use the [Getting Started browser module setup](../getting-started.md), install the full
`ggaction` entry, and provide `<canvas id="chart"></canvas>`. This complete example
includes its data and imports.

Decision sequence: line chart → data transform actions → mark rebind.

## Complete program

<!-- workflow-program:start -->

```javascript
import { chart, hconcat } from "ggaction";
import { render } from "ggaction";

export function createMissingObservationsWorkflow() {
  const rows = [{ t: 1, value: 2 }, { t: 3, value: 6 }];
  function derive(program, source, suffix) {
    return program
      .createCompleteData({ id: `complete${suffix}`, source, key: "t", values: [1, 2, 3] })
      .createImputedData({ id: `imputed${suffix}`, source: `complete${suffix}`,
        fields: "value", sortBy: [{ field: "t" }], method: "linear" })
      .createWindowData({ id: `window${suffix}`, source: `imputed${suffix}`,
        sortBy: [{ field: "t" }], operations: [
          { op: "movingMean", field: "value", as: "mean", frame: { preceding: 1 } }
        ] });
  }
  const before = derive(chart()
    .createCanvas({ width: 420, height: 300, margin: 65 })
    .createData({ id: "raw", values: rows }), "raw", "Before")
    .createLinePlot({ id: "trend", data: "windowBefore", x: "t", y: "mean" });
  const after = derive(before.createData({ id: "replacement", values: [
    { t: 1, value: 4 }, { t: 3, value: 8 }
  ] }), "replacement", "After")
    .bindMarkData({ target: "trend", data: "windowAfter" });
  return hconcat({ programs: [
    before.createTitle({ text: "Before: moving means 2, 3, 5" }),
    after.createTitle({ text: "After: moving means 4, 5, 7" })
  ], gap: 20 });
}

const program = createMissingObservationsWorkflow();
render(program, document.querySelector("#chart").getContext("2d"));
```

<!-- workflow-program:end -->

## Expected result

The source has two rows: `(t=1,value=2)` and `(t=3,value=6)`. Complete produces three rows with a null at `t=2`; linear imputation produces `[2,4,6]`; a preceding-one-row mean produces `[2,3,5]`. Replacement values `[4,8]` produce `[4,6,8]`, then `[4,5,7]`. The first program and its original rows stay unchanged.

## Boundaries and failure behavior

Completion adds keys; imputation fills cells and does not add rows. Each observed group/key must be unique. Linear imputation uses position distance, not index distance. Source rows are immutable. To replace them, one appended call is enough: `before.reviseData({ values: [{ t: 1, value: 4 }, { t: 3, value: 8 }] })` replays completion, imputation, and the window, and the line shows the moving means 4, 5, 7 without a second derivation or a mark rebind. The explicit replacement, derivation, and mark binding shown here is for restructuring dependencies, when the new rows should flow through a different pipeline. To change a transform decision on the same source, use its focused editor with `dependents: "recompute"`.

`reviseData` needs the new rows to keep the fields the pipeline reads (`t` and `value` here); rows without them are rejected and the earlier program stays valid. The `margin: 65` in the program is optional. See [Data updates](../data-updates.md).

## Related

[Authoring conventions](../concepts/authoring-conventions.md) · [Data policies](../api/data/policies.md) ·
[Complete action reference](../reference/actions.md)

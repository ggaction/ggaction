import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// Plots name their scales their own way (an interval's mX/mY, an ECDF's
// mValue/mProbability). A channel name given as the scale id names the one
// scale the chart places that channel through, as editYScale does untargeted.

const rows = [{ g: "a", v: 1 }, { g: "a", v: 3 }, { g: "b", v: 2 }, { g: "b", v: 5 }];
const data = () => chart().createCanvas().createData({ id: "d", values: rows });

test("editScale reads a channel name as the plot's own scale on that channel", () => {
  const interval = data().createIntervalPlot({ id: "m", x: "g", y: "v" });
  assert.deepEqual(interval.editScale({ target: "y", domain: [0, 10] }).resolvedScales.mY.domain, [0, 10]);
  assert.deepEqual(interval.editScale({ id: "y", domain: [0, 10] }).resolvedScales.mY.domain,
    interval.editScale({ id: "mY", domain: [0, 10] }).resolvedScales.mY.domain);
  const ecdf = data().createECDFPlot({ id: "m", x: "v" });
  assert.deepEqual(ecdf.editScale({ id: "y", domain: [0, 2] }).resolvedScales.mProbability.domain, [0, 2]);
  // A name that is neither a scale nor a channel of one scale is refused with the ids.
  assert.throws(() => interval.editScale({ id: "zz", domain: [0, 1] }), error => getErrorDetails(error).candidates?.includes("mY"));
});

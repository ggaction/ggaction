---
layout: default
title: OHLC Plots
---

# OHLC Plots

Show each observation's open, high, low and close as one selectable item. A thin
line spans the low and high; a rectangle spans the open and close. These Full
entry actions use the same concrete graphics in Canvas, SVG, PNG and PDF.

{% include chart-example.html id="ohlc" %}

## Example with real data

<!-- showcase-program:ibm-candlesticks:start -->

{% include chart-example.html id="ibm-candlesticks" %}

`createIbmCandlesticks` builds this chart from real data. It receives the parsed JSON response in `data/showcase/ibm-daily.json` (Alpha Vantage demo endpoint).
Draw the returned program with `render` in a browser or `renderToPNG` in Node.

```javascript
import { chart, vconcat } from "ggaction";

// Alpha Vantage demo response: IBM daily open, high, low, close and volume.
export function createIbmCandlesticks(response) {
  const sessions = Object.entries(response["Time Series (Daily)"])
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-60)
    .map(([date, day]) => ({
      date,
      open: Number(day["1. open"]),
      high: Number(day["2. high"]),
      low: Number(day["3. low"]),
      close: Number(day["4. close"]),
      volume: Number(day["5. volume"]) / 1e6
    }));
  const ticks = sessions.filter((_, index) => index % 10 === 0).map(day => day.date);
  const x = { field: "date", fieldType: "ordinal" };
  const xAxis = { ticksAndLabels: { values: ticks }, title: false };

  const prices = chart()
    .createCanvas({ width: 960, height: 400, margin: { top: 80, right: 40, bottom: 40, left: 70 } })
    .createData({ id: "sessions", keyField: "date", values: sessions })
    .createOHLCPlot({
      x,
      low: "low",
      high: "high",
      open: "open",
      close: "close",
      yScale: { zero: false, nice: true },
      width: { band: 0.6 },
      body: { upFill: "#0d9488", downFill: "#e11d48", strokeWidth: 0 },
      stem: { stroke: "#475569", strokeWidth: 1 },
      guides: {
        axes: { x: xAxis, y: { title: { text: "Price (USD)" } } },
        legend: false,
        grid: { horizontal: true, vertical: false }
      }
    })
    .createTitle({
      text: "IBM daily prices, last 60 trading sessions",
      subtitle: "Teal: closed above the open · red: closed below the open"
    });

  const volume = chart()
    .createCanvas({ width: 960, height: 160, margin: { top: 10, right: 40, bottom: 50, left: 70 } })
    .createData({ id: "sessions", keyField: "date", values: sessions })
    .createBarPlot({
      x,
      y: { field: "volume", aggregate: "sum" },
      bar: { fill: "#94a3b8" },
      guides: {
        axes: { x: { ...xAxis, title: { text: "Trading session" } }, y: { title: { text: "Volume (M)" } } },
        legend: false
      }
    });

  return vconcat({ programs: [{ id: "prices", program: prices }, { id: "volume", program: volume }], gap: 0 });
}
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- showcase-program:ibm-candlesticks:end -->

## `createOHLCPlot`

**Chart authoring.**

```typescript
createOHLCPlot(options: TargetedOptions<CreateOHLCPlotOptions>): ChartProgram;
```

Pass `x`, `low`, `high`, `open` and `close` explicitly. The four price columns
must be finite and satisfy `low <= min(open, close) <= max(open, close) <= high`.
The default rejects invalid rows; `invalid: "omit-row"` removes an entire price
item from domains, graphics, labels and selection. It does not hide invalid X
or color values on otherwise valid rows.

X accepts a field string or `{ field, fieldType?, scale?, temporalUnit? }`.
Use `fieldType: "temporal"` for dates. `yScale` takes the ordinary quantitative
position scale options; the low and high share that one price scale. Default
scale IDs are `<id>-x` and `<id>-y`. The price scale defaults to `zero: false` and
`nice: false`. Overlays in one Cartesian frame must share one Y scale: pass the
existing X and Y scale IDs, for example `x: { field, scale: { id: "x" } }` and
`yScale: { id: "y" }`. Otherwise the action fails before changing the chart. Put
independent price measures in separate panels.

Options are `{ id?, data?, coordinate?, x, low, high, open, close, yScale?,
invalid?, doji?, width?, body?, stem?, labels?, color?, clip?, guides? }`.
The default ID is `ohlc`. Data and coordinate references must be explicit when
there is no current or unique eligible resource.

| Option | Behavior |
| --- | --- |
| `body` | `upFill`, `downFill`, `stroke`, `strokeWidth`, `opacity`, `outline`, `shadow` |
| `stem` | `stroke`, `strokeWidth`, `opacity`, `outline`, `shadow` |
| `width` | One of `{band}`, `{pixels}`, `{interval:{unit,insetStart?,insetEnd?}}`; uses the existing Bar width policy |
| `doji` | `"line"` (default) draws a horizontal body for equal open and close; `"none"` omits that body |
| `labels` | `false` (default), or `{content?,format?,fill?,fontFamily?,fontSize?,fontWeight?,offset?,outline?,shadow?}` |
| `color` | Field string or `{field,fieldType?,scale?,palette?}`; overrides body fill with an ordinary color scale. `color: false` restores up/down fills and removes the color legend |
| `clip` | `true` by default; clips to the plot viewport |
| `guides` | Ordinary axes/grid/legend options, or `false`; creation adds applicable guides unless `guides: false` |

Rising and falling fills default to green `#16a34a` and red `#dc2626`.
Both the body and stem use stroke `#334155`, width 1 and opacity 1. Fill accepts
ordinary structured paints. `outline:false` and `shadow:false` remove effects.
Prices and body heights are never inflated to make a flat observation visible.

Categorical X uses width `{band:.72}` by default; numeric and temporal X use
`{pixels:5}`. Band widths require categorical X; point scales use their step as the slot width. Temporal interval widths require
UTC interval starts and a scale domain covering every interval endpoint.

Labels show `close` by default; `open`, `low` and `high` are also available.
They use the ordinary Text formatter and font preparation, above the high-low
stem with an offset of 6 logical pixels. Label defaults are fill `#0f172a`,
`sans-serif`, size 12 and normal weight; after `labels: false`, `labels: {}`
restores close labels. Adjust the clip or label options when your chosen price
domain leaves insufficient space above the observations.

A plot may generate at most 10,000 graphics: each row draws a stem and a body,
plus a label when labels are enabled. That allows up to 5,000 rows, or 3,333 with
labels. Larger inputs fail before changing the chart.

## `editOHLCPlot`

**Chart authoring.**

```typescript
editOHLCPlot(options: TargetedOptions<EditOHLCPlotOptions>): ChartProgram;
```

Patch the fields, scales, appearance or label options of an existing plot.
A target can be a mark ID or an explicit scoped target in a composition.
Omitted values stay unchanged; null, undefined and an empty patch are errors.
Omitting `guides` during editing retains the existing guide presence.

Source revisions preserve typed row identities, even after reordering. Each
stem, body and label belongs to the same logical item for selection and hit
testing. Duplicate X labels stay separate rows; they are not aggregated.

Theme typography and muted stroke colors apply normally. Rising/falling colors
retain their price-direction meaning. Editable snapshots and graphic snapshots
support offline rendering without fetching the original prices.

See the [OHLC tutorial](../tutorials/ohlc.md) for a complete public call chain.

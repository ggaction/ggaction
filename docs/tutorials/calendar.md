---
layout: default
title: Place Observations on a Calendar
---

# Place Observations on a Calendar

A calendar makes each civil day a stable location. This example uses the 366 days
of 2024, then leaves every fifth observation absent. Blue cells have observations;
pale cells have none. Fixed paint makes missing-day placement easy to compare.

## Example with real data

<!-- showcase-program:us-births-calendar:start -->

{% include chart-example.html id="us-births-calendar" %}

`createUsBirthsCalendar` builds this chart from real data. It receives the rows of `data/showcase/us-births-2000-2014.csv` (FiveThirtyEight, CC BY 4.0) with numeric fields parsed.
Draw the returned program with `render` in a browser or `renderToPNG` in Node.

```javascript
import { chart } from "ggaction";

// FiveThirtyEight daily United States births, 2014 only.
export function createUsBirthsCalendar(births) {
  const days = births
    .filter(row => row.year === 2014)
    .map(row => ({
      date: `2014-${String(row.month).padStart(2, "0")}-${String(row.date_of_month).padStart(2, "0")}`,
      births: row.births
    }));

  return chart()
    .createCanvas({
      width: 960,
      height: 250,
      margin: { top: 80, right: 130, bottom: 20, left: 50 }
    })
    .createData({ id: "births", keyField: "date", values: days })
    .createCalendarLayout({
      id: "days",
      date: "date",
      value: "births",
      start: "2014-01-01",
      end: "2014-12-31",
      timeZone: "UTC",
      weekStartsOn: 1,
      aggregate: "sum",
      missing: "empty"
    })
    .createCalendarPlot({
      color: { type: "sequential", palette: "viridis" },
      labels: { week: false },
      monthBoundary: { stroke: "#475569", strokeWidth: 1 }
    })
    .createLegend({ target: "calendar", title: "Births per day" })
    .createTitle({
      text: "United States births in 2014",
      subtitle: "Weekends and holidays have far fewer births than weekdays"
    });
}
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- showcase-program:us-births-calendar:end -->

## A small worked example

{% include chart-example.html id="calendar" %}

The complete Full program names its time zone, date range, aggregate, week start
and missing-day policy before creating the plot.

<!-- snippet-context:start -->

> **Runnable complete example.** Import the Full ggaction package; this example declares its civil-day observations. This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const observations = Array.from({ length: 366 }, (_, index) => ({
  date: new Date(Date.UTC(2024, 0, index + 1)).toISOString().slice(0, 10),
  value: index % 10
})).filter((_, index) => index % 5 !== 0);

const program = chart()
  .createCanvas({
    "width": 1080,
    "height": 360,
    "margin": {
      "left": 40,
      "right": 40,
      "top": 80,
      "bottom": 40
    },
    "background": "#ffffff"
  })
  .createData({
    "id": "observations",
    "keyField": "date",
    "values": observations
  })
  .createCalendarLayout({
    "id": "days",
    "date": "date",
    "value": "value",
    "start": "2024-01-01",
    "end": "2024-12-31",
    "timeZone": "UTC",
    "weekStartsOn": 0,
    "aggregate": "sum",
    "missing": "empty"
  })
  .createCalendarPlot({
    "id": "calendar",
    "color": false,
    "cells": {
      "fill": "#2563eb",
      "emptyFill": "#e2e8f0"
    },
    "labels": {
      "week": false
    },
    "monthBoundary": {}
  })
  .createTitle({
    "text": "A leap year, one cell per civil day",
    "subtitle": "2024 contains 366 days. Pale cells have no recorded observation.",
    "align": "left",
    "alongOffset": 0,
    "offset": 2,
    "gap": 8,
    "titleStyle": {
      "color": "#0f172a",
      "fontSize": 20,
      "fontFamily": "sans-serif",
      "fontWeight": 600
    },
    "subtitleStyle": {
      "color": "#64748b",
      "fontSize": 12,
      "fontFamily": "sans-serif",
      "fontWeight": 400
    }
  });
```

The layout is a stored resource. Creating it does not draw anything;
createCalendarPlot materializes its cells, month boundaries and labels.
Use color options instead of color: false when the daily aggregate should
control fill, then add a legend explicitly.

Change weekStartsOn to 1 to put Monday in the first row. Dates and values stay
the same while their calendar positions change.

{% include chart-example.html id="calendar-monday" %}

With missing: "omit", unobserved dates have no cells. Their locations remain
empty, so later dates never shift into those gaps. This variant hides month
boundaries to emphasize the missing cells.

{% include chart-example.html id="calendar-omitted" %}

The [shared example source](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/calendar/program.js)
contains all three variants. Its program is shared by browser examples, renderer
pairs and generated images. See [Calendar plots](../api/calendar.md) for exact
options, selection, aggregation, edits and source revision behavior.

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.

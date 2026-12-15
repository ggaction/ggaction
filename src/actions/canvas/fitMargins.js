import { SIDES, measuredMargins, onGrid, probe } from "./fitProbe.js";

const UNITS_PER_PIXEL = 4;

const marginKey = margin => SIDES.map(side => margin[side]).join(",");

export function sameMargin(first, second) {
  return SIDES.every(side => first[side] === second[side]);
}

function unfittedEntry(side, answer) {
  return { side, message: answer.message, ...(answer.reason === undefined ? {} : { reason: answer.reason }) };
}

/**
 * The margins of a Canvas of a fixed size, fitted to what it draws.
 *
 * The fit is solved from measured extents, not searched for. It asks every
 * edge at its floor (`padding`) first, the least a fit can give; measured
 * layout holds its guides there. When the floor is refused, the margins
 * asked next are what the chart as it stands measures it needs
 * (`measuredMargins`), and a side a refusal says the guides run past is
 * grown by that much. The first probe that holds is measured once more
 * against the chart before it (which ink moves with the plot and which is
 * drawn at a place on the Canvas), and the margins that measurement names
 * are asked once: kept when they hold, and otherwise the ones that held
 * stand. So a fit takes two or three probes, whatever margins the Canvas
 * had. Only a refusal that measures nothing (two guides placed onto each
 * other) falls back to a search on the quarter-pixel grid, edge by edge.
 *
 * Returns `{ margin, program, iterations, issues, unfitted }`: `program` is
 * the probe laid out at `margin`, when one was.
 */
export function fitMargins(program, policy) {
  const current = program.materializationConfigs.canvas.margin;
  const floor = onGrid(policy.padding);
  const answers = new Map();
  let iterations = 0;
  const ask = margin => {
    const key = marginKey(margin);
    if (!answers.has(key)) {
      iterations += 1;
      answers.set(key, probe(program, margin));
    }
    return answers.get(key);
  };
  const settled = held => ({ ...held, iterations, issues: [], unfitted: [] });
  // A fit gives each edge no more than the margin it has (or the floor).
  const ceiling = side => Math.max(current[side], floor);
  const capped = margin => Object.fromEntries(SIDES.map(side => [side, Math.min(ceiling(side), margin[side])]));
  const standing = measuredMargins(program, floor);
  let candidate = Object.fromEntries(SIDES.map(side => [side, floor]));
  while (iterations < policy.iterationLimit) {
    const answer = ask(candidate);
    if (answer.ok) {
      const held = { margin: candidate, program: answer.program };
      // Measured layout keeps its guides inside the Canvas whatever its
      // margins: the margins asked are the least that hold.
      if (answer.program.materializationConfigs.canvas.responsive !== undefined) return settled(held);
      const refined = capped(measuredMargins(answer.program, floor, program));
      if (sameMargin(refined, candidate) || answers.has(marginKey(refined)) || iterations >= policy.iterationLimit) return settled(held);
      const again = ask(refined);
      return settled(again.ok ? { margin: refined, program: again.program } : held);
    }
    const over = answer.overflow ?? {};
    const next = capped(Object.fromEntries(SIDES.map(side => [side, Math.max(standing[side],
      over[side] > 0 ? onGrid(candidate[side] + over[side]) : candidate[side])])));
    // Nothing measured says which margins to ask next.
    if (answers.has(marginKey(next))) break;
    candidate = next;
  }
  if (iterations >= policy.iterationLimit) {
    return { margin: current, iterations, issues: [`margin fitting reached iterationLimit ${policy.iterationLimit}`], unfitted: [] };
  }
  const searched = searchMargins(program, current, policy, ask);
  return { ...searched, iterations };
}

// The fallback search: each edge in turn, from the floor up to the margin it
// has, on the quarter-pixel grid, jumping by the overflow a refused probe
// reports. An edge whose margin does not hold the guides exactly is left as
// it is and listed in `unfitted`.
function searchMargins(program, start, policy, ask) {
  let margin = { ...start }, laidOut;
  const issues = [], unfitted = [];
  for (const side of SIDES) {
    const result = minimizeSide(margin, side, policy, ask);
    margin = result.margin;
    laidOut = result.program ?? laidOut;
    issues.push(...result.issues);
    unfitted.push(...result.unfitted);
  }
  return { margin, program: laidOut, issues, unfitted };
}

function minimizeSide(margin, side, policy, ask) {
  const at = units => ({ ...margin, [side]: units / UNITS_PER_PIXEL });
  const floorUnits = Math.ceil(policy.padding * UNITS_PER_PIXEL);
  if (floorUnits > margin[side] * UNITS_PER_PIXEL) {
    const answer = ask(at(floorUnits));
    return answer.ok ? { margin: at(floorUnits), program: answer.program, issues: [], unfitted: [] }
      : { margin, issues: [`${side} padding: ${answer.message}`], unfitted: [] };
  }
  let low = floorUnits, high = Math.floor(margin[side] * UNITS_PER_PIXEL);
  if (low > high) return { margin, issues: [], unfitted: [] };
  const upper = ask(at(high));
  if (!upper.ok) return { margin, issues: [], unfitted: [unfittedEntry(side, upper)] };
  let steps = 0;
  if (low < high) {
    let asked = low;
    const answer = ask(at(asked));
    steps += 1;
    if (answer.ok) high = low;
    else {
      low = asked + 1;
      const over = answer.overflow?.[side];
      if (over > 0) {
        asked += Math.ceil(over * UNITS_PER_PIXEL);
        if (asked >= low && asked < high) {
          steps += 1;
          if (ask(at(asked)).ok) {
            high = asked;
            if (asked > low) {
              steps += 1;
              if (ask(at(asked - 1)).ok) high = asked - 1;
              else low = asked;
            }
          } else low = asked + 1;
        }
      }
    }
  }
  while (low < high && steps < policy.iterationLimit) {
    const middle = Math.floor((low + high) / 2);
    steps += 1;
    if (ask(at(middle)).ok) high = middle;
    else low = middle + 1;
  }
  return { margin: at(high), program: ask(at(high)).program, unfitted: [],
    issues: low === high ? [] : [`${side} fitting reached iterationLimit ${policy.iterationLimit}`] };
}

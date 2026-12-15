// What an authored axis title was written for: the title the axis inferred
// from the variable it showed when the author wrote the words. Recorded by
// the title action itself, so a later edit that changes what the axis shows,
// by whatever route (a plot edit, an encoding, a mark switch), leaves a title
// the inspection can name as written for another variable. Read-only state:
// it changes nothing drawn.

const RECORD = "keptAxisTitles";

/**
 * `program` with the authored title `text` of axis `axisId` recorded as
 * written for `writtenFor`. A record for the same words stays as it is: those
 * words were written for what the axis showed when they were first written.
 */
export function recordWrittenAxisTitle(program, axisId, channel, text, writtenFor) {
  const earlier = program.materializationConfigs[RECORD]?.[axisId];
  if (earlier?.text === text || typeof writtenFor !== "string") return program;
  return program._withMaterializationConfig([RECORD, axisId], { channel, text, writtenFor });
}

/** `program` without a written-for record for axis `axisId` (its title is inferred again). */
export function forgetWrittenAxisTitle(program, axisId) {
  if (program.materializationConfigs[RECORD]?.[axisId] === undefined) return program;
  return program._withoutMaterializationConfig([RECORD, axisId]);
}

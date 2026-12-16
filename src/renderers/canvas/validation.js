import { annotateError } from "../../core/diagnostics.js";

const POSITION_ENCODERS = { x: "encodeX", y: "encodeY" };

// A graphic with no position at all is a mark still waiting for one: a point
// mark keeps its items, with their appearance, while its positions are
// incomplete. Rendering it is refused with the encoder that supplies the
// position, instead of a bare graphic error.
function positionMissing(error, graphicId, property) {
  error.message += property === undefined
    ? " Its positions are incomplete: encode both before rendering " +
      "(encodeX and encodeY, or encodeTheta and encodeRadius on a polar mark)."
    : ` It has no ${property} position yet: encode one before rendering ` +
      `(${POSITION_ENCODERS[property]}, or encodeTheta and encodeRadius on a polar mark).`;
  // A path glyph keeps no x or y of its own, so which position is missing is
  // not in the graphic: the message names both pairs and `use` is left out.
  return annotateError(error, {
    code: "incompatible-resource",
    reason: "position-missing",
    resourceId: graphicId,
    ...(property === undefined ? {} : { optionPath: property, use: POSITION_ENCODERS[property] })
  });
}

export function requireFiniteProperty(properties, property, graphicId) {
  const value = properties[property];

  if (!Number.isFinite(value)) {
    const error = new Error(
      `Graphic "${graphicId}" requires a finite ${property} property.`
    );
    throw value === undefined && Object.hasOwn(POSITION_ENCODERS, property)
      ? positionMissing(error, graphicId, property) : error;
  }

  return value;
}

/** Concrete path commands; a point path still waiting for its positions says so. */
export function requirePathCommands(properties, graphicId) {
  const commands = properties.commands;
  if (!Array.isArray(commands)) {
    const error = new Error(`Graphic "${graphicId}" requires concrete path commands.`);
    throw commands === undefined ? positionMissing(error, graphicId) : error;
  }
  return commands;
}

export function requireStringProperty(properties, property, graphicId) {
  const value = properties[property];

  if (typeof value !== "string" || value.length === 0) {
    throw new Error(
      `Graphic "${graphicId}" requires a non-empty ${property} property.`
    );
  }

  return value;
}

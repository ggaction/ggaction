// A caller that edits the sibling labels itself, with options of their own,
// takes over the shared-sample pass the tick edit would otherwise run.
export function withDeferredAxisLabelSync(program, axisId, apply) {
  const result = apply(program._withContext({ deferAxisLabelSync: axisId }));
  const { deferAxisLabelSync: _deferred, ...context } = result.context;
  if (Object.hasOwn(program.context, "deferAxisLabelSync")) {
    context.deferAxisLabelSync = program.context.deferAxisLabelSync;
  }
  return result._clone({ context });
}

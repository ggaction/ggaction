// The user-facing call chain of a chart program, read from its trace: the
// example states its calls once, as a chain, and the gallery prints them.
export function traceCallChain(program) {
  return "chart()\n" + program.trace.children
    .map(node => `  .${node.op}(${node.args === undefined ? "" : JSON.stringify(node.args)})`)
    .join("\n") + ";";
}

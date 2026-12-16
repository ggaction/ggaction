// The words an author gives for an axis title are the title: `title: "Revenue"`
// says what `title: { text: "Revenue" }` says, on every action that takes an
// axis request.

export function axisWords(args) {
  return typeof args?.title === "string" ? { ...args, title: { text: args.title } } : args;
}

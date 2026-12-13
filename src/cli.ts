#!/usr/bin/env node
import { parseArgs } from "node:util";
import { compare, markdown } from "./report.js";
import { parse, read } from "./schema.js";

const help = `Usage: schema-notes --before FILE --after FILE [--format markdown|json]
       schema-notes --help
       schema-notes --version

Compare two local, single-file Prisma schemas (UTF-8, max 512 KiB each).
Markdown is the default. Review findings exit 0. Invalid inputs exit 2.`;
function main(args: string[]) {
  if (args.length === 1 && args[0] === "--help") return help;
  if (args.length === 1 && args[0] === "--version") return "0.1.0";
  const { values, tokens } = parseArgs({
    args,
    tokens: true,
    options: { before: { type: "string" }, after: { type: "string" }, format: { type: "string" } },
  });
  const { before, after, format = "markdown" } = values;
  if (
    !before ||
    !after ||
    !["markdown", "json"].includes(format) ||
    tokens.length !== Object.keys(values).length
  )
    throw Error();
  function load(path: string, flag: string) {
    error = `Cannot read ${flag}. Provide a readable local UTF-8 file up to 512 KiB.`;
    const source = read(path);
    error =
      "Cannot analyze " +
      flag +
      ". Check Prisma 6 syntax and provide one complete supported schema with models or enums.";
    return parse(source);
  }
  const a = load(before, "--before"),
    b = load(after, "--after");
  error = "Cannot compare these schemas. Check supported declarations.";
  const report = compare(a, b);
  return format === "json" ? JSON.stringify(report, null, 2) : markdown(report);
}
let error = "Invalid arguments. Run schema-notes --help for usage.";
try {
  console.log(main(process.argv.slice(2)));
} catch {
  console.error(error);
  process.exitCode = 2;
}

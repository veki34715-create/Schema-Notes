import type { Schema } from "./schema.js";

const messages = {
  MODEL_ADDED: "Model added.",
  MODEL_REMOVED: "Model removed.",
  FIELD_ADDED: "Field added.",
  FIELD_REMOVED: "Field removed.",
  FIELD_TYPE_CHANGED: "Field type changed.",
  FIELD_ARITY_CHANGED: "Field cardinality changed.",
  ENUM_VALUE_ADDED: "Enum value added.",
  ENUM_VALUE_REMOVED: "Enum value removed.",
};
type Subject =
  | { model: string; field?: string; before?: string; after?: string }
  | { enum: string; value: string };
type Finding = Subject & {
  code: keyof typeof messages;
  severity: "review" | "info";
  explanation: string;
  review?: string;
};
const scope =
  "Only model names, field names, types and cardinality, and enum values are compared. Relations, indexes, defaults, native types, mappings, constraints and stored data are not checked.";
function names(a: Iterable<string>, b: Iterable<string>) {
  return [...new Set([...a, ...b])].sort();
}
type Field = { type: string; arity: string };
function display(f: Field) {
  return f.type + (f.arity === "list" ? "[]" : f.arity === "optional" ? "?" : "");
}
export function compare(base: Schema, current: Schema) {
  const findings: Finding[] = [];
  function add(code: keyof typeof messages, subject: Subject, review?: string) {
    findings.push({
      ...subject,
      code,
      severity: review ? "review" : "info",
      explanation: messages[code],
      ...(review ? { review } : {}),
    });
  }
  for (const model of names(base.models.keys(), current.models.keys())) {
    const a = base.models.get(model),
      b = current.models.get(model);
    if (!a) {
      add("MODEL_ADDED", { model });
      continue;
    }
    if (!b) {
      add("MODEL_REMOVED", { model }, "Verify whether existing records must be retained.");
      continue;
    }
    for (const field of names(a.keys(), b.keys())) {
      const x = a.get(field),
        y = b.get(field);
      const subject = {
        model,
        field,
        ...(x && { before: display(x) }),
        ...(y && { after: display(y) }),
      };
      if (!x && y)
        add(
          "FIELD_ADDED",
          subject,
          y.arity === "required"
            ? "Check how existing records will receive a required value."
            : undefined,
        );
      else if (x && !y)
        add("FIELD_REMOVED", subject, "Verify whether existing values must be preserved.");
      else if (x && y) {
        if (x.type !== y.type)
          add(
            "FIELD_TYPE_CHANGED",
            subject,
            "Check whether existing values can be converted without loss.",
          );
        if (x.arity !== y.arity)
          add(
            "FIELD_ARITY_CHANGED",
            subject,
            x.arity === "optional" && y.arity === "required"
              ? "Check whether existing rows contain null values before applying the migration."
              : x.arity === "list" || y.arity === "list"
                ? "Check how the migration handles multiple values per record."
                : "Verify that readers handle missing values.",
          );
      }
    }
  }
  for (const key of names(base.enums.keys(), current.enums.keys())) {
    const a = base.enums.get(key) ?? new Set<string>(),
      b = current.enums.get(key) ?? new Set<string>();
    for (const value of names(a, b)) {
      if (!a.has(value))
        add("ENUM_VALUE_ADDED", { enum: key, value }, "Check that consumers handle the new value.");
      if (!b.has(value))
        add(
          "ENUM_VALUE_REMOVED",
          { enum: key, value },
          "Check for records that still use this value.",
        );
    }
  }
  return { version: 1, findings, scope };
}

export function markdown(report: ReturnType<typeof compare>) {
  const lines = ["## Schema Notes", ""];
  if (!report.findings.length) lines.push("No changes detected within scope.", "");
  for (const item of report.findings) {
    const label =
      "enum" in item
        ? `${item.enum}.${item.value}`
        : [item.model, item.field].filter(Boolean).join(".");
    const detail =
      "field" in item ? `: ${[item.before, item.after].filter(Boolean).join(" → ")}` : "";
    lines.push(
      `- **${item.severity}** \`${label}${detail}\` — ${item.explanation} (\`${item.code}\`)`,
    );
    if (item.review) lines.push(`  - Review: ${item.review}`);
  }
  return [...lines, "", report.scope].join("\n");
}

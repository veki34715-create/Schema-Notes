import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compare, markdown } from "../dist/report.js";
import { limit, parse } from "../dist/schema.js";

const model = (fields = "", name = "User") => `model ${name} {
 id Int @id
 ${fields}
}`;
const status = (values) => `enum Status {\n${values.join("\n")}\n}`;
const diff = (a, b) => compare(parse(a), parse(b));
const codes = (a, b) => diff(a, b).findings.map((f) => f.code);

test("model and field renames use independent additions and removals", () => {
  assert.deepEqual(codes(model("", "Old"), model()), ["MODEL_REMOVED", "MODEL_ADDED"]);
  assert.deepEqual(codes(model("name String"), model("alias String")), [
    "FIELD_ADDED",
    "FIELD_REMOVED",
  ]);
  assert.match(diff(model(), model("name String")).findings[0].review, /existing/);
});
test("type and arity can change independently or together", () => {
  assert.deepEqual(codes(model("n Int"), model("n String")), ["FIELD_TYPE_CHANGED"]);
  for (const a of ["", "?", "[]"])
    for (const b of ["", "?", "[]"]) {
      const db = 'datasource db {\n provider = "postgresql"\n url = env("DEMO_ONLY")\n}\n';
      const changes = diff(db + model(`n Int${a}`), db + model(`n String${b}`)).findings;
      assert.equal(changes.length, a === b ? 1 : 2);
      assert.equal(changes[0].before, `Int${a}`);
      assert.equal(changes[0].after, `String${b}`);
      if (a !== b) assert.equal(changes[1].code, "FIELD_ARITY_CHANGED");
      for (const item of changes) assert.ok(item.review && item.severity === "review");
    }
});
test("enum values including whole enum removal", () => {
  assert.deepEqual(codes(status(["A", "B"]), status(["B", "C"])), [
    "ENUM_VALUE_REMOVED",
    "ENUM_VALUE_ADDED",
  ]);
  assert.deepEqual(codes(`${model()}\n${status(["A"])}`, model()), ["ENUM_VALUE_REMOVED"]);
});
test("formatting, comments, order and attribute details never enter reports", () => {
  const a = `${model("name String")}\n${status(["A", "B"])}`;
  const b = `${status(["B", "A"])}\n/// <svg> FAKE_SECRET @ignore\nmodel User {\n name   String @default("FAKE_SECRET") // hi\n id Int @id\n}\n`;
  assert.deepEqual(diff(a, b).findings, []);
  const first = diff(model(), a),
    second = diff(model(), b);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(markdown(first), markdown(second));
  assert.doesNotMatch(markdown(second) + JSON.stringify(second), /FAKE_SECRET|svg/);
});
test("invalid and unsupported syntax fails closed", () => {
  for (const bad of [
    "",
    "noise",
    model("x Missing"),
    model("x String @ignore"),
    model("@@ignore"),
    model('x Unsupported("point")?'),
    "view V {\n id Int @unique\n}",
    model("x String\n x Int"),
  ])
    assert.throws(() => parse(bad));
});
test("CLI bounds files and sanitizes argument, file and parser errors", (t) => {
  const root = mkdtempSync(join(tmpdir(), "notes test "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "FAKE_SECRET file");
  const args = ["--before", file, "--after", file];
  function check(argv, expected = 2) {
    const r = spawnSync(process.execPath, ["dist/cli.js", ...argv], { encoding: "utf8" });
    assert.equal(r.status, expected, r.stderr);
    assert.doesNotMatch(r.stdout + r.stderr, /FAKE_SECRET|postgresql:|<script>/);
    if (expected === 2) {
      assert.equal(r.stdout, "");
      assert.match(r.stderr, /--help|--before|--after/);
    }
  }
  check(args);
  for (const input of [
    Buffer.from([255]),
    model().padEnd(limit + 1),
    "FAKE_SECRET <script>",
    model("x String @ignore"),
  ]) {
    writeFileSync(file, input);
    check(args);
  }
  writeFileSync(file, model().padEnd(limit));
  check(args, 0);
  for (const bad of [
    [],
    ["--help", "--version"],
    ["--before"],
    [...args, "--FAKE_SECRET"],
    [...args, "--format", "html"],
    [...args, "--after", file],
    [...args, "extra"],
  ])
    check(bad);
});

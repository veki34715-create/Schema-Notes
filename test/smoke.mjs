import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "schema notes consumer "));
const fixture = "examples/mini-prisma-project";
function npm(cwd, args, status = 0) {
  const r = spawnSync(process.execPath, [process.env.npm_execpath, "--silent", ...args], {
    cwd,
    encoding: "utf8",
  });
  assert.doesNotMatch(r.stdout + r.stderr, /FAKE_PASSWORD_ONLY|postgresql:|<script>/);
  assert.equal(r.status, status, r.stderr || r.stdout);
  if (status === 0) assert.equal(r.stderr, "");
  else {
    assert.equal(r.stdout, "");
    assert.match(r.stderr, /Cannot analyze --after/);
  }
  return r.stdout.replaceAll("\r\n", "\n").trimEnd();
}
try {
  const packed = JSON.parse(npm(process.cwd(), ["pack", "--json", "--pack-destination", root]));
  const pack = Array.isArray(packed) ? packed[0] : packed["schema-notes"];
  const expected = [
    "LICENSE",
    "README.md",
    "package.json",
    "dist/cli.js",
    "dist/schema.js",
    "dist/report.js",
  ];
  assert.deepEqual(pack.files.map((f) => f.path).sort(), expected.sort());
  console.log("Packed:", expected.join(", "));
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "consumer", private: true, scripts: { notes: "schema-notes" } }),
  );
  npm(root, [
    "install",
    "--omit=dev",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    `./${pack.filename}`,
  ]);
  const installed = join(root, "node_modules/schema-notes");
  assert.ok(!lstatSync(installed).isSymbolicLink());
  for (const path of expected)
    assert.doesNotMatch(
      readFileSync(join(installed, path), "utf8"),
      /FAKE_PASSWORD_ONLY|postgresql:\/\//,
    );
  cpSync(fixture, join(root, "demo files"), { recursive: true });
  const run = (args, status) => npm(root, ["run", "notes", "--", ...args], status);
  const base = "demo files/base.prisma";
  const args = ["--before", base, "--after", "demo files/current.prisma"];
  const sample = (ext) =>
    readFileSync(join(root, `demo files/report.${ext}`), "utf8")
      .replaceAll("\r\n", "\n")
      .trimEnd();
  const md = run(args);
  assert.equal(md, sample("md"));
  assert.equal(run([...args, "--format", "markdown"]), md);
  for (const label of [
    "User.email: String? → String",
    "User.phone: String?",
    "OrderStatus.CANCELLED",
  ])
    assert.ok(md.includes(label));
  const raw = run([...args, "--format", "json"]);
  assert.equal(raw, sample("json"));
  const report = JSON.parse(raw);
  assert.equal(report.version, 1);
  assert.ok(report.scope);
  assert.deepEqual(
    report.findings.map((f) => [f.code, f.severity, f.model ?? f.enum, f.field ?? f.value]),
    [
      ["FIELD_ARITY_CHANGED", "review", "User", "email"],
      ["FIELD_ADDED", "info", "User", "phone"],
      ["ENUM_VALUE_REMOVED", "review", "OrderStatus", "CANCELLED"],
    ],
  );
  assert.equal(report.findings[0].before, "String?");
  assert.equal(report.findings[0].after, "String");
  assert.equal(report.findings[1].after, "String?");
  for (const f of report.findings) {
    assert.ok(f.explanation);
    if (f.severity === "review") assert.ok(f.review);
  }
  const same = ["--before", base, "--after", base];
  assert.deepEqual(JSON.parse(run([...same, "--format", "json"])).findings, []);
  assert.match(run(same), /No changes detected within scope/);
  writeFileSync(
    join(root, "bad.prisma"),
    `${readFileSync(join(root, base), "utf8")}\n<script> FAKE_PASSWORD_ONLY`,
  );
  run(["--before", base, "--after", "bad.prisma", "--format", "json"], 2);
  assert.match(run(["--help"]), /Usage: schema-notes/);
  assert.equal(run(["--version"]), "0.1.0");
  console.log(
    "Installed CLI passed: Markdown, JSON, three findings, identical files, sanitized exit 2, help and version.",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}

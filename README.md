# Schema Notes

A Prisma diff can show that a question mark disappeared. Reviewers still need to decide what to check before merging.

| Field | Before | After |
| --- | --- | --- |
| `User.email` | `String?` | `String` |

> **Review** — Check whether existing rows contain null values before applying the migration.

Schema Notes turns two local Prisma schemas into Markdown for a pull request or deterministic JSON for tooling. It never connects to a database, executes SQL, runs migrations, loads environment files, calls AI services, sends telemetry or writes to the inputs. A report cannot certify migration safety.

## Try it from a fresh clone

Use Node.js 22+ and npm. The following commands build the CLI and compare the included [mini project](examples/mini-prisma-project). No database, credentials or Prisma installation are needed.

```sh
git clone https://github.com/veki34715-create/Schema-Notes.git
cd Schema-Notes
npm ci
npm run build
node dist/cli.js --before examples/mini-prisma-project/base.prisma --after examples/mini-prisma-project/current.prisma
node dist/cli.js --before examples/mini-prisma-project/base.prisma --after examples/mini-prisma-project/current.prisma --format json
```

The example links users to orders. It makes `User.email` required, adds optional `User.phone` and removes `OrderStatus.CANCELLED`. Compare the [Markdown](examples/mini-prisma-project/report.md) and [JSON](examples/mini-prisma-project/report.json) samples. Run `npm run smoke` after building to install and exercise the real tarball in a temporary project.

## Command

The package exposes the `schema-notes` executable. To try that command from the clone after building, use `npm pack` and install the resulting local `schema-notes-0.1.0.tgz` in a separate project with `npm install --save-dev "/path/to/schema-notes-0.1.0.tgz"`. Run the following in an npm script or use `node dist/cli.js` in the clone.

```sh
schema-notes --before ./base.prisma --after ./current.prisma
schema-notes --before ./base.prisma --after ./current.prisma --format markdown
schema-notes --before "old schema.prisma" --after "new schema.prisma" --format json
schema-notes --help
schema-notes --version
```

Both paths are required for comparisons. Markdown is the default. Git, a shell script and Docker are unnecessary at runtime.

| Exit | Meaning |
| --- | --- |
| 0 | Report generated, including reports with review findings, or help/version printed |
| 2 | Invalid arguments, unreadable file or unreliable comparison. A sanitized diagnostic goes to stderr. |

## Reading a report

JSON stdout contains one object with integer `version` (currently 1), a `findings` array and a `scope` string. Every finding has a stable `code`, an `explanation` and a `severity` of `info` or `review`. Review findings include a concrete `review` prompt. Severity indicates where to look and makes no prediction about actual data.

| Codes | Subject |
| --- | --- |
| `MODEL_ADDED`, `MODEL_REMOVED` | `model` |
| `FIELD_ADDED`, `FIELD_REMOVED` | `model`, `field`, applicable `before` or `after` type |
| `FIELD_TYPE_CHANGED`, `FIELD_ARITY_CHANGED` | `model`, `field`, both `before` and `after` types |
| `ENUM_VALUE_ADDED`, `ENUM_VALUE_REMOVED` | `enum`, `value` |

Types carry Prisma suffixes (`?` optional, `[]` list, no suffix required). Models and their fields sort by identifier, followed by enums and their values. Type changes precede cardinality changes when both occur. New and removed models get one finding each. New and removed enums produce one finding per value. Apparent renames appear as removal plus addition. Formatting, comments and declaration order have no effect.

## Boundaries

- Supply two complete, single-file UTF-8 schemas up to 512 KiB each. Each needs at least one model or enum. The pinned [Prisma schema WASM parser](https://www.npmjs.com/package/@prisma/prisma-schema-wasm) from Prisma 6.19 validates the schema and supplies a data model. Use Prisma 6 syntax and a compatible datasource declaration for provider-specific features such as scalar lists. Newer syntax may fail validation.
- Views, composite types, ignored declarations and `Unsupported(...)` fields are rejected. Multi-file projects cannot be resolved. A valid fragment may be indistinguishable from a complete file.
- Relation fields are compared by name, type and cardinality only. Relation semantics, indexes, defaults, native types, mapped names, constraints, generators and datasource changes are outside the comparison. The parser can reject invalid attributes even when their differences are ignored.
- Reports expose schema identifiers and types. Only plain identifiers are rendered inside Markdown code spans. Comments, attribute arguments, connection strings and raw parser errors are excluded. Review identifiers before sharing.
- [Prisma Migrate diff](https://www.prisma.io/docs/cli/v7/migrate/diff) compares database schema sources and can generate SQL. This CLI focuses on reviewer questions from local declarations. The separate [Schema Notes CSV app](https://github.com/KAVISHTOLANI/schema-notes) builds data dictionaries.

## GitHub Actions

Copy [schema-review.yml](examples/schema-review.yml) into a consumer repository's `.github/workflows/` after the v0.1.0 tag is available. The example reads the event's base and head commit blobs directly from full Git history, assuming both track `prisma/schema.prisma`. Adjust both paths if needed. Missing blobs fail the job. The workflow builds the tagged tool separately, executes no project scripts and appends Markdown to the job summary. Very large reports may exceed GitHub summary limits.

See [contributing](CONTRIBUTING.md), [security reporting](SECURITY.md), [changes](CHANGELOG.md) and the [MIT license](LICENSE).

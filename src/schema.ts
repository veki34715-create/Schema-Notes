import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
import prisma from "@prisma/prisma-schema-wasm";

export const limit = 512 * 1024;
export function read(path: string) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw Error();
    const bytes = Buffer.alloc(limit + 1);
    let n = 0;
    while (n <= limit) {
      const count = readSync(fd, bytes, n, bytes.length - n, null);
      if (!count) break;
      n += count;
    }
    if (n > limit) throw Error();
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, n));
  } finally {
    closeSync(fd);
  }
}

interface Datamodel {
  models: {
    name: string;
    fields: { name: string; type: string; isList: boolean; isRequired: boolean; kind: string }[];
  }[];
  enums: { name: string; values: { name: string }[] }[];
  types: unknown[];
}

function identifier(name: string) {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw Error();
  return name;
}

export function parse(source: string) {
  // Prisma's client projection can omit ignored and unsupported declarations.
  // Mask strings and comments before checking for constructs lost in projection.
  const code = source.replace(/"(?:[^"\\\r\n]|\\.)*"|\/\/[^\r\n]*/g, " ");
  if (/@\s*ignore\b|\bUnsupported\s*\(|\bview\s+\w+\s*\{/.test(code)) throw Error();
  const params = JSON.stringify({ prismaSchema: source });
  const data: Datamodel = JSON.parse(prisma.get_datamodel(params));
  if (data.types.length || !(data.models.length + data.enums.length)) throw Error();
  const models = new Map(
    data.models.map((model) => {
      const fields = new Map(
        model.fields.map((field) => {
          if (!["scalar", "enum", "object"].includes(field.kind)) throw Error();
          const arity = field.isList ? "list" : field.isRequired ? "required" : "optional";
          return [identifier(field.name), { type: identifier(field.type), arity }] as const;
        }),
      );
      return [identifier(model.name), fields] as const;
    }),
  );
  const enums = new Map(
    data.enums.map(
      (e) => [identifier(e.name), new Set(e.values.map((v) => identifier(v.name)))] as const,
    ),
  );
  return { models, enums };
}
export type Schema = ReturnType<typeof parse>;

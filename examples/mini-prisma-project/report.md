## Schema Notes

- **review** `User.email: String? → String` — Field cardinality changed. (`FIELD_ARITY_CHANGED`)
  - Review: Check whether existing rows contain null values before applying the migration.
- **info** `User.phone: String?` — Field added. (`FIELD_ADDED`)
- **review** `OrderStatus.CANCELLED` — Enum value removed. (`ENUM_VALUE_REMOVED`)
  - Review: Check for records that still use this value.

Only model names, field names, types and cardinality, and enum values are compared. Relations, indexes, defaults, native types, mappings, constraints and stored data are not checked.

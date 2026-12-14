# TableOrderingColumn and TableOrderingFunctions

**Canonical URL:** two code systems:

- `http://helsenorge.no/fhir/CodeSystem/TableOrderingColumn`: the column to sort on;
- `http://helsenorge.no/fhir/CodeSystem/TableOrderingFunctions`: the direction.

In refero's code the first is the constant `TableOrderingColum`.

**Status and since:** not published as CodeSystems; this page defines them for [gtable](itemControl-gtable.md). Read this way from 26.2.0.
The legacy tables (`table`, `table-hn2`) read the same systems differently; that is not defined here.

**Context:** `Questionnaire.item.code` of a group with itemControl `gtable`.

**Cardinality:** 0..1 coding of each system. If there are several, refero uses the first.

**Value:**

| System                   | `code`                                                             | `display` |
| ------------------------ | ------------------------------------------------------------------ | --------- |
| `TableOrderingColumn`    | the `linkId` of a child of the group                               | Not read. |
| `TableOrderingFunctions` | `ASC`, `ASCENDING`, `DESC` or `DESCENDING`, in upper or lower case | Not read. |

**Applies only when** the table is read-only (see [gtable](itemControl-gtable.md)). On a table the person fills in, the codes are not read
and the column headers cannot be clicked to sort.

## Summary

The codes set the order the rows of a read-only gtable are shown in. Without them the rows keep the order of the response. The person can
sort by clicking a column header. Sorting changes only what is shown; the response keeps its order.

## Processing

1. Take the first coding with each system. The system must match exactly.
2. The column code is valid when it is the `linkId` of a column that is shown and is not a `group` child.
3. Choose the default sort:
   - a valid column: sort on it, in the direction from the code, or ascending without one;
   - no valid column, but a direction: sort on the first column that can be sorted on, in that direction;
   - neither: no sorting.
4. The value of a row is the first answer, in order, that gives a value, of the column's question anywhere in that occurrence:

   | Answer          | Value                           |
   | --------------- | ------------------------------- |
   | `valueString`   | the text                        |
   | `valueDate`     | the text                        |
   | `valueDateTime` | the text                        |
   | `valueTime`     | the text                        |
   | `valueInteger`  | the number as text              |
   | `valueDecimal`  | the number as text              |
   | `valueQuantity` | `value` as text                 |
   | `valueCoding`   | `display`, or `code` without it |
   | `valueBoolean`  | `1` for true, `0` for false     |
   | other           | no value                        |

   A row without a value has the empty value.

5. Compare two values:
   1. Empty values come last when ascending and first when descending.
   2. Two values that both start with a date (`YYYY-MM-DD`) are compared as points in time.
   3. Two times (`h:mm`, `hh:mm` or `hh:mm:ss`) are compared as times of day.
   4. Two numbers (`[-+]digits[.digits]`) are compared as numbers.
   5. Anything else is compared as text, without regard to case or accents, with digit runs as numbers (JavaScript `localeCompare` with
      `numeric` and `sensitivity: 'base'`, in the browser's language).
   6. Rows with equal values keep the order of the response.
6. **Clicking a header:** sorts on that column, ascending. Clicking the column already sorted on turns the direction. A `group` column
   cannot be sorted on.

## Result per item type

The value of each answer type is in step 4. A column of `attachment`, `url` or `reference` questions has no values, so sorting on it keeps
the order of the response.

## Errors and edge cases

| Case                                                         | Result                                                                      |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| The column code is not a column that is shown, or is a group | Treated as no column: a direction alone sorts on the first sortable column. |
| The direction code is none of the four                       | Treated as no direction.                                                    |
| A column without a direction                                 | Ascending.                                                                  |
| A question with several answers                              | The first answer that gives a value counts.                                 |
| A date in one row and a number in another                    | Compared as text.                                                           |
| The table is editable                                        | The codes are ignored.                                                      |

## Interactions

- **[gtable](itemControl-gtable.md):** decides whether the table is read-only, and which columns are shown.
- **[Repetition context](sdf-item-repetition-context.md):** its rows are in the order of the expression's result; the codes sort what is
  shown.

## Changes from earlier versions

In 26.2.0, compared with 26.0.x:

- a gtable without codes is not sorted. Before, the old renderer sorted it on the first column, ascending;
- the values are the answers, not the text shown, so dates, times and numbers sort as such;
- a `group` column cannot be sorted on;
- the codes only apply to a read-only table.

## Written by HN-Skjemabygger

- `{ "system": "http://helsenorge.no/fhir/CodeSystem/TableOrderingColumn", "code": "<child linkId>", "display": "<child text>" }`, where the
  author picks among the children that have text.
- `{ "system": "http://helsenorge.no/fhir/CodeSystem/TableOrderingFunctions", "code": "ASC", "display": "Ascending" }`, or `DESC` with
  `Descending`.
- Errors it reports: one of the two codes without the other; either code on a group that is not a table; a column code that is not a
  question shown in the table (a `display`, hidden, Kun PDF or `group` child, or no child); a direction other than `ASC`, `ASCENDING`,
  `DESC` or `DESCENDING`, in any case.
- Warnings: codes on an editable gtable. The screen ignores them there, but refero applies them in the PDF, where every gtable is read-only,
  so this is a warning and not an error. Also a warning for more than one coding of the same system.

## Expected of HN-Skjema

Not decided. Open questions:

- Does the PDF sort a gtable by these codes, as refero's screen does, or keep the order of the response?
- If it sorts, does it compare as in step 5?

## Example

```json
{
  "linkId": "kopi",
  "type": "group",
  "code": [
    { "system": "http://helsenorge.no/fhir/CodeSystem/TableOrderingColumn", "code": "kopi.dato", "display": "Dato" },
    { "system": "http://helsenorge.no/fhir/CodeSystem/TableOrderingFunctions", "code": "DESC", "display": "Descending" }
  ]
}
```

The read-only table of `kopi` shows the newest `kopi.dato` first, and the rows without a date first of all.

## Code and tests

- Code:
  - `src/components/formcomponents/group/gtable/sorting.ts` (`getDefaultSortFromGTableItem`, `mapOrderFnToDir`, `compareMixed`);
  - `src/components/formcomponents/group/gtable/tableModel.ts` (`getSortValues`, `getSortedOrder`);
  - `src/components/formcomponents/group/GTableView.tsx`, `src/components/formcomponents/group/gtable/GTableHeader.tsx`;
  - `src/constants/codingsystems.ts`.
- Tests: `src/components/formcomponents/group/gtable/__tests__/sorting.behavior-spec.ts`,
  `src/components/formcomponents/group/gtable/__tests__/tableModel-spec.ts`.

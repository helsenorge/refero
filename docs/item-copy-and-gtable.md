# Item copying and gtable

## Item copying

A repeating, read-only group or question with [`sdf-item-repetition-context`](sdf-item-repetition-context.md) gets one occurrence per
element its expression returns. This is the row source:

```json
{
  "url": "http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context",
  "valueExpression": { "name": "row", "language": "text/fhirpath", "expression": "%resource.descendants().where(linkId='medisin')" }
}
```

The questions in the group get their value with SDC `calculatedExpression` from their own row, through the variable the expression names:
`%row.item.where(linkId='medisin.dose').answer.value`. A missing answer gives an empty question in that row, so answers never move to
another row. Rows can be filtered in the row source with `where(...)`. Every expression the calculator evaluates under the item sees the
variable, except `sdf-calculatedExpression`, which is a number evaluated without variables, as in HN-Skjema. The date limits
(`sdf-minvalue`, `sdf-maxvalue`) do not see it either, since they are evaluated against the question.

Items nested under the answers of a repeating question are shown and edited with the answer they belong to, both when each answer has its
own item (as a copy writes) and when one item holds several answers (FHIR R4). `createPathForItem` keeps the index of a nested item above 0,
so the path finds the nested item of that answer.

- `FhirPathExtensions` builds the occurrences (`collectItemCopies`); `runCalculators` returns them as `itemCopies` next to the `answerPad`,
  and `runFhirPathUpdater` dispatches `replaceItemCopiesAction` when they change. The reducer replaces the occurrences under each parent
  (`applyItemCopies`). A new response gets them from the start (`withItemCopiesApplied`).
- Copied occurrences are read-only: no buttons to add or delete them (`isItemCopyTarget`).
- A copied question that `enableWhen` turns off gets no answer (`withoutDisabledAnswers`). The condition is looked up in the same occurrence
  first, then in the whole response.

## gtable

`itemControl` `gtable` on a repeating group shows its occurrences as a table: one row per occurrence, one column per question or group. It
does not matter how the occurrences are filled in: copied rows are read-only and can be sorted, rows the person fills in are editable, with
"add row" and a delete button per row.

A group child is a column too. Its cell shows the group as anywhere else in the form, without its heading, since the column header names it,
and its questions keep their labels. A gtable inside a gtable gets its own table in each row, with that row's occurrences. In a read-only
table the cell is read-only too, also the nested table and the buttons of a repeating group. A group column cannot be sorted on. Display
items are not columns.

It is rendered like grid. `group/GTableView.tsx` (the first occurrence) draws the heading, the table and the column headers, and hands the
rows to the normal pipeline with a table render context (`RenderContextType.Table`, owner = the group). Each occurrence of the owner is
rendered by `group/GTableRowView.tsx` as a row, with each question's own component in its cell. The table only selects what it needs itself
(visible columns, number of rows, the sort column's values).

The render context tells a component it is in a table:

- the item leaves out its title, since the column header is the title (`TextView`, `ReferoLabel`); a field keeps its label for screen
  readers, with the row number ("Navn, rad 2");
- the item is read-only when the table is (`isReadOnly(item, renderContext)`, also used for validation).

Show and hide: the components decide `hidden` and `enableWhen` per cell, as everywhere else, so a question turned off in a row leaves its
cell empty. A question with `hidden` is not a column, and a question turned off by a condition on a question outside the group is left out
as a column. A table without rows is not shown.

Sorting: no default sorting. `TableOrderingColum` and `TableOrderingFunctions` set a default; the person can sort a read-only table by
clicking a header. Values are compared raw (dates, times and numbers as such).

Every gtable goes to `GTableView`. An old gtable (no row source on the group, columns that read flat lists from the whole response) is shown
as one row, its own occurrence, with the copied lists in the cells, until the form is migrated. The old renderer in
`group/table/tables/gtable` is no longer reached and is deleted once the forms are migrated.

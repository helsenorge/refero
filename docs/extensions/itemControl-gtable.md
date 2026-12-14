# itemControl gtable

**Canonical URL:** the extension is `http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl`, with the code `gtable` from HL7's
code system `http://hl7.org/fhir/questionnaire-item-control` (FHIR R4, "Group Table").

**Status and since:** the code is standard FHIR R4; how refero shows it is not in a FHIR profile, so this page is the definition. Shown by
the table view described here from 26.2.0.

**Context:** `Questionnaire.item` of type `group`.

**Cardinality:** the itemControl extension 0..1 per item; refero reads the first. The code `gtable` in any of its codings.

**Value:** `valueCodeableConcept` with a coding whose `code` is `gtable`. refero matches the code only, without the system and without
regard to case. The correct system is the CodeSystem `http://hl7.org/fhir/questionnaire-item-control`. The ValueSet URL
`http://hl7.org/fhir/ValueSet/questionnaire-item-control`, which HN-Skjemabygger writes today, is accepted for older forms.

**Applies only when** the item is a group. It does not need to repeat: a group that does not repeat is shown as a table with one row.

## Summary

The group is shown as a table: one row per occurrence of the group, one column per child. Each cell is the child's own component, so
`hidden`, `enableWhen`, validation and formatting work as in the rest of the form. A table is read-only, and can be sorted, when its rows
come from a [repetition context](sdf-item-repetition-context.md) or the group is read-only in another way; otherwise the person fills it in
and can add and delete rows.

The legacy table codes `table`, `table-hn1` and `table-hn2` show summaries of answers from elsewhere in the form, with renderers of their
own. They are not defined here. When a group has `gtable` and one of them, `gtable` is used.

## Processing

1. **Routing:** a group with the code `gtable` is shown as described here, also when it has a legacy table code. The first occurrence of the
   group draws the table, and the occurrences are its rows.
2. **Columns:** the direct children of the group, in questionnaire order, except:
   - `display` items;
   - hidden items: `questionnaire-hidden` true, or the code `2` (Kun PDF) in `http://helsenorge.no/fhir/CodeSystem/RenderOptions`;
   - a child whose `enableWhen` only points to questions outside the group, and is false for the first occurrence. A condition outside the
     group is the same in every row, so it is checked once. A child with any condition on a question inside the group keeps its column, and
     its cell is empty in the rows where it is off.
3. **Headers:** a column header is the child's `text`, or its `linkId` when it has no text. The table is named after the group's `text`, or
   its `linkId`.
4. **Read-only or editable:** the table is read-only when one of these holds:
   - the group is a repetition context;
   - every question child (not `display` or `group`) has a [`cqf-expression`](cqf-expression.md);
   - the group has `readOnly` true;
   - the group is inside a read-only table;
   - the form is shown as PDF (`pdf`).

   Otherwise it is editable.

5. **Rows:** one per occurrence of the group under its parent. A read-only table may be sorted (see [table ordering](table-ordering.md));
   otherwise the rows keep the order of the response.
6. **Cells:** each column's child in that occurrence, rendered by its own component:
   - a question shows no title, since the column header is the title. The label text is hidden on screen, and its name for screen readers
     has the row number: "Navn, rad 2" (the word from the resource `tableRow`). In an editable cell the help button stays visible;
   - a `group` child shows the group without its heading, and its questions with their labels;
   - a child with itemControl `gtable` gets its own table in each row, with that row's occurrences;
   - in a read-only table every cell is read-only, also a nested table and the buttons of a repeating group in it, and nothing in it is
     validated (a question with the `ValidateReadOnly` code is the exception, as elsewhere). A plugin item is not validated as required
     either.
7. **Buttons, editable table only:** a delete button in each row, except the first row and rows below `questionnaire-minOccurs`, in a column
   whose header is hidden on screen (the resource `tableActions`). Under the table, the add button of a repeating group, until
   `questionnaire-maxOccurs` is reached.
8. **Not shown:** a table without rows or without columns.

## Result per item type

| Child type            | Column                                                                    |
| --------------------- | ------------------------------------------------------------------------- |
| a question            | A column; the cell is the question's component.                           |
| `group`               | A column that cannot be sorted on; the cell is the group without heading. |
| `group` with `gtable` | A column that cannot be sorted on; the cell is a table of its own.        |
| `display`             | No column.                                                                |

## Errors and edge cases

| Case                                                                                      | Result                                                                                                                                                    |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The group does not repeat                                                                 | One row. HN-Skjemabygger reports it as an error.                                                                                                          |
| An old gtable: no repetition context, and the columns copy flat lists from the whole form | Read-only, and one row: its own occurrence, with the copied lists in the cells. It stays so until the form is migrated to a repetition context.           |
| An editable table with a column that copies                                               | Allowed: the table is editable as long as one question child does not copy. What the person types in the copy column is replaced at the next calculation. |
| A child with `text` `""`                                                                  | The header is empty. HN-Skjemabygger reports a child without text as an error.                                                                            |
| A child with the code Kun PDF                                                             | No column, also in the PDF view.                                                                                                                          |
| Sort codes on an editable table                                                           | Ignored. See [table ordering](table-ordering.md).                                                                                                         |

## Interactions

- **[Repetition context](sdf-item-repetition-context.md)** on the group: the rows are its repetitions, read-only.
- **[Table ordering](table-ordering.md):** the default sort of a read-only table.
- **[questionnaire-hidden](questionnaire-hidden.md):** a hidden child is not a column.
- **[enableWhen in repetitions](enableWhen-in-repetitions.md):** a column whose condition is outside the group is checked once.
- **Resources:** `tableRow` ("rad") and `tableActions` ("Handlinger"), both optional.

## Changes from earlier versions

In 26.2.0, compared with 26.0.x:

- every gtable is shown by this table view. The old renderer is deleted. An old gtable shows one row with the copied lists until it is
  migrated;
- the person can fill in a gtable whose group is not read-only, with buttons to add and delete rows;
- a gtable without sort codes keeps the order of the response. Before, it was sorted;
- a group child is a column. Before, it was not shown;
- a gtable whose question columns all copy is read-only.

## Written by HN-Skjemabygger

- The itemControl extension with the coding `{ "system": "http://hl7.org/fhir/ValueSet/questionnaire-item-control", "code": "gtable" }`. It
  should write the CodeSystem URL once HN-Skjema accepts it (see below).
- Errors it reports: `gtable` on an item that is not a group; a gtable that does not repeat; no `questionnaire-maxOccurs`, as on every
  repeating item; no children; a child without text; children but no column, since all are `display`, hidden or Kun PDF; the errors on sort
  codes in [table ordering](table-ordering.md#written-by-hn-skjemabygger).
- Warnings: an old gtable, with no repetition context and a column with a copy («Hent data fra felt»); sort codes on an editable gtable,
  which is a warning and not an error because refero applies them in the PDF; more than one coding of a sort system; the itemControl
  extension more than once on the item.
- Unlike the legacy tables, it does not require the children of a gtable to be `readOnly`.

## Expected of HN-Skjema

Not decided. Open questions:

- Does the PDF show a gtable as this page does: one row per occurrence, a column per child except display and hidden items, a nested table
  per row for a gtable child?
- Does the PDF sort the rows by the sort codes, or keep the order of the response?
- How does the PDF show an old gtable, whose columns hold copied lists?
- Does HN-Skjema accept the occurrences of an editable gtable up to `questionnaire-maxOccurs`, as for any repeating group?
- HN-Skjema matches itemControl codes on the system and the code, and only knows the ValueSet URL. It must also accept the CodeSystem URL
  `http://hl7.org/fhir/questionnaire-item-control` before HN-Skjemabygger can write it.

## Example

```json
{
  "linkId": "medisiner",
  "type": "group",
  "text": "Medisiner",
  "repeats": true,
  "extension": [
    {
      "url": "http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl",
      "valueCodeableConcept": { "coding": [{ "system": "http://hl7.org/fhir/questionnaire-item-control", "code": "gtable" }] }
    }
  ],
  "item": [
    { "linkId": "medisiner.navn", "type": "string", "text": "Navn" },
    { "linkId": "medisiner.dose", "type": "string", "text": "Dose" }
  ]
}
```

This group is not read-only and has no repetition context, so the person fills in the table: one row to start with, a button to add rows,
and a delete button on every row but the first.

## Code and tests

- Code:
  - `src/util/extension.ts` (`isGTableView`, `getCodingTextTableValues`, `isItemCopyGroup`);
  - `src/components/formcomponents/group/group.tsx`, `src/components/formcomponents/group/GTableView.tsx`,
    `src/components/formcomponents/group/GTableRowView.tsx`, `src/components/formcomponents/group/gtable/tableModel.ts`
    (`getVisibleColumns`), `src/components/formcomponents/group/gtable/GTableHeader.tsx`;
  - `src/util/renderContext.ts`; `src/components/referoLabel/ReferoLabel.tsx`; `src/components/validation/utils.ts` (`shouldValidate`);
  - `src/util/index.ts` (`isHiddenItem`, `shouldRenderRepeatButton`), `src/util/refero-core.ts` (`shouldRenderDeleteButton`);
  - legacy codes: `src/components/formcomponents/group/table/`.
- Tests: `src/components/formcomponents/group/__tests__/gtable-view-spec.tsx`,
  `src/components/formcomponents/group/__tests__/gtable-nested-spec.tsx`,
  `src/components/formcomponents/group/gtable/__tests__/tableModel-spec.ts`, `src/__blackbox__/PDR-REFERO-001/form-K11-K13-spec.tsx`.

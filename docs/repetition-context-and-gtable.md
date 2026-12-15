# Repetition contexts and gtable: how the code is organised

Implementation notes. The rules are in the extension pages: [sdf-item-repetition-context](extensions/sdf-item-repetition-context.md),
[calculated answers](extensions/calculated-answers.md), [enableWhen in repetitions](extensions/enableWhen-in-repetitions.md),
[gtable](extensions/itemControl-gtable.md) and [table ordering](extensions/table-ordering.md). The terms are in the
[glossary](extensions/README.md#glossary).

The exported names still call a repetition context an item copy (`isItemCopyTarget`, `isItemCopyGroup`, `replaceItemCopiesAction`). They are
part of the public API and stay as they are. Internal names say repetition.

## Repetition contexts

- `FhirPathExtensions` finds the repetition contexts when it is built (`repetitionTargets`) and leaves them and everything under them out of
  `fhirScoreCache`, so pass 2 (`calculateFhirScore`) does not calculate them.
- In `evaluateCalculatedExpressions` (pass 1), `selectRepetitionElements` evaluates the expression of each repetition context, and
  `buildRepetitions` builds its occurrences: it binds the repetition variable, walks the children with the same traversal as the rest of the
  response, and takes a question's answers from `answersForElement`.
- At the end of pass 1, `evaluateAllExpressions` passes the result to `withEnableWhenSettled`, which applies the form's `enableWhen` rule to
  the occurrences on a clone of the response (`settleEnableWhen`), so a repetition context that is off, or an item deeper in a row that is
  off, is cleared before pass 2 reads the response and before it is written. Only repetition contexts with a condition on themselves, above
  them or below them are settled (`settledTargets`, found when the engine is built). The repetition context's own condition is checked once
  per parent, or per row when it points into its own rows (`targetsConditionedInRows`); a condition inside a row is read from the item's own
  occurrence outwards (`findInScopes`), and one outside the row once per repetition context.
- `collectRepetitions` collects the occurrences from the settled result of pass 1, grouped by parent, as `Repetitions` objects. A repetition
  context inside another is part of the outer one's occurrences and is not listed on its own.
- `calculateWithEngine` (`src/workers/helpers.ts`) returns them as `repetitions` next to the `answerPad`. `runFhirPathQrUpdater` dispatches
  `replaceItemCopiesAction` when they differ from the response, and the reducer replaces the occurrences under each parent with
  `applyRepetitions`. The answer pad cannot carry them: it maps a linkId to one answer list and writes that list to every occurrence.
- A new response gets them from the start: `generateQuestionnaireResponse` calls `withRepetitionsApplied` after the other calculated
  answers.
- `isItemCopyTarget` hides the add and delete buttons (`shouldRenderRepeatButton`, `shouldRenderDeleteButton`).
- Results inside a repetition are not memoised (`evaluateExpressionDetailed`): they depend on the repetition variable, which the memo does
  not see.

Items nested under the answers of a repeating question are shown and edited with the answer they belong to, both when each answer has its
own item (as a repetition context writes) and when one item holds several answers (FHIR R4). `createPathForItem` keeps the index of a nested
item above 0, so the path finds the nested item of that answer.

## gtable

It is rendered like grid. `group.tsx` sends every group with the code `gtable` to `GTableView`, before the legacy table codes.

- `GTableView` (the first occurrence) draws the heading, the table and the column headers, and hands the rows to the normal pipeline with a
  table render context (`createTableRenderContext`, `RenderContextType.Table`, owner = the group). It decides whether the table is editable,
  and the default sort (`gtable/sorting.ts`).
- Each occurrence of the owner is rendered by `GTableRowView` as a row, with each column's item rendered by its own component in its cell
  (`withTableRow`). A group child gets `withGroupCell`, so it renders without its heading and keeps the table's read-only flag.
- The table only selects what it needs itself, with narrow selectors: the visible columns (`gtable/tableModel.ts`, `getVisibleColumns`), the
  number of rows and the sort column's values (`getSortValues`). The sorted order goes to the rows in the render context (`Order`).

The render context tells a component it is in a table:

- the item leaves out its title, since the column header is the title (`TextView`, `ReferoLabel`); a field keeps its name for screen
  readers, with the row number (`renderContext.Row`, the resource `tableRow`);
- the item is read-only when the table is (`isReadOnly(item, renderContext)`), and `shouldValidate` takes the render context, so a read-only
  cell is not validated.

Show and hide are decided by the components per cell, as everywhere else (`useCheckIfShown`), so a question turned off in a row leaves its
cell empty.

## Why the code looks like this

Repetition contexts (`src/util/FhirPathExtensions.ts`):

- The row variable is bound to the element as fhirpath.js returns it. The type information on response items is needed for `%row.item` to
  find anything. A JSON round trip strips the bookkeeping properties fhirpath.js adds.
- The expression of a repetition context is evaluated on the shared private copy of the response, so a target inside a repeating group does
  not clone the response once per outer row.
- A first occurrence goes before the first sibling that comes later in the questionnaire. Under a question with nested items the occurrences
  live in `answer[0].item`, created with an empty answer if needed.
- Inside a repetition, results are not remembered and nested items are left to the caller, because the first occurrence in the whole
  response belongs to another row.
- FHIR R4 display items and groups cannot have an answer, so an expression on them is never evaluated.

gtable:

- An old gtable whose columns all copy is read-only, because the next calculation would overwrite what the person typed.
- The table and row contexts are memoised, so the memoised item components do not re-render.
- `group.tsx` does not wrap a gtable row in `AsPdf`, since a row must stay in `<tbody>`.
- `RenderResponseItems.tsx` renders the occurrences of a sorted table in the table's order, but each keeps its own index.
- Sorting uses raw values (ISO dates, times, numbers), and a choice its display text. A direction without a valid column sorts on the first
  sortable column.
- The design system Checkbox names its input with the label text and takes no `aria-label`. In a table the text stays and is hidden by CSS
  on the `<label>`, by its position (last span), not by design system class names, which a host app's bundler may rename.
  `boolean-in-table-spec` pins that markup.
- `tables/utils.ts`: the worker evaluates `valueString` only, so a copy in the `valueExpression` form is passed on with its expression as
  `valueString`.

The preview (`preview/FormFillerPreview.tsx`) exposes the response for browser tests without submitting. `?file=<name>` loads
`preview/skjema/local/<name>.json` (not in git), `?q=perf&n=200` a performance form (`&rows=1` adds a repeated gtable), and
`?q=repetition-enablewhen` the form for enableWhen in a repetition context.

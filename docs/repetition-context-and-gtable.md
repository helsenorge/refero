# Repetition contexts and gtable: how the code is organised

Implementation notes. The rules are in the extension pages: [sdf-item-repetition-context](extensions/sdf-item-repetition-context.md),
[calculated answers](extensions/calculated-answers.md), [enableWhen in repetitions](extensions/enableWhen-in-repetitions.md),
[gtable](extensions/itemControl-gtable.md) and [table ordering](extensions/table-ordering.md). The terms are in the
[glossary](extensions/README.md#glossary).

The code calls a repetition context an item copy (`ItemCopy`, `isItemCopyTarget`, `replaceItemCopiesAction`). The names are part of the
public API and stay as they are.

## Repetition contexts

- `FhirPathExtensions` finds the repetition contexts when it is built (`itemCopyTargets`) and leaves them and everything under them out of
  `fhirScoreCache`, so pass 2 (`calculateFhirScore`) does not calculate them.
- In `evaluateCalculatedExpressions` (pass 1), `selectItemsToCopy` evaluates the expression of each repetition context, and
  `buildCopiedOccurrences` builds its occurrences: it binds the repetition variable, walks the children with the same traversal as the rest
  of the response, takes a question's answers from `answersForElement`, and removes disabled answers with `withoutDisabledAnswers`.
- `collectItemCopies` collects the occurrences from the result of pass 1, grouped by parent, as `ItemCopy` objects. A repetition context
  inside another is part of the outer one's occurrences and is not listed on its own.
- `calculateWithEngine` (`src/workers/helpers.ts`) returns them as `itemCopies` next to the `answerPad`. `runFhirPathQrUpdater` dispatches
  `replaceItemCopiesAction` when they differ from the response, and the reducer replaces the occurrences under each parent with
  `applyItemCopies`. The answer pad cannot carry them: it maps a linkId to one answer list and writes that list to every occurrence.
- A new response gets them from the start: `generateQuestionnaireResponse` calls `withItemCopiesApplied` after the other calculated answers.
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

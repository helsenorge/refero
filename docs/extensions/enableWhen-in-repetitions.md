# enableWhen in repetitions

**Canonical URL:** Not applicable. `Questionnaire.item.enableWhen` and `enableBehavior` are FHIR R4 core elements. This page defines how
refero evaluates them when the question a condition points to, or the item that has the condition, is in a repeating group or a
[repetition context](sdf-item-repetition-context.md).

**Status and since:** this page is the definition. The rule for a question in a repeating group seen from outside it changed in 26.2.0. The
rule inside a repetition context is new in 26.2.0.

**Context:** `Questionnaire.item.enableWhen`.

**Cardinality:** Not applicable.

**Value:** Not applicable.

**Applies only when** the item has `enableWhen`.

## Summary

A condition on a question that occurs several times is checked against every occurrence in scope: inside a repetition, only that
repetition's; outside, all of them. A repetition context also removes the answers of its direct children whose condition is false, when it
builds them.

## Processing

### The form

This rule decides whether an item is shown, whether its answers are cleared, and which gtable columns are shown.

1. For each condition, find every response item with the condition's `question`, at any depth, also under answers. If the item that has the
   condition is in an occurrence of a repeating group, only the response items in that occurrence count. Outside it, every occurrence
   counts.
2. Each response item found gives one result: true when one of its answers matches the condition. For `exists`, whether it has an answer.
3. With `enableBehavior` `all`, the item is enabled when every result is true. Otherwise when one result is true.
4. An item is shown when it is not hidden, it is enabled for its first repetition, and it is enabled for its own repetition.
5. When an item is not enabled, the form resets its answers and deletes its repetitions above `questionnaire-minOccurs` (at least the first
   is kept).

### Calculations outside repetition contexts

An item that is not enabled, by its own condition or the condition of an item above it, for that occurrence, is not updated by the
calculation. See [calculated answers](calculated-answers.md#when-and-against-which-response).

### Inside a repetition context

When a [repetition context](sdf-item-repetition-context.md) builds an occurrence, it checks the direct children that got an answer, in
questionnaire order:

1. For each condition, take the answers of every response item with the condition's `question` in the occurrence being built. If there is
   none there, take the answers of every response item with that `question` in the whole response, from before the calculation.
2. The condition is true when one of those answers matches it.
3. With `enableBehavior` `all`, the child is enabled when every condition is true. Otherwise when one is.
4. A child that is not enabled loses its answers. A later child's condition sees the answers already removed.

Only direct children with an answer are checked this way. A deeper question, a child group's condition and the condition of the repetition
context itself are left to the form's rule above, which hides the item. The next calculation builds the occurrences again, so such an item
can have answers in the response while it is not shown.

### gtable columns

A child of a gtable whose conditions all point to questions outside the group is checked once, for the first occurrence of the group. If it
is off, it is not a column. A child with a condition on a question inside the group keeps its column, and its cell is empty in the rows
where it is off. See [gtable](itemControl-gtable.md).

## Result per item type

Not applicable.

## Errors and edge cases

| Case                                                                                 | Result                                                                                                                |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `enableBehavior` `all`, and no response item has the condition's question            | That condition gives no result, so it does not turn the item off.                                                     |
| `enableBehavior` `any` or missing, and no response item has the condition's question | That condition gives no result; if no condition gives a true result, the item is off.                                 |
| Inside a repetition context, the question is outside the occurrence                  | Checked against all its answers in the whole response: the same for every repetition. HN-Skjemabygger warns about it. |
| A question in a repetition that is not a direct child of the repetition context      | Its answer is not removed when it is off. It is hidden, and its answer may stay in the response.                      |
| A repetition context whose own condition is false                                    | Not shown. Its occurrences are built again by the next calculation, so they may stay in the response.                 |

## Interactions

- [Repetition contexts](sdf-item-repetition-context.md) apply the rule inside a repetition context when they build an occurrence.
- [gtable](itemControl-gtable.md) decides its columns with the form's rule.
- [Calculated answers](calculated-answers.md) skip items that are not enabled, outside repetition contexts.

## Changes from earlier versions

In 26.2.0, compared with 26.0.x:

- a condition on a question in a repeating group, checked from outside the group, counts every repetition, also when the groups are inside
  another group. Before, only the first repetition counted there. With `enableBehavior` `all`, every repetition must match. Answers nested
  under a question in a later repetition count too;
- the rule inside a repetition context is new.

## Written by HN-Skjemabygger

- A warning on a question in a repetition context with a condition on a question outside the repetition: it is checked against the whole
  form, not the row.

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema evaluate `enableWhen` when the form is sent, and remove the answers of items that are off? If so, with which rule for
  repetitions: every occurrence in scope, as the form does here?
- Should a question that is off inside a repetition context have no answer, also when it is deeper than a direct child, and should a
  repetition context that is off have no occurrences? refero does not guarantee either today.

## Example

The gtable `kopi` shows its column `kopi.dose` only when some repetition of the repeating group `medisin` has `medisin.gitt` true. The
condition is outside `kopi`, so it is checked once, against every `medisin`:

```json
{
  "linkId": "kopi.dose",
  "type": "string",
  "text": "Dose",
  "readOnly": true,
  "enableWhen": [{ "question": "medisin.gitt", "operator": "=", "answerBoolean": true }]
}
```

## Code and tests

- Code:
  - `src/util/isEnableWhenEnabled.ts` (`isEnableWhenEnabled`, `isEnabledWithParents`);
  - `src/util/refero-core.ts` (`getQuestionnaireResponseItemsWithLinkidInContext`, `isInGroupContext`, `enableWhenMatchesAnswer`);
  - `src/hooks/useIsEnabled.ts` (`useCheckIfShown`); `src/calculators/runEnableWhen_new.ts`;
  - `src/util/FhirPathExtensions.ts` (`withoutDisabledAnswers`); `src/calculators/calculatedAnswers.ts`;
  - `src/components/formcomponents/group/gtable/tableModel.ts` (`getVisibleColumns`).
- Tests: `src/util/__tests__/isEnableWhenEnabledRepeats-spec.ts`, `src/util/__tests__/fhirPathExtensionsItemCopyEnableWhen-spec.ts`,
  `src/calculators/__tests__/calculatedUnderDisabledGroup-spec.ts`,
  `src/components/formcomponents/group/gtable/__tests__/tableModel-spec.ts`.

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
repetition's; outside, all of them. When a repetition context builds its occurrences, it clears what is off the same way the form does: the
whole repetition context when its own condition is false, and any item inside a repetition whose condition is false there.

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

When a [repetition context](sdf-item-repetition-context.md) builds its occurrences, it applies the form's rule to them before they are
written to the response, so the next calculation cannot bring back answers the form has cleared:

1. **The repetition context itself:** an occurrence is enabled, as in step 4 of the form's rule, when its own condition and the conditions
   of the items above it are true for the first occurrence and for its own. When the first occurrence is off, every occurrence is off. When
   the condition only points outside its rows, the result is the same for every occurrence under a parent, so it is checked once per parent.
   An occurrence that is not enabled has its answers reset as in step 5 of the form's rule, and is deleted when it is above
   `questionnaire-minOccurs` (at least the first is kept).
2. **Items in a row:** in an occurrence that is enabled, every question or group below it that has a condition is checked in questionnaire
   order, for its own occurrence, and a repeating one only counts as enabled when its first occurrence in that row is enabled too. A
   condition reads its `question` in the item's own occurrence first, then in each enclosing occurrence up to the occurrence of the
   repetition context; a question outside the occurrence is checked with the form's rule, once per repetition context. One that is not
   enabled has its answers, and the answers of everything below it, reset; its repetitions above `questionnaire-minOccurs` (at least one)
   are deleted, and a later item's condition sees the reset answers.

This happens before the other calculated items are calculated again, so a calculation outside the repetition context, such as a sum over its
rows, does not read what the rule cleared.

A repetition context that is turned on again is built again from its source, so its rows come back with their values. This is intended: the
rows are calculated, not answered by the person. An ordinary item that is turned on again stays empty until the person answers it.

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
| A question at any depth in a repetition                                              | Its answer is reset when it is off, in the rows where it is off.                                                      |
| A repetition context whose own condition is false                                    | Not shown. One occurrence (or `questionnaire-minOccurs`) is kept, without values; a checkbox reads `false`.           |
| A repetition context whose own condition points into its own rows                    | When the first row is off, all rows are off; otherwise each row is checked on its own. Use `.where()` to filter rows. |
| A repetition context that is turned on again                                         | Its occurrences are built again from the source, with their values.                                                   |
| A boolean that is off                                                                | Reset to `false`, as everywhere in the form.                                                                          |

## Interactions

- [Repetition contexts](sdf-item-repetition-context.md) apply the rule inside a repetition context when they build an occurrence.
- [gtable](itemControl-gtable.md) decides its columns with the form's rule.
- [Calculated answers](calculated-answers.md) skip items that are not enabled, outside repetition contexts, and read the repetition contexts
  after this rule is applied.

## Changes from earlier versions

In 26.2.0, compared with 26.0.x:

- a condition on a question in a repeating group, checked from outside the group, counts every repetition, also when the groups are inside
  another group. Before, only the first repetition counted there. With `enableBehavior` `all`, every repetition must match. Answers nested
  under a question in a later repetition count too;
- the rule inside a repetition context is new. A repetition context that is off, and items deeper in a repetition that are off, are cleared
  like any other item.

## Written by HN-Skjemabygger

- A warning on a question in a repetition context with a condition on a question outside the repetition: it is checked against the whole
  form, not the row.

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema evaluate `enableWhen` when the form is sent, and remove the answers of items that are off? If so, with which rule for
  repetitions: every occurrence in scope, as the form does here?
- refero clears a repetition context that is off down to one occurrence without answers (a boolean keeps `false`). Should HN-Skjema accept
  that empty occurrence?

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
  - `src/util/FhirPathExtensions.ts` (`withEnableWhenSettled`, `settleEnableWhen`, `clearDisabledDescendants`, `findInScopes`);
    `src/util/resetAnswerValue.ts`; `src/calculators/calculatedAnswers.ts`;
  - `src/components/formcomponents/group/gtable/tableModel.ts` (`getVisibleColumns`).
- Tests: `src/util/__tests__/isEnableWhenEnabledRepeats-spec.ts`, `src/util/__tests__/fhirPathExtensionsItemCopyEnableWhen-spec.ts`,
  `src/util/__tests__/fhirPathExtensionsRepetitionEnableWhen-spec.ts`, `src/util/__tests__/fhirPathExtensionsRepetitionSettle-spec.ts`,
  `src/calculators/__tests__/enableWhenUrlReference-spec.ts`, `src/calculators/__tests__/calculatedUnderDisabledGroup-spec.ts`,
  `src/components/formcomponents/group/gtable/__tests__/tableModel-spec.ts`.

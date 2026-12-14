# Calculated answers: shared rules

**Canonical URL:** Not applicable. This page holds the rules that [SDC `calculatedExpression`](sdc-questionnaire-calculatedExpression.md),
[`sdf-calculatedExpression`](sdf-calculatedExpression.md) and [`cqf-expression`](cqf-expression.md) share.

**Status and since:** this page is the definition. The rule for answers per item and «Annet» is new in 26.2.0.

**Context:** a `Questionnaire.item` with one of the three extensions.

**Cardinality:** Not applicable.

**Value:** Not applicable.

**Applies only when:** the extension applies, as its own page says.

## Summary

refero calculates every expression when it makes a new response and after each change. A calculated expression (SDC or sdf) gives the item
as many answers as it may hold; a copy (`cqf-expression`) gives every value. When an item has both a copy and a calculated expression, the
`expressionPriority` option decides which one is used.

## Processing

### When and against which response

1. **A new response** (no response was passed in to refero): the calculation runs once. The answers of items outside
   [repetition contexts](sdf-item-repetition-context.md) are written first; then the repetition contexts are built against that response.
2. **A response passed in** is used as it is until the person changes an answer.
3. **After the person changes an answer**, a calculation runs (after a short pause, so typing does not start one per key):
   1. Pass 1 evaluates every expression against the response as it was, builds the repetition contexts, clears what `enableWhen` turns off
      in them (see [enableWhen in repetitions](enableWhen-in-repetitions.md)) and gives a new response.
   2. Pass 2 evaluates the expressions of the items outside repetition contexts again, against the response from pass 1.
   3. refero writes the repetition contexts from pass 1 and the answers from pass 2, only where they differ from the response.

   An item that reads another calculated item outside a repetition context therefore settles in one change. A longer chain, and a repetition
   context that reads a calculated value, need one more change per level. With the option `resolveExpressionChains`, pass 1 is repeated
   until the response stops changing, at most `maxChainIterations` times.

4. Outside repetition contexts, an item that is not enabled (`enableWhen` false on the item or on an item above it, for that occurrence) is
   not updated by the calculation. The enableWhen handling clears its answer. See [enableWhen in repetitions](enableWhen-in-repetitions.md).
5. Outside repetition contexts, the answers of a linkId are calculated once and written to every occurrence of it.

### Precedence

On one item:

- SDC `calculatedExpression`, when it applies, wins over `sdf-calculatedExpression`. Both are "the calculated expression" below.
- A calculated expression and `cqf-expression` are chosen by the option `expressionPriority`:

| `expressionPriority` | Outside a repetition context                                                                                                   | Inside a repetition context |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| `legacy` (default)   | The answer written is the calculated expression's. Pass 1 uses the copy, so other expressions in pass 2 read the copy's value. | The calculated expression   |
| `copy-first`         | The copy                                                                                                                       | The copy                    |
| `calculated-first`   | The calculated expression                                                                                                      | The calculated expression   |

On a group or a `display` item no expression is evaluated.

### Answers per item

A calculated expression (SDC or sdf) gives:

- every answer, in order, in one response item, when the item has `repeats` true or the itemControl code `check-box` (any system);
- otherwise the first answer only. For an `open-choice` the first answer that is not «Annet» (see below).

A question that is a repetition context always repeats, so each of its occurrences keeps every answer of its element.

A copy (`cqf-expression`) gives every answer, whatever the item.

### «Annet»

«Annet» is the open-choice coding with the code `other`. refero matches it on the code only, whatever the system; where refero creates the
coding itself it uses the system `http://helsenorge.no/fhir/CodeSystem/open-choice`. In FHIR R4 the free text of an open-choice is a
`valueString` answer next to it.

- When only the first answer is kept, the «Annet» coding is skipped, so the free text is the answer. «Annet» without text gives no answer.
- A checkbox, a repeating item and a copy keep the «Annet» coding and the free text.

### Options

The application sets these for all forms with `setFhirPathCalculationOptions`. Every default keeps the legacy behaviour.

| Option                    | Default    | Applies to                                                              | Effect                                                                 |
| ------------------------- | ---------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `keepZeroValues`          | `false`    | `sdf-calculatedExpression`, `cqf-expression` on `decimal`               | `true`: a result of 0 is the answer 0, not an answer without a value.  |
| `omitNonNumericResults`   | `false`    | `sdf-calculatedExpression`, `cqf-expression` on `integer` and `decimal` | `true`: a result that is not a number gives no answer, not 0 or `NaN`. |
| `expressionPriority`      | `'legacy'` | an item with a copy and a calculated expression                         | See [precedence](#precedence).                                         |
| `resolveExpressionChains` | `false`    | all                                                                     | `true`: pass 1 is repeated until the response stops changing.          |
| `maxChainIterations`      | `10`       | all, with `resolveExpressionChains`                                     | The most passes. Reaching it is reported as an error.                  |

SDC `calculatedExpression` does not use `keepZeroValues` and `omitNonNumericResults`: its conversion is fixed.

## Result per item type

See each extension: [SDC](sdc-questionnaire-calculatedExpression.md#result-per-item-type),
[sdf](sdf-calculatedExpression.md#result-per-item-type), [cqf](cqf-expression.md#result-per-item-type).

## Errors and edge cases

| Case                                                                    | Result                                                                                                                      |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| A repeating calculated item outside a repetition context                | One response item with every answer. Every occurrence of the linkId gets the same answers.                                  |
| A calculated item in a repeating group that is not a repetition context | Every occurrence of the group gets the same answers, calculated from the whole form.                                        |
| Two calculated items read each other                                    | Not defined. With `resolveExpressionChains`, a cycle that does not settle is reported when `maxChainIterations` is reached. |

## Interactions

- [Repetition contexts](sdf-item-repetition-context.md) build their occurrences in pass 1, with the variable bound.
- [enableWhen in repetitions](enableWhen-in-repetitions.md): which answers are removed inside a repetition context.
- [gtable](itemControl-gtable.md): a gtable whose question columns all copy is read-only.

## Changes from earlier versions

In 26.2.0, compared with 26.0.x:

- a calculated expression gives every answer only to a checkbox or a repeating item, and the first to others, skipping «Annet» on an
  open-choice. Before, refero wrote every value, which HN-Skjema cut to one when the form was sent;
- SDC `calculatedExpression` is read, and wins over `sdf-calculatedExpression` where it applies.

## Written by HN-Skjemabygger

See each extension's page.

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema accept one response item with several answers for a repeating calculated item, and a checkbox with several answers?
- Does it keep the rule above for «Annet», or does it expect the coding as well as the free text?
- Does it calculate again, and if so with the same precedence? The `expressionPriority` option is set by the application and HN-Skjema
  cannot see it.

## Example

A choice checkbox `niva` is answered "Lav" and "Høy". Two read-only items calculate from it with SDC `calculatedExpression`
`%resource.descendants().where(linkId='niva').answer.value`: a choice `ett-niva` without a control and a choice checkbox `alle-niva`.

```json
[
  { "linkId": "ett-niva", "answer": [{ "valueCoding": { "code": "lav", "display": "Lav" } }] },
  {
    "linkId": "alle-niva",
    "answer": [{ "valueCoding": { "code": "lav", "display": "Lav" } }, { "valueCoding": { "code": "hoy", "display": "Høy" } }]
  }
]
```

## Code and tests

- Code:
  - `src/util/FhirPathExtensions.ts` (`answersTheItemHolds`, `firstAnswer`, `getExpressionExtension`, `evaluateAllExpressions`,
    `calculateFhirScore`);
  - `src/workers/helpers.ts` (`calculateWithEngine`, `evaluateUntilStable`);
  - `src/calculators/calculatedAnswers.ts`, `src/calculators/runFhirPathUpdater.ts`, `src/actions/thunks.ts`,
    `src/actions/generateQuestionnaireResponse.ts`;
  - `src/util/fhirPathOptions.ts`; `src/constants/index.ts` (`OPEN_CHOICE_ID`, `OPEN_CHOICE_SYSTEM`).
- Tests: `src/util/__tests__/fhirPathExtensionsCalculatedRule-spec.ts`, `src/util/__tests__/fhirPathExtensionsOptions-spec.ts`,
  `src/util/__tests__/fhirPathExtensionsOpenChoiceCopy-spec.ts`, `src/calculators/__tests__/initialCalculation-spec.tsx`,
  `src/calculators/__tests__/calculatedUnderDisabledGroup-spec.ts`, `src/__blackbox__/PDR-REFERO-001/calculated-answers-K16-spec.ts`.

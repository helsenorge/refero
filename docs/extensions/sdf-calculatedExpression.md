# sdf-calculatedExpression

**Canonical URL:** `http://ehelse.no/fhir/StructureDefinition/sdf-calculatedExpression`. Note the `ehelse.no` base; the extensions added
from 26.2.0 use `helsenorge.no`.

**Status and since:** not in a FHIR profile; this page is the definition. Read by refero before 26.0. HN-Skjemabygger marks it as deprecated
in favour of [SDC `calculatedExpression`](sdc-questionnaire-calculatedExpression.md).

**Context:** `Questionnaire.item` of type `integer`, `decimal` or `quantity`.

**Cardinality:** 0..1 per item. If there are several, refero uses the first.

**Value:** `valueString`: a FHIRPath expression.

**Applies only when** the item is an `integer`, `decimal` or `quantity`, and has no SDC `calculatedExpression` that applies (an SDC one
applies on an item that is `readOnly` or hidden). On other item types refero ignores the extension.

## Summary

A calculated number. The expression is evaluated against the whole response, without repetition variables, and the result is converted the
legacy way, which the application can adjust with the calculation options.

## Processing

1. **When:** in every calculation. See [calculated answers](calculated-answers.md#when-and-against-which-response).
2. **Evaluate** `valueString` with FHIRPath (R4 model). The focus is the QuestionnaireResponse; the variables are `%resource` and
   `%questionnaire`, never a repetition variable. See [expression variables](expression-variables.md).
3. **Convert the result:**
   - If the result is not empty and every element is a response item, the answers of those items are copied without their nested items,
     whatever their type.
   - Otherwise each element is converted as in the table below.
4. **Keep** as many answers as the item may hold. See [calculated answers](calculated-answers.md#answers-per-item).
5. **Write** the answers in place of the item's answers. If there are none, the item has no answer.

## Result per item type

The calculation options are set by the application with `setFhirPathCalculationOptions`. Their defaults keep the legacy behaviour.

| Item type  | Element                                                                             | Answer                                                                                                                                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `integer`  | a number, or a value JavaScript `Number()` turns into a finite number (`true` is 1) | `valueInteger`, rounded to the nearest integer, halves up                                                                                                                                                                   |
| `integer`  | anything else                                                                       | `valueInteger` 0. With `omitNonNumericResults`: no answer.                                                                                                                                                                  |
| `decimal`  | a number other than 0, or a value `Number()` turns into one                         | `valueDecimal`, rounded to `maxDecimalPlaces` when the item has it. Text that is not a number gives `NaN`; with `omitNonNumericResults`: no answer.                                                                         |
| `decimal`  | the number 0                                                                        | no value, so no answer. With `keepZeroValues`: `valueDecimal` 0. The text `'0'` always gives 0.                                                                                                                             |
| `quantity` | an object with `value` and `unit`                                                   | `valueQuantity` with the object as it is                                                                                                                                                                                    |
| `quantity` | anything else                                                                       | `valueQuantity` with `Number()` of the element (rounded to `maxDecimalPlaces`), and `unit`, `system` and `code` from `questionnaire-unit` when it has them. Without a number and a unit, such as for empty text: no answer. |
| other      | Not evaluated.                                                                      |                                                                                                                                                                                                                             |

## Errors and edge cases

| Case                                                                   | Result                                                                             |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| The expression fails to compile or to evaluate                         | Reported to the FHIRPath error handler and counted as an empty result: no answer.  |
| The result is empty                                                    | No answer.                                                                         |
| The expression reads a repetition variable, such as `%row`             | The variable is not bound, so the expression fails: no answer.                     |
| `valueString` is empty                                                 | No answer.                                                                         |
| The item is in a repetition context                                    | Every occurrence gets the same answers, calculated from the whole form.            |
| The item is neither `readOnly` nor hidden                              | Evaluated all the same. What the person types is replaced at the next calculation. |
| The item is not enabled (`enableWhen` false on it or on an item above) | The calculation leaves the answer alone, and the enableWhen handling clears it.    |

## Interactions

- **SDC `calculatedExpression`** on the same item: when it applies it wins. HN-Skjemabygger warns when an item has both.
- **`cqf-expression`** on the same item: see [calculated answers](calculated-answers.md#precedence).
- **Repetition contexts:** the expression sees no repetition variable. On a numeric question that is a repetition context, it replaces the
  element as the answer: every occurrence gets the same value. See [sdf-item-repetition-context](sdf-item-repetition-context.md).
- **Answers per item:** see [calculated answers](calculated-answers.md#answers-per-item).

## Changes from earlier versions

In 26.2.0, compared with 26.0.x:

- it is only evaluated on `integer`, `decimal` and `quantity`. Before, it was evaluated on every item type except `display`, with the legacy
  conversion of that type;
- a non-repeating item without a checkbox control gets only the first answer. Before, it got every value.

## Written by HN-Skjemabygger

- `valueString` with the expression.
- Errors it reports: an empty `valueString`; an item that is not `integer`, `decimal` or `quantity`; an item that is not `readOnly`, also
  when it is hidden (only a warning inside a repetition context); `minValue` or `maxValue` on the item; a linkId in the expression that is
  not in the form; a linkId used twice in the form; an expression that reads any variable other than the built-in ones.
- Warnings: the extension is deprecated; the item also has SDC `calculatedExpression`; the item also has a `cqf-expression`, unless it is a
  `data-receiver` item or a repetition context; a calculated `quantity` without `questionnaire-unit`; the item is in a repeating group that
  is not a repetition context, so every occurrence gets the same answer; the item is in a cycle of calculations that read each other; the
  extension is on the item more than once.

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema evaluate `sdf-calculatedExpression` when the form is sent, and if so with which variables (`%resource`, `%questionnaire`)
  and which conversion?
- Does it accept a calculated decimal without a value when the result is 0 (the legacy default)?

## Example

```json
{
  "linkId": "antall-dager",
  "type": "integer",
  "text": "Antall dager",
  "readOnly": true,
  "extension": [
    {
      "url": "http://ehelse.no/fhir/StructureDefinition/sdf-calculatedExpression",
      "valueString": "%resource.descendants().where(linkId='uker').answer.value * 7"
    }
  ]
}
```

With `uker` = 2, `antall-dager` gets `{ "valueInteger": 14 }`.

## Code and tests

- Code:
  - `src/util/extension.ts` (`getCalculatedExpressionExtension`);
  - `src/util/FhirPathExtensions.ts` (`computeExpression`, `toLegacyAnswers`, `toDecimalAnswer`, `toIntegerAnswer`);
  - `src/util/fhirPathOptions.ts`; `src/util/sdcAnswer.ts` (`createQuantity`).
- Tests: `src/util/__tests__/fhirPathExtensionsCalcualtons-spec.ts`, `src/util/__tests__/fhirPathExtensionsOptions-spec.ts`,
  `src/util/__tests__/fhirPathExtensionsSdcScope-spec.ts`, `src/__blackbox__/PDR-REFERO-001/` (K4, K12, K20).

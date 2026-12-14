# sdc-questionnaire-calculatedExpression

**Canonical URL:** `http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression`

**Status and since:** defined by HL7 SDC. This page defines how refero reads it, which is narrower than SDC. Read by refero from 26.2.0.

**Context:** `Questionnaire.item` of a question type. Not read on `group` and `display`, which have no answer in FHIR R4.

**Cardinality:** 0..1 per item. If there are several, refero uses the first.

**Value:** `valueExpression` (Expression)

| Element      | Card. | Rule                                      |
| ------------ | ----- | ----------------------------------------- |
| `language`   | 1..1  | `text/fhirpath`. refero does not read it. |
| `expression` | 1..1  | FHIRPath, not empty.                      |
| `name`       | 0..0  | Not used. refero ignores it.              |

**Applies only when** the item itself has `readOnly` true or is hidden (`questionnaire-hidden` true, see
[questionnaire-hidden](questionnaire-hidden.md)), and `valueExpression.expression` is not empty. A `readOnly` or hidden group above the item
does not count. On any other item refero does not evaluate it: the answer is the person's, and an
[`sdf-calculatedExpression`](sdf-calculatedExpression.md) or a [`cqf-expression`](cqf-expression.md) on the same item is used instead.

## Summary

The answers of the item are the result of the expression, converted to the item's type. A value that does not fit the type gives no answer,
never a substitute. In a [repetition context](sdf-item-repetition-context.md) the expression sees the repetition variable.

## Processing

1. **When:** in every calculation. See [calculated answers](calculated-answers.md#when-and-against-which-response) for when that is and
   which response the expression sees.
2. **Evaluate** `expression` with FHIRPath (R4 model). The focus is the QuestionnaireResponse; the variables are in
   [expression variables](expression-variables.md).
3. **Convert the result:**
   - If the result is not empty and every element is a response item (an object with a string `linkId`), the answers of those items are
     copied without their nested items. Each answer is kept only if every `value[x]` in it is one the item type takes (see the table below).
   - Otherwise each element is converted on its own, as in the table below. An element that does not convert gives no answer.
4. **Keep** as many answers as the item may hold. See [calculated answers](calculated-answers.md#answers-per-item).
5. **Write** the answers in place of the item's answers. If there are none, the item has no answer; answers that only hold nested items keep
   those.

## Result per item type

| Item type     | A value gives an answer when it is                                                                                         | Answer                                                                                                                                                                        | A copied answer is kept with |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `boolean`     | a boolean                                                                                                                  | `valueBoolean`                                                                                                                                                                | `valueBoolean`               |
| `integer`     | a finite number, or a string that is one (as JavaScript `Number()` reads it after trimming spaces; an empty string is not) | `valueInteger`, rounded to the nearest integer, halves up                                                                                                                     | `valueInteger`               |
| `decimal`     | as for `integer`                                                                                                           | `valueDecimal`, rounded to `maxDecimalPlaces` when the item has it. 0 is a value.                                                                                             | `valueDecimal`               |
| `quantity`    | a Quantity with a finite number in `value`, or a number as for `integer`                                                   | the Quantity as it is; or a Quantity with the number (rounded to `maxDecimalPlaces`) and `unit`, `system` and `code` from the item's `questionnaire-unit` (display as `unit`) | `valueQuantity`              |
| `date`        | a string that is a FHIR `date` (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`)                                                         | `valueDate`. A dateTime is not cut to a date: it gives no answer.                                                                                                             | `valueDate`                  |
| `dateTime`    | a string that is a FHIR `dateTime`: a partial or full date, or a date with a time that has seconds and a time zone         | `valueDateTime`                                                                                                                                                               | `valueDateTime`              |
| `time`        | a string `hh:mm:ss`, with optional fractions of a second                                                                   | `valueTime`                                                                                                                                                                   | `valueTime`                  |
| `string`      | a string, a number or a boolean                                                                                            | `valueString` with the value as text                                                                                                                                          | `valueString`                |
| `text`        | as for `string`                                                                                                            | as for `string`                                                                                                                                                               | `valueString`                |
| `choice`      | an object with a non-empty string `code`                                                                                   | `valueCoding` with the object as it is. It is not checked against the item's options.                                                                                         | `valueCoding`                |
| `open-choice` | a string, or an object with a non-empty string `code`                                                                      | `valueString` for the string, `valueCoding` for the object                                                                                                                    | `valueCoding`, `valueString` |
| `attachment`  | an object                                                                                                                  | `valueAttachment` with the object as it is                                                                                                                                    | `valueAttachment`            |
| `url`         | a string                                                                                                                   | `valueUri`                                                                                                                                                                    | `valueUri`                   |
| `reference`   | an object with `reference` or `display`                                                                                    | `valueReference` with only the fields of a Reference: `id`, `extension`, `reference`, `type`, `identifier` and `display`                                                      | `valueReference`             |
| `group`       | Not evaluated.                                                                                                             |                                                                                                                                                                               |                              |
| `display`     | Not evaluated.                                                                                                             |                                                                                                                                                                               |                              |

## Errors and edge cases

| Case                                                                      | Result                                                                                                                                 |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| The expression fails to compile or to evaluate                            | Reported to the FHIRPath error handler and counted as an empty result.                                                                 |
| The result is empty                                                       | The item has no answer.                                                                                                                |
| A value does not fit the item type                                        | That value gives no answer. The other values are kept, so a repeating item keeps the values that fit.                                  |
| No value fits                                                             | The item has no answer; nested items are kept.                                                                                         |
| A `quantity` from a number, and the item has no `questionnaire-unit`      | `valueQuantity` with only `value`. `unit`, `system` and `code` are left out, as are those the unit does not have.                      |
| The extension has `valueString`, or no `valueExpression.expression`       | Without `valueExpression.expression` the extension is not read. With both, refero evaluates `valueString`. Do not write `valueString`. |
| The item is not enabled (`enableWhen` false on it or on an item above it) | Outside a repetition context the calculation leaves the answer alone, and the enableWhen handling clears it.                           |
| The item repeats, outside a repetition context                            | Every answer goes on one response item. Every occurrence of the linkId in the response gets the same answers.                          |
| The expression reads another calculated item                              | See [calculated answers](calculated-answers.md#when-and-against-which-response): a chain may need more than one change to settle.      |

## Interactions

- **`sdf-calculatedExpression`** on the same item: when this extension applies it wins, and the sdf one is ignored. Otherwise the sdf one is
  used on `integer`, `decimal` and `quantity`.
- **`cqf-expression`** on the same item: see [calculated answers](calculated-answers.md#precedence).
- **Repetition contexts:** inside one, the expression sees the repetition variable. On a question that is a repetition context, the
  expression is evaluated once per element with the variable bound, and every answer is kept. See
  [sdf-item-repetition-context](sdf-item-repetition-context.md).
- **Answers per item** and «Annet»: see [calculated answers](calculated-answers.md#answers-per-item).

## Changes from earlier versions

New in 26.2.0; 26.0.x did not read SDC `calculatedExpression`. During the 26.2.0 betas it was read on every item, and the conversion had no
case for `url` and `reference`. From the decision of 2026-12-09 it is only read on an item that is `readOnly` or hidden, and a value that
does not fit gives no answer.

## Written by HN-Skjemabygger

- `valueExpression` with `language` `text/fhirpath` and `expression`, without `name`.
- Only on an item that is `readOnly` or hidden (`questionnaire-hidden` true). It removes the extension when an item stops being `readOnly`
  or hidden.
- Errors it reports:
  - the extension on an item that is neither `readOnly` nor hidden;
  - the extension on a `group` or `display`;
  - `valueString` without `valueExpression.expression`, or an empty expression;
  - `language` missing or not `text/fhirpath`;
  - an attachment with this extension;
  - an expression that reads a variable no repetition context around the item binds.
- Warnings:
  - both `valueString` and `valueExpression`, since refero evaluates `valueString`;
  - this extension and `sdf-calculatedExpression` on the same item;
  - this extension and a `cqf-expression` on the same item, unless it is a `data-receiver` item or a repetition context;
  - a calculated `quantity` without `questionnaire-unit`;
  - a calculated question in a repeating group that is not a repetition context, so every occurrence gets the same answer;
  - a calculation in a cycle of calculations that read each other;
  - the extension more than once on the item.
- In a repetition context, also the rules in [sdf-item-repetition-context](sdf-item-repetition-context.md#written-by-hn-skjemabygger).

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema trust the calculated answers from the client, or calculate them again? If it calculates, it needs the conversion above,
  including "no answer" for a value that does not fit.
- Does it accept a repeating calculated item outside a repetition context as one response item with several answers? refero writes it so.
- Does it validate a calculated item that is `required` and has no answer, since the person cannot fill it in?
- Does the PDF show a calculated item without an answer as unanswered?

## Example

```json
{
  "linkId": "sum",
  "type": "decimal",
  "text": "Sum",
  "readOnly": true,
  "extension": [
    {
      "url": "http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression",
      "valueExpression": {
        "language": "text/fhirpath",
        "expression": "%resource.descendants().where(linkId='a').answer.value + %resource.descendants().where(linkId='b').answer.value"
      }
    }
  ]
}
```

With `a` = 2 and `b` = 3, `sum` gets `{ "valueDecimal": 5 }`. With `a` = 2 and `b` not answered the result is empty, and `sum` has no
answer.

## Code and tests

- Code:
  - `src/util/extension.ts` (`isSdcCalculationAllowed`, `getCalculatedExpressionExtension`, `getQuestionnaireHiddenExtensionValue`);
  - `src/util/sdcAnswer.ts` (`toSdcAnswer`, `answerFitsItemType`, `createQuantity`);
  - `src/util/FhirPathExtensions.ts` (`fhirPathItemType`, `getExpressionExtension`, `computeExpression`, `answersTheItemHolds`);
  - `src/calculators/calculatedAnswers.ts` (`getCalculatedAnswerUpdates`).
- Tests:
  - `src/util/__tests__/fhirPathExtensionsSdcConversion-spec.ts`, `src/util/__tests__/fhirPathExtensionsSdcScope-spec.ts`,
    `src/util/__tests__/fhirPathExtensionsCalculatedRule-spec.ts`;
  - `src/__blackbox__/PDR-REFERO-001/` (K3, K12, K16, K19, K20).

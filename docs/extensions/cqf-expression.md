# cqf-expression

**Canonical URL:** `http://hl7.org/fhir/StructureDefinition/cqf-expression`

**Status and since:** a FHIR R4 core extension. This page defines how refero reads it on a Questionnaire item: as a copy, the value the
item's answers are copied from. In these docs "copy" means this extension only. Read by refero before 26.0; the `valueExpression` form from
26.2.0.

**Context:** `Questionnaire.item` of a question type. Not read on `group` and `display`, and not on an item that is a
[repetition context](sdf-item-repetition-context.md).

**Cardinality:** 0..1 per item. If there are several, refero uses the first.

**Value:** one of

- `valueString`: a FHIRPath expression. The legacy form, which HN-Skjemabygger writes.
- `valueExpression` (Expression) with `expression` in FHIRPath. `language` and `name` are not read.

If the extension has both, refero uses `valueString`.

**Applies only when** the item is a question that is not a repetition context, and no calculated expression on the item takes precedence
(see [calculated answers](calculated-answers.md#precedence)).

## Summary

The answers of the item are the result of the expression, converted the legacy way. Every value is kept, whatever the control.

## Processing

1. **When:** in every calculation. See [calculated answers](calculated-answers.md#when-and-against-which-response).
2. **Evaluate** the expression with FHIRPath (R4 model). The focus is the QuestionnaireResponse; the variables are `%resource`,
   `%questionnaire` and the repetition variables of the repetition contexts the item is in. See
   [expression variables](expression-variables.md).
3. **Convert the result:**
   - If the result is not empty and every element is a response item, the answers of those items are copied without their nested items,
     whatever their type.
   - Otherwise each element is converted as in the table below.
4. **Write** every answer in place of the item's answers. If there are none, the item has no answer.

## Result per item type

| Item type                        | Answer for each element                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `boolean`                        | `valueBoolean` with the element's truth value (JavaScript `Boolean()`). An empty result gives one answer, `valueBoolean` false. |
| `integer`, `decimal`, `quantity` | As for [`sdf-calculatedExpression`](sdf-calculatedExpression.md#result-per-item-type), with the same options.                   |
| `date`, `dateTime`, `time`       | `valueDate`, `valueDateTime` or `valueTime` with the element as text. Not checked.                                              |
| `string`, `text`                 | `valueString` with the element as text. An object gives the text `[object Object]`.                                             |
| `choice`                         | `valueCoding` with the element as it is. Not checked.                                                                           |
| `open-choice`                    | `valueString` for a string, `valueCoding` with the element as it is for anything else.                                          |
| `attachment`                     | `valueAttachment` with the element as it is.                                                                                    |
| `url`, `reference`               | No answer.                                                                                                                      |
| `group`, `display`               | Not evaluated.                                                                                                                  |

## Errors and edge cases

| Case                                                                   | Result                                                                                                                                       |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| The expression fails to compile or to evaluate                         | Reported to the FHIRPath error handler and counted as an empty result.                                                                       |
| The result is empty                                                    | No answer, except on a `boolean`, which gets false.                                                                                          |
| A value that does not fit the item type                                | Written all the same, as the table says. Use SDC `calculatedExpression` to get no answer instead.                                            |
| The item is in a repetition context                                    | The expression sees the repetition variable. An expression that reads none copies from the whole form, so every occurrence gets every value. |
| The item is not enabled (`enableWhen` false on it or on an item above) | Outside a repetition context the calculation leaves the answer alone, and the enableWhen handling clears it.                                 |
| The item is neither `readOnly` nor hidden                              | Evaluated all the same. What the person types is replaced at the next calculation.                                                           |

## Interactions

- **Calculated expressions** on the same item: see [calculated answers](calculated-answers.md#precedence).
- **Repetition contexts:** not read on the item that has `sdf-item-repetition-context`. A question that is a repetition context and has no
  calculated expression takes each element as `%<name>` would give it with this extension.
- **gtable:** a gtable in which every question column has this extension is read-only. See [gtable](itemControl-gtable.md).
- **«Annet»:** an open-choice copy keeps the «Annet» coding and the free text. See [calculated answers](calculated-answers.md#annet).

## Changes from earlier versions

In 26.2.0, compared with 26.0.x:

- the `valueExpression` form is read too;
- it is no longer evaluated on a group, which has no answer. A version planned for 26.1.0, never released, used it on a group to create
  repetitions; [`sdf-item-repetition-context`](sdf-item-repetition-context.md) does that now;
- an old gtable, whose columns copy lists from the whole form, is shown as one row. See [gtable](itemControl-gtable.md).

## Written by HN-Skjemabygger

- «Hent data fra felt» writes `valueString` `QuestionnaireResponse.descendants().where(linkId='<question>').answer.value`, with the
  itemControl code `data-receiver` and `readOnly` true.
- Errors it reports:
  - the extension on a `group` or `display`, or on a `url` or `reference` question, which gets no answer;
  - the extension on an item that is a repetition context;
  - an attachment with this extension, or any attachment in a repetition;
  - an expression that reads a variable no repetition context around the item binds;
  - a copy with another type, other options or another unit than the question it copies, or that cannot hold as many answers;
  - on a `data-receiver` item: no copy, or a copied question that is not in the form; not `readOnly`; `required`; a score or sum code; an
    `sdf-calculatedExpression` other than the copied question's.
- Warnings:
  - a copy outside a repetition on a question that is neither `readOnly` nor hidden, unless it is a `data-receiver` item;
  - a copy in a repetition on a question that is not `readOnly`;
  - a copy in a repetition that reads no repetition variable;
  - a copy in a repeating group that is not a repetition context, so every occurrence gets the same answer;
  - a copy and a calculated expression on the same item, unless it is a `data-receiver` item or a repetition context;
  - a copied `quantity` without `questionnaire-unit`;
  - a copy in a cycle of calculations that read each other;
  - the extension more than once on the item;
  - a gtable whose columns use this extension and that has no repetition context.

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema trust copied answers from the client, or copy them again?
- Does it accept the values the legacy conversion writes, such as `[object Object]`, `NaN` or a date that is not a FHIR date?

## Example

```json
{
  "linkId": "kopi-av-navn",
  "type": "string",
  "text": "Navn",
  "readOnly": true,
  "extension": [
    {
      "url": "http://hl7.org/fhir/StructureDefinition/cqf-expression",
      "valueString": "QuestionnaireResponse.descendants().where(linkId='kilde').answer.value"
    }
  ]
}
```

With `kilde` answered "Hei", `kopi-av-navn` gets `{ "valueString": "Hei" }`.

## Code and tests

- Code:
  - `src/util/extension.ts` (`getCopyExtension`, `getAnyCopyExtension`, `getCopyExpressionText`);
  - `src/util/FhirPathExtensions.ts` (`getExpressionExtension`, `computeExpression`, `toLegacyAnswers`);
  - `src/util/index.ts` (`isDataReceiver`).
- Tests: `src/util/__tests__/fhirPathExtensions-spec.ts`, `src/util/__tests__/fhirPathExtensionsOpenChoiceCopy-spec.ts`,
  `src/util/__tests__/fhirPathExtensionsDisplay-spec.ts`, `src/__blackbox__/PDR-REFERO-001/` (K5, K14, K15).

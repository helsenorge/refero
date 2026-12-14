# sdf-minvalue and sdf-maxvalue

**Canonical URL:** `http://ehelse.no/fhir/StructureDefinition/sdf-minvalue` and `http://ehelse.no/fhir/StructureDefinition/sdf-maxvalue`.
Note the `ehelse.no` base.

**Status and since:** not in a FHIR profile. This page only defines which variables their expressions see, since that matters for
[repetition contexts](sdf-item-repetition-context.md). Read by refero before 26.0.

**Context:** `Questionnaire.item` shown with a date field: `date`, `dateTime`, and the `year` and `yearMonth` controls.

**Cardinality:** 0..1 each per item. If there are several, refero uses the first.

**Value:** `valueString`: a FHIRPath expression that gives the earliest or latest date allowed.

**Applies only when** `valueString` is not empty. Otherwise refero uses `minValue` or `maxValue`
(`http://hl7.org/fhir/StructureDefinition/minValue`, `.../maxValue`) with `valueDate`, `valueDateTime` or `valueInstant`.

## Summary

The expression is evaluated against the Questionnaire item, not the response. It sees no variables from refero, so it cannot read a
repetition variable, `%resource` or another answer.

## Processing

1. **When:** when the date field is shown, and again if the item changes. Not when answers change.
2. **Evaluate** `valueString` with FHIRPath (R4 model). The focus is a copy of the QuestionnaireItem. refero passes no variables.
3. **Result:** the first element, read as a date. It is the limit of the field.

## Result per item type

Not applicable: the result is a date for every date field.

## Errors and edge cases

| Case                                            | Result                                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| The expression fails                            | Reported to the FHIRPath error handler. The field has no limit.                      |
| The result is empty                             | The field has no limit.                                                              |
| The first element is not a date                 | Reported to the FHIRPath error handler. The field has no limit.                      |
| The expression reads `%row` or another variable | The variable is not bound, so the expression fails: no limit.                        |
| The expression reads the response               | The focus is the item, so it finds no answers: usually an empty result and no limit. |

## Interactions

- [Expression variables](expression-variables.md): these are the only expressions in this folder with the item as focus and no variables.
- Inside a [repetition context](sdf-item-repetition-context.md) the limit is the same in every repetition.

## Changes from earlier versions

Not changed in 26.2.0. From 26.0.6, an expression that gives no date means no limit, instead of an error that stopped the form.

## Written by HN-Skjemabygger

- `valueString` `today()`, or `today() <operator> <number> <unit>`, for example `today() - 18 years`. It removes `minValue` or `maxValue`
  when it writes the matching extension.
- Errors it reports: an expression that reads a variable other than the engine's own (`%context`, `%ucum`, `%factory`), or reads answers
  (`answer` or `QuestionnaireResponse` outside a string), since the field then gets no limit.
- Warnings: either extension more than once on the item.

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema validate the date limits when the form is sent, and with which date for `today()`?

## Example

```json
{
  "linkId": "fodselsdato",
  "type": "date",
  "extension": [{ "url": "http://ehelse.no/fhir/StructureDefinition/sdf-maxvalue", "valueString": "today()" }]
}
```

## Code and tests

- Code: `src/components/formcomponents/date/useMinMaxDate.tsx`, `src/util/fhirpathHelper.ts` (`evaluateFhirpathExpressionToGetDate`).
- Tests: `src/util/__tests__/fhirpathDateLimit-spec.ts`, `src/components/formcomponents/date/__tests__/date-limit-empty-spec.tsx`.

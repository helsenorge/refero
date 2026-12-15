# questionnaire-hidden

**Canonical URL:** `http://hl7.org/fhir/StructureDefinition/questionnaire-hidden`

**Status and since:** a FHIR R4 core extension. This page defines what refero reads from it where the extensions in this folder depend on
it. The SDC rule is new in 26.2.0.

**Context:** `Questionnaire.item`.

**Cardinality:** 0..1 per item. If there are several, refero uses the first.

**Value:** `valueBoolean`.

**Applies only when** `valueBoolean` is true. False, or no value, is the same as no extension.

## Summary

A hidden item is not shown. For the extensions in this folder, being hidden also lets
[SDC `calculatedExpression`](sdc-questionnaire-calculatedExpression.md) apply to the item, and keeps it out of the columns of a
[gtable](itemControl-gtable.md). refero reads it on the item itself only: an item under a hidden group is not shown, since the group is not,
but it does not count as hidden.

## Processing

1. Read the first `questionnaire-hidden` extension on the item. The item is hidden when its `valueBoolean` is true.
2. Where refero uses it:
   - **Showing:** a hidden item, and so everything under it, is not rendered. The code `2` (Kun PDF) in
     `http://helsenorge.no/fhir/CodeSystem/RenderOptions` hides an item the same way.
   - **SDC `calculatedExpression`:** applies on an item that is `readOnly` or hidden. Here only `questionnaire-hidden` counts, not Kun PDF.
   - **gtable columns:** a hidden child, or a child with Kun PDF, is not a column.

## Result per item type

Not applicable: the same for every item type.

## Errors and edge cases

| Case                                       | Result                                                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `valueBoolean` false                       | Not hidden. An SDC `calculatedExpression` on the item does not apply unless it is `readOnly`. |
| The item is under a hidden group           | Not shown, but not hidden for the SDC rule.                                                   |
| A hidden item with `required` true         | Not shown, so not validated.                                                                  |
| A hidden item with a calculated expression | Calculated as any other item; its answer is in the response.                                  |

## Interactions

- [SDC `calculatedExpression`](sdc-questionnaire-calculatedExpression.md): applies on a hidden item.
- [gtable](itemControl-gtable.md): a hidden child is not a column.
- In a [repetition context](sdf-item-repetition-context.md), a hidden question with SDC `calculatedExpression` gets its value per
  repetition, as a `readOnly` one does.

## Changes from earlier versions

In 26.2.0: it lets SDC `calculatedExpression` apply, and a hidden child is not a gtable column. Showing is unchanged.

## Written by HN-Skjemabygger

- It allows SDC `calculatedExpression` on an item that is `readOnly` or hidden, and reports it as an error on any other. Only
  `questionnaire-hidden` counts, not Kun PDF.
- Outside a repetition context it does not warn about a hidden question with a `cqf-expression` that is not `readOnly`.
- It reports an `sdf-calculatedExpression` on an item that is not `readOnly` as an error, also when the item is hidden.
- In a gtable, a hidden or Kun PDF child is not a column. It reports a gtable whose children are all `display`, hidden or Kun PDF as an
  error, and a sort column that is one of them.

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema keep the answers of hidden, calculated items in the stored response and the PDF?
- Does the PDF leave hidden items out, as refero's screen does?

## Example

```json
{
  "linkId": "poengsum",
  "type": "integer",
  "extension": [
    { "url": "http://hl7.org/fhir/StructureDefinition/questionnaire-hidden", "valueBoolean": true },
    {
      "url": "http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression",
      "valueExpression": { "language": "text/fhirpath", "expression": "%resource.descendants().where(linkId='a').answer.value * 2" }
    }
  ]
}
```

`poengsum` is not shown, and is calculated although it is not `readOnly`.

## Code and tests

- Code:
  - `src/util/extension.ts` (`getQuestionnaireHiddenExtensionValue`, `isSdcCalculationAllowed`);
  - `src/util/index.ts` (`isHiddenItem`); `src/hooks/useIsEnabled.ts` (`useCheckIfShown`);
  - `src/components/formcomponents/group/gtable/tableModel.ts` (`getVisibleColumns`).
- Tests: `src/util/__tests__/fhirPathExtensionsSdcScope-spec.ts`, `src/__blackbox__/PDR-REFERO-001/sdc-calc-scope-K19-K20-spec.ts` (K19),
  `src/components/formcomponents/group/gtable/__tests__/tableModel-spec.ts`.

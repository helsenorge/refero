# Expression variables

**Canonical URL:** Not applicable. This page defines the FHIRPath variables refero binds for the expressions in a Questionnaire.

**Status and since:** this page is the definition. `%resource` and `%questionnaire` were bound before 26.2.0. Repetition variables are new
in 26.2.0.

**Context:** every FHIRPath expression refero evaluates for the extensions in this folder.

**Cardinality:** Not applicable.

**Value:** Not applicable.

**Applies only when:** Not applicable.

## Summary

The expressions of the calculation see the QuestionnaireResponse as focus and as `%resource`, the Questionnaire as `%questionnaire`, and the
repetition variable of each [repetition context](sdf-item-repetition-context.md) they are in, except `sdf-calculatedExpression`, which sees
no repetition variable. The date limits see none of these.

| Expression                                                              | Focus                 | `%resource` | `%questionnaire` | Repetition variables                                                           |
| ----------------------------------------------------------------------- | --------------------- | ----------- | ---------------- | ------------------------------------------------------------------------------ |
| [`sdf-item-repetition-context`](sdf-item-repetition-context.md)         | QuestionnaireResponse | yes         | yes              | of the repetition contexts the item is in                                      |
| [SDC `calculatedExpression`](sdc-questionnaire-calculatedExpression.md) | QuestionnaireResponse | yes         | yes              | of the repetition contexts the item is in, and on a repetition context its own |
| [`cqf-expression`](cqf-expression.md)                                   | QuestionnaireResponse | yes         | yes              | of the repetition contexts the item is in; not read on a repetition context    |
| [`sdf-calculatedExpression`](sdf-calculatedExpression.md)               | QuestionnaireResponse | yes         | yes              | none                                                                           |
| [`sdf-minvalue`, `sdf-maxvalue`](sdf-minvalue-maxvalue.md)              | the QuestionnaireItem | no          | no               | none                                                                           |

## Processing

1. refero binds, in this order, so that a later one replaces an earlier one with the same name:
   1. `resource`: the QuestionnaireResponse (a private copy, the same object as the focus);
   2. `questionnaire`: a private copy of the Questionnaire;
   3. the repetition variables, from the outermost repetition context to the innermost.
2. The FHIRPath engine (fhirpath.js) adds its own variables, such as `%context` (the focus), `%ucum` and `%factory`.
3. A repetition context binds its variable for the expressions of everything under it. A repetition context inside another sees the outer
   variable. An inner variable with the same name hides the outer one for everything under the inner item.
4. `sdf-calculatedExpression` gets steps 1.1 and 1.2 only.
5. `sdf-minvalue` and `sdf-maxvalue` get no variables from refero.

## Result per item type

Not applicable.

## Errors and edge cases

| Case                                                                                              | Result                                                                                                                             |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| An expression reads a variable that is not bound                                                  | fhirpath.js fails; refero reports it to the FHIRPath error handler and counts the result as empty.                                 |
| A repetition variable is named `resource` or `questionnaire`                                      | It replaces the built-in variable for every expression under the repetition context. HN-Skjemabygger reports the name as reserved. |
| A repetition variable is named `context`, `ucum` or `factory`                                     | Not defined: which value wins is up to fhirpath.js. HN-Skjemabygger reports the name as reserved.                                  |
| A variable from the SDC `variable` extension (`http://hl7.org/fhir/StructureDefinition/variable`) | Not read. No variable is bound from it.                                                                                            |
| SDC `launchContext` or another SDC way to declare a variable                                      | Not read. No variable is bound from it.                                                                                            |
| An expression changes the objects it reads                                                        | It cannot change the form: `%resource` and `%questionnaire` are private copies.                                                    |

## Interactions

- The response the variables point to is the one from before the calculation. See
  [calculated answers](calculated-answers.md#when-and-against-which-response).
- `enableWhen` is not FHIRPath and sees no variables. See [enableWhen in repetitions](enableWhen-in-repetitions.md).

## Changes from earlier versions

26.2.0 adds the repetition variables. `%resource` and `%questionnaire` are unchanged.

## Written by HN-Skjemabygger

- It treats `resource`, `questionnaire`, `context`, `ucum` and `factory` as built-in.
- Errors it reports:
  - a repetition context named after a built-in variable;
  - an `sdf-item-repetition-context` expression that reads a variable no outer repetition context binds;
  - an SDC `calculatedExpression` or a `cqf-expression` that reads a variable no repetition context around the item binds;
  - a `cqf-expression` on the item with the repetition context itself, since refero does not read it there;
  - an `sdf-calculatedExpression` that reads any variable other than the built-in ones;
  - an `sdf-minvalue` or `sdf-maxvalue` that reads any variable other than `%context`, `%ucum` and `%factory`, or reads answers.
- Warnings: a repetition context whose name hides an outer one.

## Expected of HN-Skjema

Not decided. Open questions:

- If HN-Skjema evaluates expressions, does it bind `%resource`, `%questionnaire` and the repetition variables as above?
- Does HN-Skjema bind `%resource` and `%questionnaire` for `sdf-calculatedExpression`, as refero does?

## Example

The outer repetition context `barn` binds `%row` to each `barn` occurrence. The inner one, `barn.medisiner`, is inside it, so its own
expression can read `%row`. Its items read `%medisin`, and could still read `%row`:

```json
{
  "linkId": "barn-kopi",
  "type": "group",
  "repeats": true,
  "readOnly": true,
  "extension": [
    {
      "url": "http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context",
      "valueExpression": { "name": "row", "language": "text/fhirpath", "expression": "%resource.descendants().where(linkId='barn')" }
    }
  ],
  "item": [
    {
      "linkId": "barn-kopi.medisiner",
      "type": "group",
      "repeats": true,
      "readOnly": true,
      "extension": [
        {
          "url": "http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context",
          "valueExpression": {
            "name": "medisin",
            "language": "text/fhirpath",
            "expression": "%row.descendants().where(linkId='barn.medisin')"
          }
        }
      ],
      "item": [
        {
          "linkId": "barn-kopi.medisiner.navn",
          "type": "string",
          "readOnly": true,
          "extension": [
            {
              "url": "http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression",
              "valueExpression": {
                "language": "text/fhirpath",
                "expression": "%medisin.descendants().where(linkId='barn.medisin.navn').answer.value"
              }
            }
          ]
        }
      ]
    }
  ]
}
```

## Code and tests

- Code:
  - `src/util/fhirpathHelper.ts` (`evaluateOnPrivateCopy`, `evaluateFhirpathExpressionToGetDate`);
  - `src/util/FhirPathExtensions.ts` (`getEnvVars`, `selectRepetitionElements`, `buildRepetitions`, `computeExpression`).
- Tests: `src/util/__tests__/fhirPathExtensionsContext-spec.ts`, `src/util/__tests__/fhirPathExtensionsItemCopy-spec.ts`,
  `src/__blackbox__/PDR-REFERO-001/repetition-groups-K1-K7-K10-K14-spec.ts` (K4, K5). No test covers nested repetition contexts or a name
  that hides another variable; those rules are read from the code.

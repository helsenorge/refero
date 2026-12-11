# sdf-item-repetition-context

`http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context`

**Context:** a `Questionnaire.item` with `repeats` true and `readOnly` true. Without `readOnly` the extension is ignored. **Value:**
`valueExpression` (FHIRPath). `Expression.name` is required.

The expression is evaluated against the QuestionnaireResponse and may return any collection. The item gets one repetition per element, in
the order returned, and is kept up to date as the response changes. The person filling in the form cannot add or delete repetitions.

Select the source with `descendants()`, for example `%resource.descendants().where(linkId='medisin')`, not `repeat(item)`. FHIRPath's
`repeat()` drops elements equal to one it has already found, so source occurrences with the same answers would become one repetition.

For each repetition, the variable named by `Expression.name` is set to that repetition's element. It is visible to every expression on
descendant items (and to `calculatedExpression` on the item itself), as with SDC's `itemPopulationContext`, except
`sdf-calculatedExpression`, which HN-Skjema evaluates without variables.

- **Repeating group:** one group occurrence per element. The children get their values from their own expressions.
- **Repeating question:** one item per element, as for a question the person repeats. The value comes from the question's own
  `calculatedExpression`, evaluated once per element; without one, an element that is a value or an answered question item is used as it is.
  Each item gets all answers the expression returns for the element, whatever the control; an open-choice keeps «Annet» and the free text.
  Copy from a question of the same type and control, so the copy can hold what the source holds. Items nested under the question are
  calculated and shown with the first answer. An element without a value gives an empty item, so the rows line up.

Values are set with SDC `calculatedExpression`. `sdf-calculatedExpression` is a calculated number only (`integer`, `decimal`, `quantity`)
and cannot read the variable. Outside a row source on the question itself, a calculated value gives as many answers as the item may hold
(FHIR R4 `repeats`): all for a checkbox or a repeating item, otherwise the first; for open-choice the «Annet» coding is left out, since the
free text is the answer.

## Content of a repetition is calculated

Every question under the item gets its value from an expression. A question the person answers in a repetition, without an expression, is
not supported: the repetitions are rebuilt when the response changes, so such an answer is not kept. Ask the question where the data is
entered and copy the answer instead. Display items and groups are allowed.

Questions with a `calculatedExpression` should have `readOnly` true, as SDC recommends ("In most cases, 'calculated' answers will be marked
as 'readOnly'"). refero does not make them read-only on its own: `readOnly` is set per item, as in FHIR R4. Skjemabygger checks both rules.

## Example

```json
{
  "linkId": "kopi",
  "type": "group",
  "repeats": true,
  "readOnly": true,
  "extension": [
    {
      "url": "http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context",
      "valueExpression": { "name": "row", "language": "text/fhirpath", "expression": "%resource.descendants().where(linkId='medisin')" }
    }
  ],
  "item": [
    {
      "linkId": "kopi.navn",
      "type": "string",
      "readOnly": true,
      "extension": [
        {
          "url": "http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression",
          "valueExpression": { "language": "text/fhirpath", "expression": "%row.item.where(linkId='medisin.navn').answer.value" }
        }
      ]
    }
  ]
}
```

With itemControl `gtable` on the group, the occurrences are shown as table rows.

## Why not an SDC extension

`cqf-expression` gives the value of the element it sits on, which a group does not have. SDC's `itemPopulationContext` and
`candidateExpression` bind one value per repetition, but only when the form is populated or the user picks a candidate, not live. A named
expression without such a rule is bound to its whole result, so another tool would give every repetition all rows.

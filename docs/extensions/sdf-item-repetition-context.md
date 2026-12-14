# sdf-item-repetition-context

**Canonical URL:** `http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context`

**Status and since:** not yet in a FHIR profile; this page is the definition. Read by refero from 26.2.0.

**Context:** `Questionnaire.item`, at any level: top level, under a group (repeating or not), under a question, and under an item that has
this extension itself. Item type: `group` or a question type. Not for `display`, which FHIR R4 does not let repeat. HN-Skjemabygger does not
allow it on `attachment`.

**Cardinality:** 0..1 per item. If there are several, refero uses the first.

**Value:** `valueExpression` (Expression)

| Element      | Card. | Rule                                                                                                                                                                                                                                                                                                        |
| ------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language`   | 1..1  | `text/fhirpath`. refero does not read it. HN-Skjemabygger always writes it and reports a missing or other value.                                                                                                                                                                                            |
| `expression` | 1..1  | FHIRPath, not empty.                                                                                                                                                                                                                                                                                        |
| `name`       | 1..1  | The [repetition variable](README.md#glossary). A FHIRPath identifier (`[A-Za-z_][A-Za-z0-9_]*`), and not `resource`, `questionnaire`, `context`, `ucum` or `factory`. refero checks neither rule; see [expression variables](expression-variables.md) for what a name that equals a built-in variable does. |

**Applies only when** the item has `repeats` true, `readOnly` true, an `expression` and a `name`. Otherwise refero ignores the extension:
the item is an ordinary item, with the add and delete buttons of a repeating item, and the repetition variable is not bound. An expression
that reads it then fails, is reported to the FHIRPath error handler and counts as an empty result.

## Summary

The item is a repetition context. It gets one repetition per element its expression returns, in the order returned, and the repetitions are
built again every time refero calculates. In repetition _i_, the repetition variable `%<name>` is element _i_. The person cannot add or
delete repetitions, and everything in a repetition gets its value from an expression.

Why not an SDC extension: `cqf-expression` gives the value of the element it sits on, which a group does not have. SDC's
`itemPopulationContext` and `candidateExpression` bind one value per repetition, but only when the form is populated or the user picks a
candidate, not live. A named expression without such a rule is bound to its whole result, so another tool would give every repetition all
the elements.

## Processing

1. **When:**
   - when refero makes a new QuestionnaireResponse (no response was passed in), after the calculated answers outside repetition contexts are
     written;
   - in every calculation after the person changes an answer.

   A response passed in to refero is used as it is until the first change.

2. **Evaluate** `expression` with FHIRPath (R4 model):
   - the focus is the QuestionnaireResponse;
   - the variables are `%resource` (the QuestionnaireResponse), `%questionnaire` (the Questionnaire) and the repetition variable of every
     repetition context the item is in;
   - the response is the one from before this calculation. A source that reads calculated values therefore lags one change behind, unless
     the application turns on the `resolveExpressionChains` option, which repeats the calculation until the response stops changing.

3. **Result:** a collection of N elements of any kind: response items, answers or plain values. The order is kept. Equal elements are not
   merged: each gives a repetition.
4. **Build** N new occurrences of the item. Occurrence _i_ is built from nothing, with `%<name>` bound to element _i_. Its shape is in
   "Result per item type".
   - **Group:** one response item per child, in questionnaire order. Each child gets its value from its own expressions, evaluated with the
     variable bound. A child that is a repetition context itself gets its own repetitions: the outer variable stays bound, and an inner
     variable with the same name hides the outer one.
   - **Question:** the answers are the result of the question's own calculated expression, evaluated with the variable bound: SDC
     `calculatedExpression`, or else `sdf-calculatedExpression` on `integer`, `decimal` and `quantity`, which does not see the variable.
     Without a calculated expression, the element itself is used, as a `cqf-expression` `%<name>` would give it: the answers of a response
     item (without their nested items), or a plain value converted the [`cqf-expression` way](cqf-expression.md#result-per-item-type). A
     `cqf-expression` on the question itself is not read. Every answer that has a value is kept, whatever the control. The items nested
     under the question are built once, with the variable bound, and placed under the first answer.
5. **enableWhen:** an item at any depth in a repetition whose `enableWhen` is false there loses its answers, and when the item with this
   extension is off itself, one occurrence (or `questionnaire-minOccurs`) is kept with no answers. See
   [enableWhen in repetitions](enableWhen-in-repetitions.md).
6. **Replace** the occurrences of the item under its parent with the N new ones. They take the place of the first old occurrence. If there
   was none, they go before the first sibling that comes later in the questionnaire, or last. Under a question, the parent is the question's
   first answer.

N = 0 gives no occurrence of the item. An occurrence carries only `linkId`, `text` and its content. Nothing in the response marks it as
built from an expression.

## Result per item type

| Item type    | Occurrence                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `group`      | `{ linkId, text, item }`. `text` only when the item has text; `item` only when the item has children.                             |
| a question   | `{ linkId, text, answer }`, with every answer that has a value. The nested items go under `answer[0].item`.                       |
| a question   | `{ linkId, text }` when the element gives no answer. The occurrence then has no nested items either, so table rows still line up. |
| `display`    | Not defined.                                                                                                                      |
| `attachment` | Not defined. HN-Skjemabygger reports it as an error.                                                                              |

## Errors and edge cases

| Case                                                                                     | Result                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| The expression fails to compile or to evaluate                                           | Reported to the FHIRPath error handler (`setFhirPathErrorHandler`) and counted as an empty result: no occurrences.                      |
| `repeats`, `readOnly`, `name` or `expression` is missing                                 | The extension is ignored (see "Applies only when").                                                                                     |
| `language` is missing or not `text/fhirpath`                                             | refero evaluates the expression as FHIRPath anyway.                                                                                     |
| `questionnaire-minOccurs`, `questionnaire-maxOccurs` or `required` on the item           | Not applied to the number of occurrences.                                                                                               |
| A question the person answers inside a repetition                                        | Not supported: the answer is gone after the next calculation.                                                                           |
| A child that repeats, without its own repetition context                                 | One occurrence per repetition, which the person cannot add to.                                                                          |
| The source is selected with a FHIRPath function that drops equal elements, as `repeat()` | Equal source occurrences become one repetition. An implementation must not merge equal elements; select with `descendants()`.           |
| The item is under a repeating group that is not a repetition context                     | Every occurrence of that group gets the same repetitions, since the expression has no variable that tells it which occurrence it is in. |
| The parent is a question with several answers                                            | The occurrences are placed under its first answer only.                                                                                 |
| A child question that has nested items and no value                                      | Keeps an answer without a value that holds the nested items, as in a new response.                                                      |

## Interactions

- **SDC `calculatedExpression`** on a descendant, or on the question itself, sees the variable. It is only evaluated on an item that is
  `readOnly` or hidden, so a calculated question in a repetition must be one of the two. See
  [sdc-questionnaire-calculatedExpression](sdc-questionnaire-calculatedExpression.md).
- **`cqf-expression`** on a descendant sees the variable. On the item that has this extension it is not read. On a descendant that has a
  calculated expression too, the calculated expression is used, unless the application sets `expressionPriority` to `copy-first`. See
  [calculated answers](calculated-answers.md#precedence).
- **`sdf-calculatedExpression`** does not see the variable, only `%resource` and `%questionnaire`. On a numeric question that has this
  extension, it gives every occurrence the same value, calculated from the whole form.
- **`sdf-minvalue` and `sdf-maxvalue`** do not see the variable. See [sdf-minvalue and sdf-maxvalue](sdf-minvalue-maxvalue.md).
- **Answers per child:** a calculated child that is a checkbox or repeats gets every answer, in one response item; any other calculated
  child gets the first. A child with `cqf-expression` gets every answer. See [calculated answers](calculated-answers.md#answers-per-item).
- **itemControl `gtable`** on a group that is a repetition context shows the occurrences as rows of a read-only table that can be sorted.
  See [gtable](itemControl-gtable.md).
- **Buttons:** no add or delete button is shown for the item.

## Changes from earlier versions

New in 26.2.0. A version planned for 26.1.0, which was never released, used `cqf-expression` on a group as the source; refero no longer
reads that. During the 26.2.0 betas a repeating question first got one item with one answer per element, then one item per element with only
the first answer; now each item gets every answer of its element.

## Written by HN-Skjemabygger

- **On the item:** `repeats` true, `readOnly` true, and the extension with:
  - `name` `row`. The author can rename it, and the builder then renames the variable in the SDC `calculatedExpression` of the item and the
    items under it;
  - `language` `text/fhirpath`;
  - `expression` `%resource.descendants().where(linkId='<source>')`, where the source is any group outside the item, or for a question a
    question of the same type.
- **On each question in the repetition:** `readOnly` true or hidden, and SDC `calculatedExpression` with one of:
  - `%row.descendants().where(linkId='<question>').answer.value`, for a question of the same type in the source group;
  - `%row.answer.value`, when the source is a question;
  - `%row.descendants().where(linkId='<question>').answer.value.title`, to copy an attachment's file name into a `string` or `text`.
- **Errors it reports:**
  - `repeats`, `readOnly`, `expression` or `name` missing;
  - a name that is not a FHIRPath identifier, or is reserved (`resource`, `questionnaire`, `context`, `ucum`, `factory`);
  - `language` missing or not `text/fhirpath`;
  - the extension on a `display` item;
  - a `cqf-expression` on the item with the extension, which refero does not read there;
  - no `questionnaire-maxOccurs`. The builder requires it on every repeating item, a repetition context too;
  - a question in a repetition without SDC `calculatedExpression` or `cqf-expression`, unless it is a repetition context itself;
  - an expression that reads a variable no repetition context around it binds: the extension's own expression, SDC `calculatedExpression` or
    `cqf-expression`;
  - a question that copies its value from the source with another type, other options or another unit than the source, or that cannot hold
    as many answers as the source;
  - an attachment in a repetition, or an attachment with this extension or an expression.
- **Warnings:**
  - a name that hides an outer one;
  - a linkId in the expression that is not in the form;
  - an expression that selects with `repeat()`, which merges equal elements;
  - `questionnaire-minOccurs` or `required` on the item, which refero does not apply. There is no such warning for
    `questionnaire-maxOccurs`, since the builder requires it;
  - the item is under a repeating group that is not a repetition context;
  - the parent is a question that can have several answers;
  - a repeating group in a repetition without its own repetition context;
  - a question in a repetition with `sdf-calculatedExpression` or `cqf-expression` that is not `readOnly`;
  - an `enableWhen` in a repetition that points outside it;
  - a `cqf-expression` in a repetition that reads no repetition variable;
  - the extension more than once on the item.
- It allows nested items under a repeating question only when the question is a repetition context.

## Expected of HN-Skjema

Not decided. Open questions:

- Does HN-Skjema accept 0..N occurrences of the item in a submitted response, whatever `questionnaire-minOccurs`, `questionnaire-maxOccurs`
  and `required` say?
- Does it trust the occurrences from the client, or evaluate the expression again? If it evaluates, it needs the processing above, a
  FHIRPath engine that does not merge equal elements, and the same response refero used (from before the calculation).
- Does it accept a question occurrence with several answers when the question has no checkbox control?
- Does the PDF show the occurrences as they are stored, in the stored order? The table on screen may sort them.

## Example

The item below repeats the source group `medisin`, which has the string `medisin.navn`:

```json
{
  "linkId": "kopi",
  "type": "group",
  "text": "Medisiner",
  "repeats": true,
  "readOnly": true,
  "extension": [
    {
      "url": "http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context",
      "valueExpression": {
        "name": "row",
        "language": "text/fhirpath",
        "expression": "%resource.descendants().where(linkId='medisin')"
      }
    }
  ],
  "item": [
    {
      "linkId": "kopi.navn",
      "type": "string",
      "text": "Navn",
      "readOnly": true,
      "extension": [
        {
          "url": "http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression",
          "valueExpression": {
            "language": "text/fhirpath",
            "expression": "%row.descendants().where(linkId='medisin.navn').answer.value"
          }
        }
      ]
    }
  ]
}
```

When `medisin` is answered twice, first "Paracet" and then without a name, the response has these occurrences of `kopi`:

```json
[
  { "linkId": "kopi", "text": "Medisiner", "item": [{ "linkId": "kopi.navn", "text": "Navn", "answer": [{ "valueString": "Paracet" }] }] },
  { "linkId": "kopi", "text": "Medisiner", "item": [{ "linkId": "kopi.navn", "text": "Navn" }] }
]
```

## Code and tests

- Code:
  - `src/util/extension.ts` (`getRepetitionContextExtension`, `getItemCopyVariableName`, `isItemCopyTarget`);
  - `src/util/FhirPathExtensions.ts` (`selectRepetitionElements`, `buildRepetitions`, `answersForElement`, `withoutDisabledAnswers`,
    `collectRepetitions`, `applyRepetitions`, `withRepetitionsApplied`);
  - `src/workers/helpers.ts` (`calculateWithEngine`), `src/calculators/runFhirPathUpdater.ts`, `src/reducers/form.ts`
    (`processReplaceRepetitions`);
  - `src/util/index.ts` (`shouldRenderRepeatButton`), `src/util/refero-core.ts` (`shouldRenderDeleteButton`).
- Tests:
  - `src/__blackbox__/PDR-REFERO-001/` (K1 to K11, K14, K17, K18);
  - `src/util/__tests__/fhirPathExtensionsItemCopy-spec.ts`, `src/util/__tests__/fhirPathExtensionsItemCopyEnableWhen-spec.ts`.

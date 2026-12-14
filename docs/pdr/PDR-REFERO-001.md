# PDR-REFERO-001: Repetitions from an expression (sdf-item-repetition-context)

## Status

**Implementert (2026-12-14), in 26.2.0, which is not released yet.** Foreslått 2026-11-25. No ADR: the change is to the form format refero
reads, not to storage, hosting or integrations.

## Who asked for it

Reuben Ringdal, 2026-11-25, after checking the first version of repetition contexts on `rubenr/gtable-view` against FHIR R4 and SDC. It is
for migrating the existing gtable forms to the new table, where rows cannot get mixed up.

## Problem

The first version of repetition contexts, planned for 26.1.0 and never released, and the new gtable (26.2.0) used `cqf-expression` on a
group to select the repetitions, and `cqf-expression` on the questions for the values. Neither follows the spec:

- R4 defines `cqf-expression` as the value of the element it sits on. On a group that has no meaning, and the SDC profiles only use it on
  single values (`minValue`, `minOccurs`, `item.text` and so on). SDC's mechanism for calculated answers is `calculatedExpression`.
- SDC binds a named expression to its whole result for descendant items. Only `itemPopulationContext` and `candidateExpression` bind one
  value per group repetition, and both run once at population, not live. Another SDC tool would bind `%row` to every row at once.

Nothing was released, so the format could still change without migrating published forms.

## Users

Form authors who build tables and lists from answers given earlier in the form, and the people filling in those forms.

## Goals

The acceptance criteria are in [PDR-REFERO-001.aksept.md](PDR-REFERO-001.aksept.md).

What weighs most: one value per repetition, so answers never move to another row (K3, K8), and every gtable is shown by the new table (K13).

## Non-goals

- Publishing the extension in the sdf profile. Until then, [docs/extensions](../extensions/README.md) is the definition.
- Migrating the gtable forms. The old gtable renderer is deleted in 26.2.0; no form reaches it since 2026-12-01.
- Changing `cqf-expression` value copy on questions outside repetition contexts. Note (Reuben Ringdal, 2026-12-01): a copy is now also read
  in the `valueExpression` form, the one R4 defines, everywhere, not only in repetition contexts. No form uses that form today (0 of 212
  files with `cqf-expression` in Skjemadefinisjoner), so no existing form changes.

HN-Skjemabygger support for the extension and SDC `calculatedExpression`, a non-goal at first, is done on its branch `feature/gtable`.

## Solution, from the user's side

A repeating group or question gets `sdf-item-repetition-context` and becomes a repetition context. Its expression selects what the
repetitions are made from, and `Expression.name` names the variable each repetition sees. The children get their values with SDC
`calculatedExpression`, which is only evaluated on an item that is `readOnly` or hidden. The expressions under the item can read the
variable, except `sdf-calculatedExpression` and the date limits `sdf-minvalue` and `sdf-maxvalue`. The item must be `readOnly`; the person
cannot add or delete repetitions. See [sdf-item-repetition-context](../extensions/sdf-item-repetition-context.md) and the other pages in
[docs/extensions](../extensions/README.md).

Decisions (Reuben Ringdal, 2026-11-25, with later changes dated):

- Name `sdf-item-repetition-context`, after SDC's `itemPopulationContext` and `itemExtractionContext`.
- The expression may return any collection.
- Allowed on repeating groups and repeating questions. On a question, each element gets its own item, with every answer its own
  `calculatedExpression` gives, evaluated once per element, whatever the control; an open-choice keeps «Annet» and the free text. Changed
  from the first answer only, since a checkbox in a repetition context lost all but one ticked option; the builder requires the question to
  have the same type as its source (Reuben Ringdal, 2026-12-07). Changed from one item with one answer per element, since HN-Skjema and
  refero's own input count a repeating question's repetitions as items (Reuben Ringdal, 2026-12-02). Items nested under the answers of such
  a question were not supported, since refero rendered every answer's nested items as the first answer's (Reuben Ringdal, 2026-11-25).
  Fixed: refero's paths keep the index of a nested item, so each answer shows its own nested items (K17, Reuben Ringdal, 2026-12-04).
- The variable is visible to the expressions on descendant items, except `sdf-calculatedExpression`. The date limits `sdf-minvalue` and
  `sdf-maxvalue` do not see it either, since they are evaluated against the question, not the response.
- Calculated values follow HN-Skjema and FHIR R4 (Reuben Ringdal, 2026-12-03). `sdf-calculatedExpression` is a number: it only counts on
  `integer`, `decimal` and `quantity`, and sees no repetition variable (`%resource` and `%questionnaire` are still bound). A calculated
  value gives all answers to a checkbox or a repeating item, otherwise the first; for open-choice the «Annet» coding is left out, since in
  R4 the free text is the answer. A repetition context on a question keeps every answer of its element instead (Reuben Ringdal, 2026-12-07).
- Without `readOnly` the extension is ignored.
- refero reads SDC `calculatedExpression`. If an item has both SDC and sdf `calculatedExpression`, SDC wins. First decided as "everywhere";
  narrowed on 2026-12-09, see below.
- The unreleased `cqf-expression` on groups is dropped.
- Every gtable group goes to the new table. An old gtable (no repetition context, columns that copy flat lists) shows its own occurrence as
  one row, with the copied lists in the cells, until the form is migrated; the old table is no longer used (Reuben Ringdal, 2026-12-01).
  This replaces the decision of 2026-11-25 to keep the old table for old gtables.
- The content of a repetition is calculated: every question under the item gets its value from an expression. Answers the person gives
  inside a repetition are not supported; such a question is asked where the data is entered. Keeping per-repetition answers tied to the
  source element is a possible later task (Reuben Ringdal, 2026-11-25).
- An SDC `calculatedExpression` is only evaluated on an item that is itself `readOnly` or hidden (`questionnaire-hidden` true); on any other
  item the answer is the person's (K19). A value that does not fit the item type gives no answer, never a substitute such as 0 or false;
  `sdf-calculatedExpression` and `cqf-expression` keep their conversion (K20). Decided by Reuben Ringdal with David Alexander Ranvig,
  2026-12-09. This replaces "questions with a `calculatedExpression` should be `readOnly` (SDC); refero does not force it".
- A repetition context follows enableWhen like any other item; rows come back from the source when it is turned on again (K21, Reuben
  Ringdal, 2026-12-14).

## Concept budget

| Concept                                                                               | Why nothing existing fits                                                                             |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Extension `http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context` | No R4 or SDC extension creates repetitions live from the response and binds one value per repetition. |
| Support for SDC `sdc-questionnaire-calculatedExpression`                              | Not new to FHIR; new to refero, which only read `sdf-calculatedExpression`.                           |

## Success measures

The old gtable forms can be migrated one by one, and a migrated form gives the same rows as the old one, with no row mix-ups.

## Rollout

No switch: the new path only runs for forms that use the extension. No log watch after release (owner's decision, 2026-11-25).

## Open points

- **DONE:** HN-Skjemabygger authors the extension and SDC `calculatedExpression` (branch `feature/gtable`).
- **OPEN:** what HN-Skjema expects: whether it accepts the occurrences, trusts or recalculates them, and how the PDF shows them. The
  questions are listed under "Expected of HN-Skjema" on each page in [docs/extensions](../extensions/README.md).

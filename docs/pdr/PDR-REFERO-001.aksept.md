# Acceptance criteria: PDR-REFERO-001

Godkjent av: Reuben Ringdal, 2026-11-25 (intervju); 2026-12-14 (K11, K17, K21)

The criteria are the contract for the black box tests (ADR-SKILLS-008). Each criterion has status `test` or `manuell: <reason>`. If a
criterion changes, it is written in the changelog at the bottom before the test changes.

Each criterion has an id (`K1`, `K2` …), Gitt, Når and Så, and a status. A test names both the PDR id and the criterion
(`K5 (PDR-REFERO-001)`). `grensesnitt` means the QuestionnaireResponse refero produces for a Questionnaire; `brukerflate` means the rendered
form.

Terms used below:

- **The extension**: `http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context` with a `valueExpression` (`language`
  `text/fhirpath`, `name` `row`).
- **SDC calc**: `http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression` with a `valueExpression`.
- **sdf calc**: `http://ehelse.no/fhir/StructureDefinition/sdf-calculatedExpression` with a `valueString`.
- **The medicine data**: a repeating group `medisin` with the strings `medisin.navn` and `medisin.dose`, answered twice: "Paracet" / "1 g"
  and "Ibux" / "400 mg".

## K1: A group gets one repetition per selected item

- **Gitt** the medicine data, and a repeating group `kopi` with `readOnly` true and the extension with expression
  `%resource.descendants().where(linkId='medisin')`,
- **når** the response is calculated,
- **så** the response has two occurrences of `kopi`, in the same order as the two `medisin` occurrences.

Status: `test` Nivå: `grensesnitt`

## K2: The repetitions follow the source

- **Gitt** K1,
- **når** a third `medisin` is answered, and then the first `medisin` is removed,
- **så** `kopi` has three occurrences after the first change and two after the second, matching the `medisin` occurrences each time.

Status: `test` Nivå: `grensesnitt`

## K3: SDC calc in a repetition reads its own row

- **Gitt** K1, where `kopi` has a readOnly string child `kopi.navn` with SDC calc `%row.item.where(linkId='medisin.navn').answer.value`, and
  the second `medisin` has no answer to `medisin.navn`,
- **når** the response is calculated,
- **så** the first `kopi` has `kopi.navn` "Paracet" and the second `kopi` has no answer to `kopi.navn`; no value moves to another
  occurrence.

Status: `test` Nivå: `grensesnitt`

## K4: SDC calc in a repetition reads its own row, sdf calc does not

- **Gitt** K1, where `kopi` has a readOnly string child `kopi.dose` with SDC calc `%row.item.where(linkId='medisin.dose').answer.value`, and
  an integer child `kopi.lengde` with sdf calc `%row.item.where(linkId='medisin.dose').answer.value.length()`,
- **når** the response is calculated,
- **så** the two `kopi` occurrences have `kopi.dose` "1 g" and "400 mg", and `kopi.lengde` has no answer: sdf calc is evaluated without
  variables, as in HN-Skjema (changed from sdf calc reading the row, Reuben Ringdal, 2026-12-03).

Status: `test` Nivå: `grensesnitt`

## K5: Other expressions under the item see the row

- **Gitt** K1, where `kopi` has a string child `kopi.kopiert` with a `cqf-expression` (`valueExpression`)
  `%row.item.where(linkId='medisin.navn').answer.value`,
- **når** the response is calculated,
- **så** the two `kopi` occurrences have `kopi.kopiert` "Paracet" and "Ibux".

Status: `test` Nivå: `grensesnitt`

## K6: Plain values give one repetition each

- **Gitt** the medicine data, and a repeating readOnly group `navneliste` with the extension
  `%resource.descendants().where(linkId='medisin.navn').answer.value` and a readOnly string child `navneliste.navn` with SDC calc `%row`,
- **når** the response is calculated,
- **så** `navneliste` has two occurrences with `navneliste.navn` "Paracet" and "Ibux".

Status: `test` Nivå: `grensesnitt`

## K7: An empty result gives no repetitions

- **Gitt** K1, but with the expression `%resource.descendants().where(linkId='finnes-ikke')`,
- **når** the response is calculated,
- **så** the response has no occurrence of `kopi`.

Status: `test` Nivå: `grensesnitt`

## K8: A repeating question gets one item per element, with its own details

- **Gitt** the medicine data, and a repeating readOnly string question `alle-medisiner` with the extension
  `%resource.descendants().where(linkId='medisin')`, SDC calc `%row.item.where(linkId='medisin.navn').answer.value`, and a nested readOnly
  string question `alle-medisiner.dose` with SDC calc `%row.item.where(linkId='medisin.dose').answer.value`,
- **når** the response is calculated,
- **så** `alle-medisiner` has two items with one answer each, "Paracet" with nested `alle-medisiner.dose` "1 g", and "Ibux" with nested
  `alle-medisiner.dose` "400 mg".

Status: `test` Nivå: `grensesnitt`

## K9: A repeating question without its own calc uses the elements

- **Gitt** the medicine data, and a repeating readOnly string question `navn-kopi` with the extension
  `%resource.descendants().where(linkId='medisin.navn')` and no calc,
- **når** the response is calculated,
- **så** `navn-kopi` has two items, "Paracet" and "Ibux"; with the expression `%resource.descendants().where(linkId='medisin')` instead
  (groups, which have no answer) it has two empty items.

Status: `test` Nivå: `grensesnitt`

## K10: Without readOnly the extension is ignored

- **Gitt** K1, but `kopi` has no `readOnly`,
- **når** the response is calculated,
- **så** `kopi` has the occurrences the response already had (one in a new response), not one per `medisin`.

Status: `test` Nivå: `grensesnitt`

## K11: No add or delete buttons

- **Gitt** the form from K1, and the medicine data with a repeating readOnly string question `alle-medisiner` with the extension
  `%resource.descendants().where(linkId='medisin')` and SDC calc `%row.item.where(linkId='medisin.navn').answer.value`,
- **når** each form is shown,
- **så** there is no button to add a `kopi` or an `alle-medisiner`, and no button to delete one.

Status: `test` Nivå: `brukerflate`

## K12: SDC calc works outside repetitions

- **Gitt** a readOnly decimal question `sum` with SDC calc
  `%resource.descendants().where(linkId='a').answer.value + %resource.descendants().where(linkId='b').answer.value`, and decimal questions
  `a` = 2 and `b` = 3,
- **når** `b` is changed to 5,
- **så** `sum` is 5 before the change and 7 after it. If `sum` also has an sdf calc, the SDC calc decides the value.

Status: `test` Nivå: `grensesnitt`

## K13: A gtable goes to the right table

- **Gitt** a group with itemControl `gtable` and the setup from K1, and a second gtable group without the extension whose columns are
  questions with `cqf-expression` copying lists from the whole response,
- **når** the form is shown,
- **så** both are shown by the new table: the first with one row per `kopi` occurrence, the second with one row (its own occurrence) whose
  cells hold the copied lists.

Status: `test` Nivå: `brukerflate`

## K14: cqf-expression on a group creates no repetitions

- **Gitt** K1, but the group has a `cqf-expression` with the same expression instead of the extension,
- **når** the response is calculated,
- **så** `kopi` has the occurrences the response already had, not one per `medisin`.

Status: `test` Nivå: `grensesnitt`

## K15: Value copy on a question is unchanged

- **Gitt** a string question `kopi-av-navn`, outside any repetition, with `cqf-expression` (`valueString`)
  `QuestionnaireResponse.descendants().where(linkId='kilde').answer.value`, and a string question `kilde` answered "Hei",
- **når** the response is calculated,
- **så** `kopi-av-navn` has the answer "Hei".

Status: `test` Nivå: `grensesnitt`

## K16: A calculated value gives as many answers as the item may hold

- **Gitt** a choice checkbox `niva` answered "Lav" and "Høy", an open-choice `annet` answered «Annet» with the text "Svært høy", and
  readOnly items with SDC calc: a choice `ett-niva` and a choice checkbox `alle-niva`, both
  `%resource.descendants().where(linkId='niva').answer.value`, and an open-choice `annet-kopi` with
  `%resource.descendants().where(linkId='annet').answer.value`,
- **når** the response is calculated,
- **så** `ett-niva` has "Lav" only, `alle-niva` has "Lav" and "Høy", and `annet-kopi` has the text "Svært høy" only, without «Annet».

Status: `test` Nivå: `grensesnitt`

## K17: The nested items of a repeating question are shown with their own row

- **Gitt** K8 (`alle-medisiner` with the nested `alle-medisiner.dose`),
- **når** the form is shown,
- **så** the doses are shown in the order of their rows, "1 g" with Paracet and "400 mg" with Ibux, each once.

One item with several answers:

- **Gitt** K8, and a stored response where one `alle-medisiner` item holds both answers, "Paracet" with the nested `alle-medisiner.dose` "1
  g" and "Ibux" with "400 mg",
- **når** the form is shown,
- **så** the answers are shown once, "Paracet, Ibux", followed by the doses in the order of the answers, "1 g" and "400 mg", each once.

Editing:

- **Gitt** a repeating readOnly string question `alle-medisiner` without the extension, with a nested string question `alle-medisiner.dose`
  that is not readOnly and has no calc, and a stored response where one `alle-medisiner` item holds the answers "Paracet" and "Ibux", each
  with its own `alle-medisiner.dose`, "1 g" and "400 mg",
- **når** the person changes the dose shown with Ibux to "500 mg",
- **så** the response has "1 g" under Paracet and "500 mg" under Ibux, and the form shows "1 g" and "500 mg", each in its own field.

Status: `test` Nivå: `brukerflate`

## K18: A repeating question with a row source gets every answer of its row

- **Gitt** a repeating group `barn` with a choice checkbox `barn.sykdom`, answered once with "Astma" and "Diabetes", and a repeating
  readOnly choice `kopi` with the extension with expression `%resource.descendants().where(linkId='barn')` and SDC calc
  `%row.item.where(linkId='barn.sykdom').answer.value`,
- **når** the response is calculated,
- **så** `kopi` has one item, with the answers "Astma" and "Diabetes".

Status: `test` Nivå: `grensesnitt`

## K19: SDC calc only on a readOnly or hidden item

- **Gitt** decimal questions `a` = 2 and `b` = 3, and three decimal questions with SDC calc
  `%resource.descendants().where(linkId='a').answer.value + %resource.descendants().where(linkId='b').answer.value`: `låst` with `readOnly`
  true, `skjult` hidden (`questionnaire-hidden` true) without `readOnly`, and `fri` with neither,
- **når** the person types 10 in `fri`, and then `b` is changed to 5,
- **så** `låst` and `skjult` are 5 before the change and 7 after it, and `fri` is 10 both times: an SDC calc on an item that is neither
  readOnly nor hidden is not evaluated.

Status: `test` Nivå: `grensesnitt`

## K20: An SDC value that does not fit the item type gives no answer

- **Gitt** a string question `tekst` answered "abc", and readOnly items with SDC calc
  `%resource.descendants().where(linkId='tekst').answer.value`: an integer `heltall`, a decimal `desimal`, a boolean `sant`, a date `dato`
  and a choice `valg`; and a readOnly boolean `tom` with SDC calc `%resource.descendants().where(linkId='finnes-ikke').answer.value`,
- **når** the response is calculated,
- **så** none of `heltall`, `desimal`, `sant`, `dato`, `valg` and `tom` has an answer: a value that cannot be converted to the item type,
  and an empty result, give no answer, not a substitute such as 0 or false. sdf calc and cqf-expression are unchanged.

Status: `test` Nivå: `grensesnitt`

## K21: A repetition context follows enableWhen

- **Gitt** a boolean `vis-kopi` answered true; a repeating group `medisin` answered twice, "Paracet" with the decimal `medisin.antall` 1,
  the boolean `medisin.vis-dose` true and the string `medisin.dose` "1 g", and "Ibux" with 2, false and "400 mg"; a repeating readOnly group
  `kopi` with the extension with expression `%resource.descendants().where(linkId='medisin')`, enableWhen `vis-kopi` = true, and readOnly
  children with SDC calc from the row (`%row.item.where(linkId='medisin.<name>').answer.value`): `kopi.navn`, `kopi.antall`,
  `kopi.vis-dose`, and `kopi.dose` with enableWhen `kopi.vis-dose` = true; and outside `kopi` a readOnly decimal `sum` with SDC calc
  `%resource.descendants().where(linkId='kopi.antall').answer.value.sum()`,
- **når** the response is calculated,
- **så** `kopi` has two occurrences, "Paracet" and "Ibux"; `kopi.dose` is "1 g" in the Paracet row and has no answer in the Ibux row; and
  `sum` is 3.
- **når** `vis-kopi` is then changed to false,
- **så** `kopi` has one occurrence without values; a checkbox reads false, as everywhere in the form. `sum` has no answer: it reads no
  hidden rows.
- **når** `vis-kopi` is then changed to true again,
- **så** `kopi` has the two rows again with their values from `medisin`, and `sum` is 3.

Status: `test` Nivå: `grensesnitt`

## Changelog

| Date       | Who            | Change                                                                                                                                                                                                                                                                     |
| ---------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-25 | Reuben Ringdal | First version                                                                                                                                                                                                                                                              |
| 2026-12-01 | Reuben Ringdal | K13: an old gtable goes to the new table and shows one row until the form is migrated; the old table is no longer used                                                                                                                                                     |
| 2026-12-01 | Reuben Ringdal | Terms and criteria select with `descendants()`, not `repeat(item)`, which drops equal source occurrences                                                                                                                                                                   |
| 2026-12-02 | Reuben Ringdal | K8, K9: a repeating question gets one item per element, not one answer per element                                                                                                                                                                                         |
| 2026-12-03 | Reuben Ringdal | K4: SDC calc reads the row, sdf calc does not; K16: a calculated value gives as many answers as the item may hold                                                                                                                                                          |
| 2026-12-04 | Reuben Ringdal | K17: the nested items of a repeating question are shown with their own row                                                                                                                                                                                                 |
| 2026-12-07 | Reuben Ringdal | K18: a repeating question with a row source gets every answer of its row, not only the first                                                                                                                                                                               |
| 2026-12-09 | Reuben Ringdal | Decided with David Alexander Ranvig 2026-12-09: an SDC calc is only evaluated on an item that is itself readOnly or hidden (new K19), and a value that does not fit the item type gives no answer (new K20). K3, K4, K6, K8 and K12: the items with SDC calc are readOnly. |
| 2026-12-14 | Reuben Ringdal | K11 widened to a repeating question; K17 got an editing case. Why: from the #823 review.                                                                                                                                                                                   |
| 2026-12-14 | Reuben Ringdal | K21 added. Black-box tests for K7, K11, K13 and K20 tightened after the #823 review; criteria unchanged. K17 states that one item with several answers is shown in order also with the extension.                                                                          |
| 2026-12-14 | Reuben Ringdal | K21: a checkbox in the kept occurrence reads false, as everywhere in the form.                                                                                                                                                                                             |

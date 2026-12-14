# Extensions and codes

refero, HN-Skjemabygger (the form builder) and HN-Skjema (the backend, which also makes the PDFs) use extensions and codes that no FHIR
profile defines yet. Until a profile does, these pages are the definition: precise enough to implement from, and to write the
StructureDefinitions and CodeSystems from. Each page has the same fields, in the same order. "Expected of HN-Skjema" lists open questions;
nothing there is decided.

Note the two URL bases: the older extensions use `http://ehelse.no/fhir/StructureDefinition/`, the newer ones and the code systems
`http://helsenorge.no/fhir/`.

| Item                                        | URL                                                                                                                       | Page                                                                                | Summary                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| sdf-item-repetition-context                 | `http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context`                                               | [sdf-item-repetition-context](sdf-item-repetition-context.md)                       | One repetition of an item per element an expression returns.                              |
| Expression variables                        | Not applicable                                                                                                            | [expression-variables](expression-variables.md)                                     | Which variables each expression sees.                                                     |
| SDC calculatedExpression                    | `http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression`                                   | [sdc-questionnaire-calculatedExpression](sdc-questionnaire-calculatedExpression.md) | A calculated answer on a read-only or hidden item, converted strictly to the item type.   |
| sdf-calculatedExpression                    | `http://ehelse.no/fhir/StructureDefinition/sdf-calculatedExpression`                                                      | [sdf-calculatedExpression](sdf-calculatedExpression.md)                             | A calculated number, without repetition variables. Deprecated in HN-Skjemabygger.         |
| cqf-expression                              | `http://hl7.org/fhir/StructureDefinition/cqf-expression`                                                                  | [cqf-expression](cqf-expression.md)                                                 | A copy: the item's answers copied from an expression, converted the legacy way.           |
| Calculated answers, shared rules            | Not applicable                                                                                                            | [calculated-answers](calculated-answers.md)                                         | When calculations run, precedence, answers per item, «Annet» and the options.             |
| itemControl gtable                          | `http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl`, code `gtable`                                        | [itemControl-gtable](itemControl-gtable.md)                                         | A group shown as a table with a row per occurrence, read-only or filled in by the person. |
| TableOrderingColumn, TableOrderingFunctions | `http://helsenorge.no/fhir/CodeSystem/TableOrderingColumn`, `http://helsenorge.no/fhir/CodeSystem/TableOrderingFunctions` | [table-ordering](table-ordering.md)                                                 | The default sort of a read-only gtable.                                                   |
| questionnaire-hidden                        | `http://hl7.org/fhir/StructureDefinition/questionnaire-hidden`                                                            | [questionnaire-hidden](questionnaire-hidden.md)                                     | What being hidden means for the items on these pages.                                     |
| enableWhen in repetitions                   | Not applicable                                                                                                            | [enableWhen-in-repetitions](enableWhen-in-repetitions.md)                           | Conditions on questions that occur several times.                                         |
| sdf-minvalue, sdf-maxvalue                  | `http://ehelse.no/fhir/StructureDefinition/sdf-minvalue`, `http://ehelse.no/fhir/StructureDefinition/sdf-maxvalue`        | [sdf-minvalue-maxvalue](sdf-minvalue-maxvalue.md)                                   | Date limits; which variables they see.                                                    |

How the code is organised is in [repetition-context-and-gtable.md](../repetition-context-and-gtable.md).

## Fields of a page

Canonical URL, Status and since, Context, Cardinality, Value, Applies only when, Summary, Processing, Result per item type, Errors and edge
cases, Interactions, Changes from earlier versions, Written by HN-Skjemabygger, Expected of HN-Skjema, Example, Code and tests. A field that
does not apply says "Not applicable".

## Glossary

- **Repetition context:** an item with [`sdf-item-repetition-context`](sdf-item-repetition-context.md) that applies. Its repetitions are
  built from the elements of an expression, not added by the person. Earlier texts called this item copy, row source, copied rows or copied
  occurrences. In these docs "copy" means only [`cqf-expression`](cqf-expression.md).
- **Repetition:** one occurrence of a repetition context in the QuestionnaireResponse, built from one element. In a gtable it is a row.
- **Repetition variable:** the FHIRPath variable named by the extension's `Expression.name` (`%row` as HN-Skjemabygger writes it), bound to
  the element of the repetition.

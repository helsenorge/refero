import { describe, it, expect } from 'vitest';

import type { QuestionnaireItem } from 'fhir/r4';

import { isGTableView } from '../extension';

const gtable = {
  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
  valueCodeableConcept: { coding: [{ system: 'http://hl7.org/fhir/ValueSet/questionnaire-item-control', code: 'gtable' }] },
};
const copy = (expression: string): QuestionnaireItem['extension'] => [
  { url: 'http://hl7.org/fhir/StructureDefinition/cqf-expression', valueExpression: { language: 'text/fhirpath', expression } },
];
const question = (linkId: string, extension?: QuestionnaireItem['extension']): QuestionnaireItem => ({
  linkId,
  type: 'string',
  ...(extension && { extension }),
});

const copied: QuestionnaireItem = {
  linkId: 'kopi',
  type: 'group',
  repeats: true,
  readOnly: true,
  extension: [
    {
      url: 'http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context',
      valueExpression: { name: 'row', language: 'text/fhirpath', expression: "%resource.descendants().where(linkId='medisin')" },
    },
    gtable,
  ],
  item: [question('kopi.navn', copy("%row.descendants().where(linkId='medisin.navn').answer.value"))],
};
const filledIn: QuestionnaireItem = { linkId: 'egen', type: 'group', repeats: true, extension: [gtable], item: [question('egen.navn')] };
const legacy: QuestionnaireItem = {
  linkId: 'gammel',
  type: 'group',
  repeats: true,
  extension: [gtable],
  item: [question('gammel.navn', copy("QuestionnaireResponse.descendants().where(linkId='medisin.navn').answer.value"))],
};

// Every group with itemControl gtable is shown by the gtable view, whether its rows are copied, filled in by the person,
// or come from an old gtable whose columns copy flat lists (one row until the form is migrated).
describe('gtable as a view', () => {
  it('is a group with a repetition context and gtable', () => {
    expect(isGTableView(copied)).toBe(true);
  });

  it('is a group with gtable that the person fills in, repeating or not', () => {
    expect(isGTableView(filledIn)).toBe(true);
    expect(isGTableView({ ...filledIn, repeats: false })).toBe(true);
  });

  it('is an old gtable too: no row source on the group, columns with copy expressions', () => {
    expect(isGTableView(legacy)).toBe(true);
    expect(isGTableView({ ...legacy, repeats: false })).toBe(true);
  });

  it('is not a group without gtable, or a question', () => {
    expect(isGTableView({ ...filledIn, extension: [] })).toBe(false);
    expect(isGTableView({ ...question('q'), extension: [gtable] })).toBe(false);
  });
});

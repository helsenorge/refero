import type { QuestionnaireItem } from 'fhir/r4';

import { calculate, newResponse, occurrencesOf, questionnaireOf, repetitionContext, sdcCalc, withOccurrences } from './fixtures';

const ITEM_CONTROL = 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl';
const checkbox = { url: ITEM_CONTROL, valueCodeableConcept: { coding: [{ code: 'check-box' }] } };
const ASTMA = { system: 'urn:test:sykdom', code: 'astma', display: 'Astma' };
const DIABETES = { system: 'urn:test:sykdom', code: 'diabetes', display: 'Diabetes' };
const options = [{ valueCoding: ASTMA }, { valueCoding: DIABETES }];

const items: QuestionnaireItem[] = [
  {
    linkId: 'barn',
    type: 'group',
    text: 'Barn',
    repeats: true,
    item: [{ linkId: 'barn.sykdom', type: 'choice', text: 'Sykdom', extension: [checkbox], answerOption: options }],
  },
  {
    linkId: 'kopi',
    type: 'choice',
    text: 'Kopi',
    repeats: true,
    readOnly: true,
    answerOption: options,
    extension: [
      repetitionContext("%resource.descendants().where(linkId='barn')"),
      sdcCalc("%row.item.where(linkId='barn.sykdom').answer.value"),
    ],
  },
];

describe('PDR-REFERO-001 K18: a repeating question with a row source gets every answer of its row', () => {
  it('K18 (PDR-REFERO-001): kopi has one item with the answers Astma and Diabetes', async () => {
    const q = questionnaireOf(...items);
    const response = withOccurrences(newResponse(q), 'barn', [
      { linkId: 'barn', item: [{ linkId: 'barn.sykdom', answer: [{ valueCoding: ASTMA }, { valueCoding: DIABETES }] }] },
    ]);
    const kopi = occurrencesOf((await calculate(q, response)).item, 'kopi');
    expect(kopi.map(item => item.answer)).toEqual([[{ valueCoding: ASTMA }, { valueCoding: DIABETES }]]);
  });
});

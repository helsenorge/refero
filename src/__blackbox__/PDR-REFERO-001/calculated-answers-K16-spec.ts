import type { QuestionnaireItem, QuestionnaireResponse } from 'fhir/r4';

import { answersOf, calculate, newResponse, questionnaireOf, sdcCalc, withOccurrences } from './fixtures';

const ITEM_CONTROL = 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl';
const checkbox = { url: ITEM_CONTROL, valueCodeableConcept: { coding: [{ code: 'check-box' }] } };
const LAV = { system: 'urn:test:niva', code: 'lav', display: 'Lav' };
const HOY = { system: 'urn:test:niva', code: 'hoy', display: 'Høy' };
const OTHER = { system: 'http://helsenorge.no/fhir/CodeSystem/open-choice', code: 'other', display: 'Annet' };
const options = [{ valueCoding: LAV }, { valueCoding: HOY }];
const fromNiva = sdcCalc("%resource.descendants().where(linkId='niva').answer.value");

const items: QuestionnaireItem[] = [
  { linkId: 'niva', type: 'choice', text: 'Nivå', extension: [checkbox], answerOption: options },
  { linkId: 'annet', type: 'open-choice', text: 'Annet', answerOption: [...options, { valueCoding: OTHER }] },
  { linkId: 'ett-niva', type: 'choice', text: 'Ett nivå', readOnly: true, answerOption: options, extension: [fromNiva] },
  { linkId: 'alle-niva', type: 'choice', text: 'Alle nivå', readOnly: true, answerOption: options, extension: [checkbox, fromNiva] },
  {
    linkId: 'annet-kopi',
    type: 'open-choice',
    text: 'Annet (kopi)',
    readOnly: true,
    answerOption: [...options, { valueCoding: OTHER }],
    extension: [sdcCalc("%resource.descendants().where(linkId='annet').answer.value")],
  },
];

const calculated = async (): Promise<QuestionnaireResponse> => {
  const q = questionnaireOf(...items);
  let response = newResponse(q);
  response = withOccurrences(response, 'niva', [{ linkId: 'niva', answer: [{ valueCoding: LAV }, { valueCoding: HOY }] }]);
  response = withOccurrences(response, 'annet', [{ linkId: 'annet', answer: [{ valueCoding: OTHER }, { valueString: 'Svært høy' }] }]);
  return calculate(q, response);
};

describe('PDR-REFERO-001 K16: a calculated value gives as many answers as the item may hold', () => {
  it('K16 (PDR-REFERO-001): equivalence class, a non-repeating choice ett-niva gets Lav only', async () => {
    expect(answersOf((await calculated()).item, 'ett-niva')).toEqual([{ valueCoding: LAV }]);
  });

  it('K16 (PDR-REFERO-001): equivalence class, a checkbox alle-niva gets Lav and Høy', async () => {
    expect(answersOf((await calculated()).item, 'alle-niva')).toEqual([{ valueCoding: LAV }, { valueCoding: HOY }]);
  });

  it('K16 (PDR-REFERO-001): equivalence class, an open-choice annet-kopi gets the text Svært høy only, without «Annet»', async () => {
    expect(answersOf((await calculated()).item, 'annet-kopi')).toEqual([{ valueString: 'Svært høy' }]);
  });
});

import { describe, expect, it } from 'vitest';

import type { Questionnaire, QuestionnaireItem, QuestionnaireResponse, QuestionnaireResponseItemAnswer } from 'fhir/r4';

import { FhirPathExtensions } from '../FhirPathExtensions';

// An open-choice answer is a Coding or, for «Annet» with free text, a string (FHIR R4). A copy (cqf-expression) of the
// question must give the same answers: the free text stays valueString.

const OTHER = { system: 'http://helsenorge.no/fhir/CodeSystem/open-choice', code: 'other', display: 'Annet' };
const JA = { system: 'urn:test', code: 'ja', display: 'Ja' };
const copyOf = (linkId: string): QuestionnaireItem['extension'] => [
  {
    url: 'http://hl7.org/fhir/StructureDefinition/cqf-expression',
    valueString: `QuestionnaireResponse.descendants().where(linkId='${linkId}').answer.value`,
  },
];
const form = (type: 'open-choice' | 'choice'): Questionnaire => ({
  resourceType: 'Questionnaire',
  status: 'draft',
  item: [
    { linkId: 'kilde', text: 'Kilde', type, answerOption: [{ valueCoding: JA }, { valueCoding: OTHER }] },
    {
      linkId: 'kopi',
      text: 'Kopi',
      type,
      readOnly: true,
      answerOption: [{ valueCoding: JA }, { valueCoding: OTHER }],
      extension: copyOf('kilde'),
    },
  ],
});
const copied = (
  type: 'open-choice' | 'choice',
  answer: QuestionnaireResponseItemAnswer[]
): QuestionnaireResponseItemAnswer[] | undefined => {
  const qr: QuestionnaireResponse = {
    resourceType: 'QuestionnaireResponse',
    status: 'in-progress',
    item: [{ linkId: 'kilde', answer }, { linkId: 'kopi' }],
  };
  return new FhirPathExtensions(form(type)).evaluateAllExpressions(qr).item?.find(i => i.linkId === 'kopi')?.answer;
};

describe('copy of an open-choice answer', () => {
  it('keeps the free text of «Annet» as valueString', () => {
    const answer = [{ valueCoding: OTHER }, { valueString: 'Fritekst' }];
    expect(copied('open-choice', answer)).toEqual(answer);
  });

  it('keeps free text without a coding as valueString', () => {
    expect(copied('open-choice', [{ valueString: 'Fritekst' }])).toEqual([{ valueString: 'Fritekst' }]);
  });

  it('copies a chosen option as valueCoding', () => {
    expect(copied('open-choice', [{ valueCoding: JA }])).toEqual([{ valueCoding: JA }]);
  });

  it('copies a choice answer as valueCoding, as before', () => {
    expect(copied('choice', [{ valueCoding: JA }])).toEqual([{ valueCoding: JA }]);
  });
});

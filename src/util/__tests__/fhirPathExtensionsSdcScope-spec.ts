import { describe, expect, it } from 'vitest';

import type { Extension, Questionnaire, QuestionnaireItem, QuestionnaireResponse, QuestionnaireResponseItem } from 'fhir/r4';

import { runCalculators } from '@/workers/helpers';

const SDC = 'http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression';
const SDF = 'http://ehelse.no/fhir/StructureDefinition/sdf-calculatedExpression';
const COPY = 'http://hl7.org/fhir/StructureDefinition/cqf-expression';
const HIDDEN = 'http://hl7.org/fhir/StructureDefinition/questionnaire-hidden';
const REPETITION_CONTEXT = 'http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context';
const DOUBLE_A = "%resource.descendants().where(linkId='a').answer.value * 2";

const sdc = (expression: string): Extension => ({ url: SDC, valueExpression: { language: 'text/fhirpath', expression } });
const hidden: Extension = { url: HIDDEN, valueBoolean: true };

function answerPadFor(target: Partial<QuestionnaireItem>, targetAnswer?: QuestionnaireResponseItem['answer']): unknown {
  const questionnaire: Questionnaire = {
    resourceType: 'Questionnaire',
    status: 'draft',
    item: [
      { linkId: 'a', text: 'A', type: 'integer' },
      { linkId: 'mal', text: 'Mål', type: 'integer', ...target },
    ],
  };
  const questionnaireResponse: QuestionnaireResponse = {
    resourceType: 'QuestionnaireResponse',
    status: 'in-progress',
    item: [
      { linkId: 'a', answer: [{ valueInteger: 3 }] },
      { linkId: 'mal', ...(targetAnswer && { answer: targetAnswer }) },
    ],
  };
  return runCalculators({ questionnaire, questionnaireResponse }).answerPad.mal;
}

describe('SDC calculatedExpression is only evaluated on a readOnly or hidden item', () => {
  it('calculates a readOnly item', () => {
    expect(answerPadFor({ readOnly: true, extension: [sdc(DOUBLE_A)] })).toEqual([{ valueInteger: 6 }]);
  });

  it('calculates a hidden item without readOnly', () => {
    expect(answerPadFor({ extension: [hidden, sdc(DOUBLE_A)] })).toEqual([{ valueInteger: 6 }]);
  });

  it('does not calculate an item that is neither readOnly nor hidden, and leaves its answer', () => {
    expect(answerPadFor({ extension: [sdc(DOUBLE_A)] }, [{ valueInteger: 10 }])).toBeUndefined();
  });

  it('does not calculate an item with questionnaire-hidden false', () => {
    expect(answerPadFor({ extension: [{ url: HIDDEN, valueBoolean: false }, sdc(DOUBLE_A)] })).toBeUndefined();
  });

  it('uses the sdf calculatedExpression of an editable item that also has an SDC one', () => {
    expect(answerPadFor({ extension: [sdc(DOUBLE_A), { url: SDF, valueString: '100' }] })).toEqual([{ valueInteger: 100 }]);
  });
});

describe('SDC calculatedExpression in a repetition context', () => {
  const medisin = (navn: string): QuestionnaireResponseItem => ({
    linkId: 'medisin',
    item: [{ linkId: 'medisin.navn', answer: [{ valueString: navn }] }],
  });

  function repeatedNames(child: Partial<QuestionnaireItem>): unknown[] {
    const questionnaire: Questionnaire = {
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        { linkId: 'medisin', type: 'group', repeats: true, item: [{ linkId: 'medisin.navn', text: 'Navn', type: 'string' }] },
        {
          linkId: 'kopi',
          type: 'group',
          repeats: true,
          readOnly: true,
          extension: [
            {
              url: REPETITION_CONTEXT,
              valueExpression: { language: 'text/fhirpath', name: 'row', expression: "%resource.descendants().where(linkId='medisin')" },
            },
          ],
          item: [
            {
              linkId: 'kopi.navn',
              text: 'Navn',
              type: 'string',
              extension: [sdc("%row.item.where(linkId='medisin.navn').answer.value")],
              ...child,
            },
          ],
        },
      ],
    };
    const questionnaireResponse: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse',
      status: 'in-progress',
      item: [medisin('Paracet'), medisin('Ibux'), { linkId: 'kopi', item: [{ linkId: 'kopi.navn' }] }],
    };
    const copy = runCalculators({ questionnaire, questionnaireResponse }).repetitions.find(c => c.linkId === 'kopi');
    return (copy?.items ?? []).map(occurrence => occurrence.item?.find(i => i.linkId === 'kopi.navn')?.answer);
  }

  it('calculates a readOnly item in each row', () => {
    expect(repeatedNames({ readOnly: true })).toEqual([[{ valueString: 'Paracet' }], [{ valueString: 'Ibux' }]]);
  });

  it('calculates a hidden item in each row', () => {
    expect(repeatedNames({ extension: [hidden, sdc("%row.item.where(linkId='medisin.navn').answer.value")] })).toEqual([
      [{ valueString: 'Paracet' }],
      [{ valueString: 'Ibux' }],
    ]);
  });

  it('does not calculate an item in a row that is neither readOnly nor hidden', () => {
    expect(repeatedNames({})).toEqual([undefined, undefined]);
  });

  it('uses the SDC calculatedExpression of a row item that also has a cqf-expression, so each row gets its own answer', () => {
    const copyOfAllNames: Extension = {
      url: COPY,
      valueString: "QuestionnaireResponse.descendants().where(linkId='medisin.navn').answer.value",
    };
    expect(
      repeatedNames({ readOnly: true, extension: [sdc("%row.item.where(linkId='medisin.navn').answer.value"), copyOfAllNames] })
    ).toEqual([[{ valueString: 'Paracet' }], [{ valueString: 'Ibux' }]]);
  });
});

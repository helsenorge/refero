import { describe, expect, it } from 'vitest';

import type { QuestionnaireItem, QuestionnaireResponse } from 'fhir/r4';

import { getValueIfDataReceiver } from '../utils';

// The table types table, table-hn1 and table-hn2 show a copied column (cqf-expression) with the copied answers, in both
// forms of the copy: valueString and valueExpression, the one R4 defines.

const CQF = 'http://hl7.org/fhir/StructureDefinition/cqf-expression';
const EXPRESSION = "QuestionnaireResponse.descendants().where(linkId='kilde').answer.value";
const copy = (extension: NonNullable<QuestionnaireItem['extension']>[number]): QuestionnaireItem => ({
  linkId: 'kopi',
  type: 'string',
  extension: [extension],
});
const response: QuestionnaireResponse = {
  resourceType: 'QuestionnaireResponse',
  status: 'completed',
  item: [{ linkId: 'kilde', answer: [{ valueString: 'Paracet' }] }],
};

describe('getValueIfDataReceiver', () => {
  it('gives the copied answer for a copy in the valueString form', async () => {
    expect(await getValueIfDataReceiver(copy({ url: CQF, valueString: EXPRESSION }), response)).toEqual([{ valueString: 'Paracet' }]);
  });

  it('gives the copied answer for a copy in the valueExpression form', async () => {
    const item = copy({ url: CQF, valueExpression: { language: 'text/fhirpath', expression: EXPRESSION } });
    expect(await getValueIfDataReceiver(item, response)).toEqual([{ valueString: 'Paracet' }]);
  });
});

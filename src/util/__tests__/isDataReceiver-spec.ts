import { describe, expect, it } from 'vitest';

import type { QuestionnaireItem } from 'fhir/r4';

import { isDataReceiver } from '../index';

// A copy (cqf-expression) is a copy in both forms: valueString and valueExpression, the one R4 defines.

const CQF = 'http://hl7.org/fhir/StructureDefinition/cqf-expression';
const EXPRESSION = "QuestionnaireResponse.descendants().where(linkId='kilde').answer.value";
const item = (extension?: NonNullable<QuestionnaireItem['extension']>[number]): QuestionnaireItem => ({
  linkId: 'kopi',
  type: 'choice',
  ...(extension && { extension: [extension] }),
});

describe('isDataReceiver', () => {
  it('is true for a copy in the valueString form', () => {
    expect(isDataReceiver(item({ url: CQF, valueString: EXPRESSION }))).toBe(true);
  });

  it('is true for a copy in the valueExpression form', () => {
    expect(isDataReceiver(item({ url: CQF, valueExpression: { language: 'text/fhirpath', expression: EXPRESSION } }))).toBe(true);
  });

  it('is false without a copy', () => {
    expect(isDataReceiver(item())).toBe(false);
  });
});

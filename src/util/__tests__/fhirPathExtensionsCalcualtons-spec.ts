import { describe, test, expect } from 'vitest';

import type { Questionnaire, QuestionnaireItem, QuestionnaireResponse, QuestionnaireResponseItemAnswer } from 'fhir/r4';

import { FhirPathExtensions } from '../FhirPathExtensions';

import { Extensions } from '@/constants/extensions';
import ItemType from '@/constants/itemType';

// How a calculated value becomes the item's answer, per item type, with the real FHIRPath engine. An empty result keeps
// the answer the item has; a boolean always gets an answer.

const CODING = { system: 'urn:test', code: 'a', display: 'A' };
const ATTACHMENT = { contentType: 'text/plain', url: 'https://example.test/a.txt', title: 'a.txt' };
const UNIT = { system: 'http://unit.test', code: 'u', display: 'U' };
const EMPTY = '{}';
const SOURCE = "%resource.item.where(linkId='src').answer.value";

const calc = (expression: string): NonNullable<QuestionnaireItem['extension']>[number] => ({
  url: Extensions.SDC_CALCULATED_EXPRESSION_URL,
  valueExpression: { language: 'text/fhirpath', expression },
});

/** Calculates the item 'target' and returns its first answer. The source item 'src' holds sourceAnswer when given. */
const firstAnswer = (
  type: QuestionnaireItem['type'],
  expression: string,
  existing?: QuestionnaireResponseItemAnswer,
  sourceAnswer?: QuestionnaireResponseItemAnswer,
  extra: NonNullable<QuestionnaireItem['extension']> = []
): QuestionnaireResponseItemAnswer | undefined => {
  const q: Questionnaire = {
    resourceType: 'Questionnaire',
    status: 'draft',
    item: [
      { linkId: 'src', text: 'Kilde', type },
      { linkId: 'target', text: 'Mål', type, readOnly: true, extension: [...extra, calc(expression)] },
    ],
  };
  const qr: QuestionnaireResponse = {
    resourceType: 'QuestionnaireResponse',
    status: 'in-progress',
    item: [
      { linkId: 'src', ...(sourceAnswer && { answer: [sourceAnswer] }) },
      { linkId: 'target', ...(existing && { answer: [existing] }) },
    ],
  };
  return new FhirPathExtensions(q).evaluateAllExpressions(qr).item?.find(i => i.linkId === 'target')?.answer?.[0];
};

describe('a calculated value becomes the answer of its item type', () => {
  test.each([
    ['boolean', ItemType.BOOLEAN, 'true', { valueBoolean: true }],
    ['decimal', ItemType.DECIMAL, '3.14', { valueDecimal: 3.14 }],
    ['integer, rounded', ItemType.INTEGER, '2.6', { valueInteger: 3 }],
    ['date', ItemType.DATE, "'2025-01-02'", { valueDate: '2025-01-02' }],
    ['dateTime', ItemType.DATETIME, "'2025-01-02T10:11:12Z'", { valueDateTime: '2025-01-02T10:11:12Z' }],
    ['time', ItemType.TIME, "'10:11:12'", { valueTime: '10:11:12' }],
    ['string', ItemType.STRING, "'abc'", { valueString: 'abc' }],
    ['text', ItemType.TEXT, "'lorem'", { valueString: 'lorem' }],
  ])('%s', (_name, type, expression, expected) => {
    expect(firstAnswer(type, expression)).toEqual(expected);
  });

  test.each([
    ['choice', ItemType.CHOICE, { valueCoding: CODING }],
    ['open-choice', ItemType.OPENCHOICE, { valueCoding: CODING }],
    ['attachment', ItemType.ATTATCHMENT, { valueAttachment: ATTACHMENT }],
  ])('%s, copied from another answer', (_name, type, source) => {
    expect(firstAnswer(type, SOURCE, undefined, source)).toEqual(source);
  });

  test('quantity, with the unit from the questionnaire-unit extension', () => {
    const unit = { url: Extensions.QUESTIONNAIRE_UNIT_URL, valueCoding: UNIT };
    expect(firstAnswer(ItemType.QUANTITY, '5', undefined, undefined, [unit])).toEqual({
      valueQuantity: { unit: 'U', system: 'http://unit.test', code: 'u', value: 5 },
    });
  });
});

describe('an empty result', () => {
  test('gives a boolean the answer false, also over an existing true', () => {
    expect(firstAnswer(ItemType.BOOLEAN, EMPTY, { valueBoolean: true })).toEqual({ valueBoolean: false });
  });

  test.each([
    ['decimal', ItemType.DECIMAL, { valueDecimal: 1.23 }],
    ['integer', ItemType.INTEGER, { valueInteger: 9 }],
    ['date', ItemType.DATE, { valueDate: '2020-12-24' }],
    ['dateTime', ItemType.DATETIME, { valueDateTime: '2020-01-01T00:00:00Z' }],
    ['time', ItemType.TIME, { valueTime: '08:00:00' }],
    ['string', ItemType.STRING, { valueString: 'før' }],
    ['text', ItemType.TEXT, { valueString: 'før' }],
    ['choice', ItemType.CHOICE, { valueCoding: CODING }],
    ['open-choice', ItemType.OPENCHOICE, { valueCoding: CODING }],
    ['quantity', ItemType.QUANTITY, { valueQuantity: { value: 2, unit: 'U' } }],
    ['attachment', ItemType.ATTATCHMENT, { valueAttachment: ATTACHMENT }],
  ])('keeps the existing %s answer', (_name, type, existing) => {
    expect(firstAnswer(type, EMPTY, existing)).toEqual(existing);
  });

  test.each([
    ['decimal', ItemType.DECIMAL],
    ['integer', ItemType.INTEGER],
    ['date', ItemType.DATE],
    ['string', ItemType.STRING],
    ['choice', ItemType.CHOICE],
    ['open-choice', ItemType.OPENCHOICE],
    ['quantity', ItemType.QUANTITY],
  ])('leaves a %s item without an answer when it had none', (_name, type) => {
    expect(firstAnswer(type, EMPTY)).toBeUndefined();
  });
});

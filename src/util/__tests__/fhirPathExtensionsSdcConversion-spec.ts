import { describe, expect, it } from 'vitest';

import type {
  Attachment,
  Coding,
  Quantity,
  Questionnaire,
  QuestionnaireItem,
  QuestionnaireResponse,
  QuestionnaireResponseItemAnswer,
  Reference,
} from 'fhir/r4';

import { runCalculators } from '@/workers/helpers';

const SDC = 'http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression';
const SDF = 'http://ehelse.no/fhir/StructureDefinition/sdf-calculatedExpression';
const LAV: Coding = { system: 'urn:test', code: 'lav', display: 'Lav' };
const TEKST = "%resource.descendants().where(linkId='tekst').answer.value";
const VALG = "%resource.descendants().where(linkId='kilde-valg').answer.value";
const REFERANSE = "%resource.descendants().where(linkId='kilde-ref').answer.value";
const PASIENT: Reference = { reference: 'Patient/1', display: 'Ola' };
const KVANTUM = "%resource.descendants().where(linkId='kilde-vekt').answer.value";
const VEKT: Quantity = { value: 70, unit: 'kg', system: 'http://unitsofmeasure.org', code: 'kg' };
const VEDLEGG = "%resource.descendants().where(linkId='kilde-fil').answer.value";
const FIL: Attachment = { contentType: 'application/pdf', title: 'brev.pdf', url: 'Binary/1' };

type Target = Pick<QuestionnaireItem, 'type' | 'repeats' | 'extension'>;

const sdc = (expression: string): NonNullable<QuestionnaireItem['extension']>[number] => ({
  url: SDC,
  valueExpression: { language: 'text/fhirpath', expression },
});

function calculate(
  target: Target,
  extension: NonNullable<QuestionnaireItem['extension']>[number]
): QuestionnaireResponseItemAnswer[] | null {
  const questionnaire: Questionnaire = {
    resourceType: 'Questionnaire',
    status: 'draft',
    item: [
      { linkId: 'tekst', text: 'Tekst', type: 'string' },
      { linkId: 'kilde-valg', text: 'Valg', type: 'choice' },
      { linkId: 'kilde-ref', text: 'Referanse', type: 'reference' },
      { linkId: 'kilde-vekt', text: 'Vekt', type: 'quantity' },
      { linkId: 'kilde-fil', text: 'Fil', type: 'attachment' },
      { linkId: 'mal', text: 'Mål', readOnly: true, ...target, extension: [...(target.extension ?? []), extension] },
    ],
  };
  const questionnaireResponse: QuestionnaireResponse = {
    resourceType: 'QuestionnaireResponse',
    status: 'in-progress',
    item: [
      { linkId: 'tekst', answer: [{ valueString: 'abc' }] },
      { linkId: 'kilde-valg', answer: [{ valueCoding: LAV }] },
      { linkId: 'kilde-ref', answer: [{ valueReference: PASIENT }] },
      { linkId: 'kilde-vekt', answer: [{ valueQuantity: VEKT }] },
      { linkId: 'kilde-fil', answer: [{ valueAttachment: FIL }] },
      { linkId: 'mal' },
    ],
  };
  const answer = runCalculators({ questionnaire, questionnaireResponse }).answerPad.mal;
  return Array.isArray(answer) ? answer : null;
}

const sdcValue = (target: Target, expression: string): QuestionnaireResponseItemAnswer[] | null => calculate(target, sdc(expression));

describe('An SDC calculated value that does not fit the item type gives no answer', () => {
  it.each<[string, Target, string]>([
    ['integer from text', { type: 'integer' }, TEKST],
    ['integer from a boolean', { type: 'integer' }, 'true'],
    ['decimal from text', { type: 'decimal' }, TEKST],
    ['quantity from text', { type: 'quantity' }, TEKST],
    ['boolean from an empty result', { type: 'boolean' }, "%resource.descendants().where(linkId='finnes-ikke').answer.value"],
    ['boolean from the text false', { type: 'boolean' }, "'false'"],
    ['date from text', { type: 'date' }, TEKST],
    ['date from a dateTime', { type: 'date' }, "'2020-01-02T10:30:00+01:00'"],
    ['dateTime from text', { type: 'dateTime' }, TEKST],
    ['time from text', { type: 'time' }, TEKST],
    ['string from a Coding', { type: 'string' }, VALG],
    ['text from a Coding', { type: 'text' }, VALG],
    ['choice from text', { type: 'choice' }, TEKST],
    ['open-choice from a number', { type: 'open-choice' }, '5'],
    ['integer from a response item that holds text', { type: 'integer' }, "%resource.descendants().where(linkId='tekst')"],
    ['url from a number', { type: 'url' }, '5'],
    ['attachment from text', { type: 'attachment' }, TEKST],
    ['url from a Reference', { type: 'url' }, REFERANSE],
    ['reference from text', { type: 'reference' }, TEKST],
    [
      'reference from an object without reference or display',
      { type: 'reference' },
      "%resource.descendants().where(linkId='kilde-ref').answer",
    ],
  ])('%s', (_name, target, expression) => {
    expect(sdcValue(target, expression)).toBeNull();
  });

  it.each<[string, Target, string, QuestionnaireResponseItemAnswer[]]>([
    ['integer from a number', { type: 'integer' }, '4', [{ valueInteger: 4 }]],
    ['integer from a numeric text', { type: 'integer' }, "'4'", [{ valueInteger: 4 }]],
    ['decimal 0 is a value', { type: 'decimal' }, '0', [{ valueDecimal: 0 }]],
    ['decimal from a number', { type: 'decimal' }, '2.5', [{ valueDecimal: 2.5 }]],
    ['quantity from a number', { type: 'quantity' }, '3', [{ valueQuantity: { value: 3 } }]],
    ['boolean false', { type: 'boolean' }, 'false', [{ valueBoolean: false }]],
    ['date', { type: 'date' }, "'2020-01-02'", [{ valueDate: '2020-01-02' }]],
    ['date from a FHIRPath date', { type: 'date' }, "'2020-01-02'.toDate()", [{ valueDate: '2020-01-02' }]],
    ['dateTime', { type: 'dateTime' }, "'2020-01-02T10:30:00+01:00'", [{ valueDateTime: '2020-01-02T10:30:00+01:00' }]],
    ['time', { type: 'time' }, "'10:30:00'", [{ valueTime: '10:30:00' }]],
    ['string from a number', { type: 'string' }, '5', [{ valueString: '5' }]],
    ['string from a boolean', { type: 'string' }, 'true', [{ valueString: 'true' }]],
    ['choice from a Coding', { type: 'choice' }, VALG, [{ valueCoding: LAV }]],
    ['open-choice from text', { type: 'open-choice' }, TEKST, [{ valueString: 'abc' }]],
    ['open-choice from a Coding', { type: 'open-choice' }, VALG, [{ valueCoding: LAV }]],
    [
      'string from a response item that holds text',
      { type: 'string' },
      "%resource.descendants().where(linkId='tekst')",
      [{ valueString: 'abc' }],
    ],
    ['url from text', { type: 'url' }, "'https://helsenorge.no'", [{ valueUri: 'https://helsenorge.no' }]],
    ['quantity from a Quantity', { type: 'quantity' }, KVANTUM, [{ valueQuantity: VEKT }]],
    ['attachment from an Attachment', { type: 'attachment' }, VEDLEGG, [{ valueAttachment: FIL }]],
    ['reference from a Reference', { type: 'reference' }, REFERANSE, [{ valueReference: PASIENT }]],
    ['reference from a Coding keeps only the Reference fields', { type: 'reference' }, VALG, [{ valueReference: { display: 'Lav' } }]],
  ])('%s converts', (_name, target, expression, expected) => {
    expect(sdcValue(target, expression)).toEqual(expected);
  });

  it('a repeating item keeps the values that convert', () => {
    expect(sdcValue({ type: 'integer', repeats: true }, "1 | 'x' | 2")).toEqual([{ valueInteger: 1 }, { valueInteger: 2 }]);
  });

  it('a value that does not convert is not seen by another SDC calculation', () => {
    const questionnaire: Questionnaire = {
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        { linkId: 'tekst', text: 'Tekst', type: 'string' },
        { linkId: 'tall', text: 'Tall', type: 'integer', readOnly: true, extension: [sdc(TEKST)] },
        {
          linkId: 'antall',
          text: 'Antall',
          type: 'integer',
          readOnly: true,
          extension: [sdc("%resource.descendants().where(linkId='tall').answer.count()")],
        },
      ],
    };
    const questionnaireResponse: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse',
      status: 'in-progress',
      item: [
        { linkId: 'tekst', answer: [{ valueString: 'abc' }] },
        { linkId: 'tall', answer: [{ valueInteger: 7 }] },
        { linkId: 'antall' },
      ],
    };
    const { answerPad } = runCalculators({ questionnaire, questionnaireResponse });
    expect(answerPad.tall).toBeNull();
    expect(answerPad.antall).toEqual([{ valueInteger: 0 }]);
  });
});

describe('A calculated or copied quantity without a unit', () => {
  const CQF = 'http://hl7.org/fhir/StructureDefinition/cqf-expression';
  const unit = (valueCoding: Coding): NonNullable<QuestionnaireItem['extension']>[number] => ({
    url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-unit',
    valueCoding,
  });
  const quantityKeys = (answers: QuestionnaireResponseItemAnswer[] | null): string[] => Object.keys(answers?.[0]?.valueQuantity ?? {});

  it.each<[string, NonNullable<QuestionnaireItem['extension']>[number]]>([
    ['SDC calculatedExpression', sdc('3')],
    ['sdf-calculatedExpression', { url: SDF, valueString: '3' }],
    ['cqf-expression', { url: CQF, valueString: '3' }],
  ])('gets no unit, system or code from %s', (_name, extension) => {
    expect(quantityKeys(calculate({ type: 'quantity' }, extension))).toEqual(['value']);
  });

  it.each<[string, NonNullable<QuestionnaireItem['extension']>[number]]>([
    ['SDC calculatedExpression', sdc("''")],
    ['sdf-calculatedExpression', { url: SDF, valueString: "''" }],
    ['cqf-expression', { url: CQF, valueString: "''" }],
  ])('gives no answer for an empty text from %s', (_name, extension) => {
    expect(calculate({ type: 'quantity' }, extension) ?? []).toEqual([]);
  });

  it('gets only unit from a unit with only display', () => {
    const answers = calculate({ type: 'quantity', extension: [unit({ display: 'kg' })] }, sdc('3'));

    expect(answers?.[0]?.valueQuantity).toStrictEqual({ unit: 'kg', value: 3 });
  });
});

describe('sdf calculatedExpression keeps the legacy conversion', () => {
  it('an integer from text is 0', () => {
    expect(calculate({ type: 'integer' }, { url: SDF, valueString: "'abc'" })).toEqual([{ valueInteger: 0 }]);
  });
});

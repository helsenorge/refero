import { describe, expect, it } from 'vitest';

import type { Questionnaire, QuestionnaireItem, QuestionnaireResponse, QuestionnaireResponseItemAnswer } from 'fhir/r4';

import { FhirPathExtensions } from '../FhirPathExtensions';

const SDC = 'http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression';
const SDF = 'http://ehelse.no/fhir/StructureDefinition/sdf-calculatedExpression';
const ITEM_CONTROL = 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl';
const REPETITION_CONTEXT = 'http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context';
const OTHER = { system: 'http://helsenorge.no/fhir/CodeSystem/open-choice', code: 'other', display: 'Annet' };
const LAV = { system: 'urn:test', code: 'lav', display: 'Lav' };
const HOY = { system: 'urn:test', code: 'hoy', display: 'Høy' };
const SOURCE = "%resource.descendants().where(linkId='kilde').answer.value";

const sdc = (expression: string): NonNullable<QuestionnaireItem['extension']>[number] => ({
  url: SDC,
  valueExpression: { language: 'text/fhirpath', expression },
});
const checkbox = { url: ITEM_CONTROL, valueCodeableConcept: { coding: [{ code: 'check-box' }] } };

const calculated = (
  target: Omit<QuestionnaireItem, 'linkId' | 'text'>,
  answer: QuestionnaireResponseItemAnswer[]
): QuestionnaireResponseItemAnswer[] | undefined => {
  const q: Questionnaire = {
    resourceType: 'Questionnaire',
    status: 'draft',
    item: [
      { linkId: 'kilde', text: 'Kilde', type: target.type, repeats: true },
      { linkId: 'mal', text: 'Mål', readOnly: true, ...target },
    ],
  };
  const qr: QuestionnaireResponse = {
    resourceType: 'QuestionnaireResponse',
    status: 'in-progress',
    item: [{ linkId: 'kilde', answer }, { linkId: 'mal' }],
  };
  return new FhirPathExtensions(q).evaluateAllExpressions(qr).item?.find(i => i.linkId === 'mal')?.answer;
};

describe('SDC calculatedExpression gives as many answers as the item may hold', () => {
  it('a non-repeating choice gets the first value only', () => {
    const answers = calculated({ type: 'choice', extension: [sdc(SOURCE)] }, [{ valueCoding: LAV }, { valueCoding: HOY }]);
    expect(answers).toEqual([{ valueCoding: LAV }]);
  });

  it('a checkbox gets all values, in order', () => {
    const answers = calculated({ type: 'choice', extension: [checkbox, sdc(SOURCE)] }, [{ valueCoding: LAV }, { valueCoding: HOY }]);
    expect(answers).toEqual([{ valueCoding: LAV }, { valueCoding: HOY }]);
  });

  it('a repeating item gets all values, in order', () => {
    const answers = calculated({ type: 'string', repeats: true, extension: [sdc(SOURCE)] }, [{ valueString: 'a' }, { valueString: 'b' }]);
    expect(answers).toEqual([{ valueString: 'a' }, { valueString: 'b' }]);
  });

  it('a non-repeating string gets the first value only', () => {
    const answers = calculated({ type: 'string', extension: [sdc(SOURCE)] }, [{ valueString: 'a' }, { valueString: 'b' }]);
    expect(answers).toEqual([{ valueString: 'a' }]);
  });

  it('a non-repeating open-choice with «Annet» gets the free text, not the «Annet» coding', () => {
    const answers = calculated({ type: 'open-choice', extension: [sdc(SOURCE)] }, [{ valueCoding: OTHER }, { valueString: 'Svært høy' }]);
    expect(answers).toEqual([{ valueString: 'Svært høy' }]);
  });

  it('a non-repeating open-choice with a chosen option gets that option', () => {
    const answers = calculated({ type: 'open-choice', extension: [sdc(SOURCE)] }, [{ valueCoding: LAV }]);
    expect(answers).toEqual([{ valueCoding: LAV }]);
  });

  it('an open-choice checkbox gets all values, «Annet» and its text included', () => {
    const answer = [{ valueCoding: LAV }, { valueCoding: OTHER }, { valueString: 'Svært høy' }];
    expect(calculated({ type: 'open-choice', extension: [checkbox, sdc(SOURCE)] }, answer)).toEqual(answer);
  });
});

describe('a repeating open-choice with a repetition context', () => {
  const answersPerRow = (control: QuestionnaireItem['extension']): (QuestionnaireResponseItemAnswer[] | undefined)[] => {
    const q: Questionnaire = {
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        {
          linkId: 'rad',
          text: 'Rad',
          type: 'group',
          repeats: true,
          item: [{ linkId: 'rad.niva', text: 'Nivå', type: 'open-choice', extension: [checkbox] }],
        },
        {
          linkId: 'per-rad',
          text: 'Per rad',
          type: 'open-choice',
          repeats: true,
          readOnly: true,
          extension: [
            ...(control ?? []),
            {
              url: REPETITION_CONTEXT,
              valueExpression: { name: 'row', language: 'text/fhirpath', expression: "%resource.descendants().where(linkId='rad')" },
            },
            sdc("%row.item.where(linkId='rad.niva').answer.value"),
          ],
        },
      ],
    };
    const qr: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse',
      status: 'in-progress',
      item: [
        { linkId: 'rad', item: [{ linkId: 'rad.niva', answer: [{ valueCoding: LAV }] }] },
        { linkId: 'rad', item: [{ linkId: 'rad.niva', answer: [{ valueCoding: OTHER }, { valueString: 'Svært høy' }] }] },
      ],
    };
    const items = new FhirPathExtensions(q).evaluateAllExpressions(qr).item?.filter(i => i.linkId === 'per-rad') ?? [];
    return items.map(item => item.answer);
  };

  it('a single open-choice keeps «Annet» and the free text', () => {
    expect(answersPerRow([])).toEqual([[{ valueCoding: LAV }], [{ valueCoding: OTHER }, { valueString: 'Svært høy' }]]);
  });

  it('an open-choice checkbox keeps «Annet» and the free text', () => {
    expect(answersPerRow([checkbox])).toEqual([[{ valueCoding: LAV }], [{ valueCoding: OTHER }, { valueString: 'Svært høy' }]]);
  });
});

describe('a repeating question with a repetition context keeps all answers of a row', () => {
  const copies = (
    type: string,
    control: QuestionnaireItem['extension'],
    rows: QuestionnaireResponseItemAnswer[][],
    {
      nested,
      repetitionExpression = "%resource.descendants().where(linkId='barn')",
      calc = "%row.item.where(linkId='barn.sykdom').answer.value",
    }: { nested?: QuestionnaireItem; repetitionExpression?: string; calc?: string | null } = {}
  ): QuestionnaireResponse['item'] => {
    const q: Questionnaire = {
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        {
          linkId: 'barn',
          text: 'Barn',
          type: 'group',
          repeats: true,
          item: [{ linkId: 'barn.sykdom', text: 'Sykdom', type: 'choice', repeats: true }],
        },
        {
          linkId: 'kopi',
          text: 'Kopi',
          type: type as QuestionnaireItem['type'],
          repeats: true,
          readOnly: true,
          extension: [
            ...(control ?? []),
            {
              url: REPETITION_CONTEXT,
              valueExpression: { name: 'row', language: 'text/fhirpath', expression: repetitionExpression },
            },
            ...(calc ? [sdc(calc)] : []),
          ],
          ...(nested && { item: [nested] }),
        },
      ],
    };
    const qr: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse',
      status: 'in-progress',
      item: rows.map(answer => ({ linkId: 'barn', item: [{ linkId: 'barn.sykdom', ...(answer.length && { answer }) }] })),
    };
    return new FhirPathExtensions(q).evaluateAllExpressions(qr).item?.filter(i => i.linkId === 'kopi');
  };
  const ASTMA = { system: 'urn:test', code: 'astma', display: 'Astma' };
  const DIABETES = { system: 'urn:test', code: 'diabetes', display: 'Diabetes' };

  it('a checkbox choice gets both answers of a row', () => {
    const items = copies('choice', [checkbox], [[{ valueCoding: ASTMA }, { valueCoding: DIABETES }]]);
    expect(items?.map(i => i.answer)).toEqual([[{ valueCoding: ASTMA }, { valueCoding: DIABETES }]]);
  });

  it('a choice without a checkbox control also gets every answer of a row', () => {
    const items = copies('choice', [], [[{ valueCoding: ASTMA }, { valueCoding: DIABETES }]]);
    expect(items?.map(i => i.answer)).toEqual([[{ valueCoding: ASTMA }, { valueCoding: DIABETES }]]);
  });

  it('nested items attach to the first answer only', () => {
    const nested: QuestionnaireItem = { linkId: 'kopi.merknad', text: 'Merknad', type: 'string' };
    const answers = copies('choice', [checkbox], [[{ valueCoding: ASTMA }, { valueCoding: DIABETES }]], { nested })?.[0].answer;
    expect(answers?.map(a => a.valueCoding?.code)).toEqual(['astma', 'diabetes']);
    expect(answers?.[0].item?.map(i => i.linkId)).toEqual(['kopi.merknad']);
    expect(answers?.[1].item).toBeUndefined();
  });

  it('without a calculation, a row that is an answered question gives all its answers', () => {
    const items = copies('choice', [checkbox], [[{ valueCoding: ASTMA }, { valueCoding: DIABETES }]], {
      repetitionExpression: "%resource.descendants().where(linkId='barn.sykdom')",
      calc: null,
    });
    expect(items?.map(i => i.answer)).toEqual([[{ valueCoding: ASTMA }, { valueCoding: DIABETES }]]);
  });

  it('a row without a value gives an empty item, so the rows line up', () => {
    const items = copies('choice', [checkbox], [[{ valueCoding: ASTMA }, { valueCoding: DIABETES }], [], [{ valueCoding: ASTMA }]]);
    expect(items?.map(i => i.answer)).toEqual([[{ valueCoding: ASTMA }, { valueCoding: DIABETES }], undefined, [{ valueCoding: ASTMA }]]);
  });
});

describe('sdf-calculatedExpression is a number only, as in HN-Skjema', () => {
  it('calculates an integer, first value', () => {
    const answers = calculated({ type: 'integer', extension: [{ url: SDF, valueString: SOURCE }] }, [
      { valueInteger: 3 },
      { valueInteger: 4 },
    ]);
    expect(answers).toEqual([{ valueInteger: 3 }]);
  });

  it('is ignored on a string', () => {
    const answers = calculated({ type: 'string', extension: [{ url: SDF, valueString: SOURCE }] }, [{ valueString: 'a' }]);
    expect(answers).toBeUndefined();
  });

  it('is ignored on a choice', () => {
    const answers = calculated({ type: 'choice', extension: [{ url: SDF, valueString: SOURCE }] }, [{ valueCoding: LAV }]);
    expect(answers).toBeUndefined();
  });

  it('does not see the row variable inside a repetition, where SDC does', () => {
    const q: Questionnaire = {
      resourceType: 'Questionnaire',
      status: 'draft',
      item: [
        { linkId: 'rad', text: 'Rad', type: 'group', repeats: true, item: [{ linkId: 'rad.tall', text: 'Tall', type: 'integer' }] },
        {
          linkId: 'kopi',
          text: 'Kopi',
          type: 'group',
          repeats: true,
          readOnly: true,
          extension: [
            {
              url: REPETITION_CONTEXT,
              valueExpression: { name: 'row', language: 'text/fhirpath', expression: "%resource.descendants().where(linkId='rad')" },
            },
          ],
          item: [
            {
              linkId: 'kopi.sdf',
              text: 'sdf',
              type: 'integer',
              readOnly: true,
              extension: [{ url: SDF, valueString: "%row.item.where(linkId='rad.tall').answer.value" }],
            },
            {
              linkId: 'kopi.sdc',
              text: 'sdc',
              type: 'integer',
              readOnly: true,
              extension: [sdc("%row.item.where(linkId='rad.tall').answer.value")],
            },
          ],
        },
      ],
    };
    const qr: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse',
      status: 'in-progress',
      item: [{ linkId: 'rad', item: [{ linkId: 'rad.tall', answer: [{ valueInteger: 7 }] }] }],
    };
    const kopi = new FhirPathExtensions(q).evaluateAllExpressions(qr).item?.find(i => i.linkId === 'kopi');
    const answerOf = (linkId: string): QuestionnaireResponseItemAnswer[] | undefined => kopi?.item?.find(i => i.linkId === linkId)?.answer;
    expect(answerOf('kopi.sdc')).toEqual([{ valueInteger: 7 }]);
    expect(answerOf('kopi.sdf')).toBeUndefined();
  });
});

import { describe, it, expect } from 'vitest';

import type { QuestionnaireItem, QuestionnaireResponse } from 'fhir/r4';

import {
  ALL_MEDISIN,
  MEDICINE_DATA,
  ROW_DOSE,
  ROW_NAVN,
  calculate,
  calculateWithMedisin,
  childStrings,
  kopiGroup,
  medisinItem,
  newResponse,
  occurrencesOf,
  questionnaireOf,
  readOnlyStringItem,
  repetitionContext,
  sdcCalc,
  stringsOf,
  withMedisin,
  withOccurrences,
} from '@/__blackbox__/PDR-REFERO-001/fixtures';

const PINEX = { navn: 'Pinex', dose: '500 mg' };
const WITH_NAVN = "%resource.descendants().where(linkId='medisin').where(item.where(linkId='medisin.navn').answer.exists())";
const kopi = (children?: QuestionnaireItem[], expression = ALL_MEDISIN): QuestionnaireItem =>
  kopiGroup({
    extension: [repetitionContext(expression)],
    children: children ?? [readOnlyStringItem('kopi.navn', 'Navn (kopi)', [sdcCalc(ROW_NAVN)])],
  });
type WithItems = { item?: QuestionnaireResponse['item'] };
const kopiOf = (response: WithItems): ReturnType<typeof occurrencesOf> => occurrencesOf(response.item, 'kopi');
const navnOf = (response: WithItems): (string | undefined)[][] => childStrings(kopiOf(response), 'kopi.navn');
const side = (repeats: boolean, expression?: string): QuestionnaireItem => ({
  linkId: 'side',
  type: 'group',
  text: 'Side',
  repeats,
  item: [kopi(undefined, expression), { linkId: 'etter', type: 'string', text: 'Etter' }],
});

describe('A repetition target inside a group', () => {
  it('follows the source 2, 3 and 2 rows, and keeps its place among its siblings', async () => {
    const questionnaire = questionnaireOf(medisinItem(), side(false));
    const two = await calculateWithMedisin(questionnaire);
    const three = await calculate(questionnaire, withMedisin(two, [...MEDICINE_DATA, PINEX]));
    const twoAgain = await calculate(questionnaire, withMedisin(three, [MEDICINE_DATA[1], PINEX]));

    expect(navnOf(two)).toEqual([['Paracet'], ['Ibux']]);
    expect(navnOf(three)).toEqual([['Paracet'], ['Ibux'], ['Pinex']]);
    expect(navnOf(twoAgain)).toEqual([['Ibux'], ['Pinex']]);
    expect(occurrencesOf(twoAgain.item, 'side')[0].item?.map(i => i.linkId)).toEqual(['kopi', 'kopi', 'etter']);
  });

  it('goes from 2 rows to none and back to 1 when the source empties and fills again', async () => {
    const questionnaire = questionnaireOf(medisinItem(), side(false, WITH_NAVN));
    const two = await calculateWithMedisin(questionnaire);
    const none = await calculate(questionnaire, withMedisin(two, [{ dose: 'x' }]));
    const one = await calculate(questionnaire, withMedisin(none, [MEDICINE_DATA[0]]));

    expect(kopiOf(two)).toHaveLength(2);
    expect(kopiOf(none)).toHaveLength(0);
    expect(navnOf(one)).toEqual([['Paracet']]);
    expect(occurrencesOf(one.item, 'side')[0].item?.map(i => i.linkId)).toEqual(['kopi', 'etter']);
  });
});

describe('A repetition target inside a repeating group with two occurrences', () => {
  const twoSides = (questionnaire: ReturnType<typeof questionnaireOf>): QuestionnaireResponse => {
    const start = newResponse(questionnaire);
    const occurrence = start.item!.find(i => i.linkId === 'side')!;
    return withMedisin(withOccurrences(start, 'side', [occurrence, occurrence]), MEDICINE_DATA);
  };
  const perSide = (response: QuestionnaireResponse): (string | undefined)[][][] => occurrencesOf(response.item, 'side').map(navnOf);

  it('gives each occurrence the rows, and follows the source 2, 3 and 2 rows', async () => {
    const questionnaire = questionnaireOf(medisinItem(), side(true));
    const two = await calculate(questionnaire, twoSides(questionnaire));
    const three = await calculate(questionnaire, withMedisin(two, [...MEDICINE_DATA, PINEX]));
    const twoAgain = await calculate(questionnaire, withMedisin(three, [MEDICINE_DATA[1], PINEX]));

    expect(perSide(two)).toEqual([
      [['Paracet'], ['Ibux']],
      [['Paracet'], ['Ibux']],
    ]);
    expect(perSide(three).map(rows => rows.length)).toEqual([3, 3]);
    expect(perSide(twoAgain)).toEqual([
      [['Ibux'], ['Pinex']],
      [['Ibux'], ['Pinex']],
    ]);
  });

  it('goes from 2 rows to none and back to 1 in each occurrence', async () => {
    const questionnaire = questionnaireOf(medisinItem(), side(true, WITH_NAVN));
    const two = await calculate(questionnaire, twoSides(questionnaire));
    const none = await calculate(questionnaire, withMedisin(two, [{ dose: 'x' }]));
    const one = await calculate(questionnaire, withMedisin(none, [MEDICINE_DATA[0]]));

    expect(perSide(two).map(rows => rows.length)).toEqual([2, 2]);
    expect(perSide(none).map(rows => rows.length)).toEqual([0, 0]);
    expect(perSide(one)).toEqual([[['Paracet']], [['Paracet']]]);
  });
});

describe('A repeated group whose children have children', () => {
  it('fills a question inside a child group of each repetition', async () => {
    const questionnaire = questionnaireOf(
      medisinItem(),
      kopi([
        {
          linkId: 'kopi.detaljer',
          type: 'group',
          text: 'Detaljer',
          item: [readOnlyStringItem('kopi.navn', 'Navn (kopi)', [sdcCalc(ROW_NAVN)])],
        },
      ])
    );

    expect(navnOf(await calculateWithMedisin(questionnaire))).toEqual([['Paracet'], ['Ibux']]);
  });

  it('fills the item nested under a repeated question with its own row', async () => {
    const questionnaire = questionnaireOf(
      medisinItem(),
      kopi([
        {
          ...readOnlyStringItem('kopi.navn', 'Navn (kopi)', [sdcCalc(ROW_NAVN)]),
          item: [readOnlyStringItem('kopi.navn.dose', 'Dose', [sdcCalc(ROW_DOSE)])],
        },
      ])
    );
    const copies = kopiOf(await calculateWithMedisin(questionnaire));

    expect(
      copies.map(copy =>
        copy.item?.map(navn => [navn.answer?.map(a => a.valueString), stringsOf(navn.answer?.[0]?.item, 'kopi.navn.dose')])
      )
    ).toEqual([[[['Paracet'], ['1 g']]], [[['Ibux'], ['400 mg']]]]);
  });
});

describe('A repetition context without Expression.name', () => {
  it('is ignored: the group keeps the occurrence it was given', async () => {
    const questionnaire = questionnaireOf(
      medisinItem(),
      kopiGroup({
        extension: [{ url: repetitionContext(ALL_MEDISIN).url, valueExpression: { language: 'text/fhirpath', expression: ALL_MEDISIN } }],
      })
    );

    expect(kopiOf(await calculateWithMedisin(questionnaire))).toHaveLength(1);
  });
});

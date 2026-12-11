import type { Extension, QuestionnaireItem } from 'fhir/r4';

import {
  ALL_MEDISIN,
  ROW_DOSE,
  ROW_NAVN,
  answersOf,
  calculateWithMedisin,
  medisinItem,
  occurrencesOf,
  questionnaireOf,
  repetitionContext,
  sdcCalc,
  stringsOf,
} from './fixtures';

const repeatingReadOnlyString = (linkId: string, extension: Extension[], item?: QuestionnaireItem[]): QuestionnaireItem => ({
  linkId,
  type: 'string',
  text: linkId,
  repeats: true,
  readOnly: true,
  extension,
  ...(item ? { item } : {}),
});

describe('PDR-REFERO-001 K8: a repeating question gets one item per element, with its own details', () => {
  const q = (): ReturnType<typeof questionnaireOf> =>
    questionnaireOf(
      medisinItem(),
      repeatingReadOnlyString(
        'alle-medisiner',
        [repetitionContext(ALL_MEDISIN), sdcCalc(ROW_NAVN)],
        [{ linkId: 'alle-medisiner.dose', type: 'string', text: 'Dose', readOnly: true, extension: [sdcCalc(ROW_DOSE)] }]
      )
    );

  it('K8 (PDR-REFERO-001): alle-medisiner has two items, Paracet and Ibux, with one answer each', async () => {
    const response = await calculateWithMedisin(q());
    const items = occurrencesOf(response.item, 'alle-medisiner');

    expect(items.map(item => item.answer?.map(a => a.valueString))).toEqual([['Paracet'], ['Ibux']]);
  });

  it('K8 (PDR-REFERO-001): each item carries its own nested alle-medisiner.dose, 1 g under Paracet and 400 mg under Ibux, not both', async () => {
    const response = await calculateWithMedisin(q());
    const answers = occurrencesOf(response.item, 'alle-medisiner').map(item => ({
      value: item.answer?.[0]?.valueString,
      dose: stringsOf(item.answer?.[0]?.item, 'alle-medisiner.dose'),
    }));

    expect(answers).toEqual([
      { value: 'Paracet', dose: ['1 g'] },
      { value: 'Ibux', dose: ['400 mg'] },
    ]);
  });
});

describe('PDR-REFERO-001 K9: a repeating question without its own calc uses the elements', () => {
  it('K9 (PDR-REFERO-001): equivalence class, selected questions with answers give navn-kopi two items, Paracet and Ibux', async () => {
    const q = questionnaireOf(
      medisinItem(),
      repeatingReadOnlyString('navn-kopi', [repetitionContext("%resource.descendants().where(linkId='medisin.navn')")])
    );
    const response = await calculateWithMedisin(q);

    expect(occurrencesOf(response.item, 'navn-kopi').map(item => item.answer?.map(a => a.valueString))).toEqual([['Paracet'], ['Ibux']]);
  });

  it('K9 (PDR-REFERO-001): equivalence class, selected groups have no answer, so navn-kopi gets one empty item per group', async () => {
    const q = questionnaireOf(medisinItem(), repeatingReadOnlyString('navn-kopi', [repetitionContext(ALL_MEDISIN)]));
    const response = await calculateWithMedisin(q);

    expect(occurrencesOf(response.item, 'navn-kopi')).toHaveLength(2);
    expect(answersOf(response.item, 'navn-kopi')).toEqual([]);
  });
});

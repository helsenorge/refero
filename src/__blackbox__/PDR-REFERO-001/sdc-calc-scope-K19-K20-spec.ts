import type { QuestionnaireItem, QuestionnaireResponse } from 'fhir/r4';

import { answersOf, calculate, newResponse, questionnaireOf, sdcCalc, withOccurrences } from './fixtures';

const HIDDEN_URL = 'http://hl7.org/fhir/StructureDefinition/questionnaire-hidden';
const SUM_EXPRESSION = "%resource.descendants().where(linkId='a').answer.value + %resource.descendants().where(linkId='b').answer.value";

const decimalItem = (linkId: string, extra: Partial<QuestionnaireItem> = {}): QuestionnaireItem => ({
  linkId,
  type: 'decimal',
  text: linkId,
  ...extra,
});

const withDecimal = (response: QuestionnaireResponse, linkId: string, value: number): QuestionnaireResponse =>
  withOccurrences(response, linkId, [{ linkId, answer: [{ valueDecimal: value }] }]);

const decimalsOf = (response: QuestionnaireResponse, linkId: string): (number | undefined)[] =>
  answersOf(response.item, linkId).map(a => a.valueDecimal);

describe('PDR-REFERO-001 K19: SDC calc only on a readOnly or hidden item', () => {
  const q = (): ReturnType<typeof questionnaireOf> =>
    questionnaireOf(
      decimalItem('a'),
      decimalItem('b'),
      decimalItem('låst', { readOnly: true, extension: [sdcCalc(SUM_EXPRESSION)] }),
      decimalItem('skjult', { extension: [{ url: HIDDEN_URL, valueBoolean: true }, sdcCalc(SUM_EXPRESSION)] }),
      decimalItem('fri', { extension: [sdcCalc(SUM_EXPRESSION)] })
    );

  const beforeAndAfter = async (): Promise<[QuestionnaireResponse, QuestionnaireResponse]> => {
    const questionnaire = q();
    let start = withDecimal(withDecimal(newResponse(questionnaire), 'a', 2), 'b', 3);
    start = withDecimal(start, 'fri', 10);
    const before = await calculate(questionnaire, start);
    const after = await calculate(questionnaire, withDecimal(before, 'b', 5));
    return [before, after];
  };

  it('K19 (PDR-REFERO-001): decision table, a readOnly item with SDC calc is 5 before b changes and 7 after', async () => {
    const [before, after] = await beforeAndAfter();

    expect(decimalsOf(before, 'låst')).toEqual([5]);
    expect(decimalsOf(after, 'låst')).toEqual([7]);
  });

  it('K19 (PDR-REFERO-001): decision table, a hidden item without readOnly with SDC calc is 5 before b changes and 7 after', async () => {
    const [before, after] = await beforeAndAfter();

    expect(decimalsOf(before, 'skjult')).toEqual([5]);
    expect(decimalsOf(after, 'skjult')).toEqual([7]);
  });

  it('K19 (PDR-REFERO-001): decision table, an item that is neither readOnly nor hidden keeps the typed 10 both times', async () => {
    const [before, after] = await beforeAndAfter();

    expect(decimalsOf(before, 'fri')).toEqual([10]);
    expect(decimalsOf(after, 'fri')).toEqual([10]);
  });
});

describe('PDR-REFERO-001 K20: an SDC value that does not fit the item type gives no answer', () => {
  const fromTekst = sdcCalc("%resource.descendants().where(linkId='tekst').answer.value");
  const fromNothing = sdcCalc("%resource.descendants().where(linkId='finnes-ikke').answer.value");
  const readOnlyItem = (linkId: string, type: QuestionnaireItem['type'], extra: Partial<QuestionnaireItem> = {}): QuestionnaireItem => ({
    linkId,
    type,
    text: linkId,
    readOnly: true,
    extension: [fromTekst],
    ...extra,
  });

  const q = (): ReturnType<typeof questionnaireOf> =>
    questionnaireOf(
      { linkId: 'tekst', type: 'string', text: 'Tekst' },
      readOnlyItem('heltall', 'integer'),
      readOnlyItem('desimal', 'decimal'),
      readOnlyItem('sant', 'boolean'),
      readOnlyItem('dato', 'date'),
      readOnlyItem('valg', 'choice', {
        answerOption: [{ valueCoding: { system: 'urn:test:valg', code: 'ja', display: 'Ja' } }],
      }),
      readOnlyItem('tom', 'boolean', { extension: [fromNothing] })
    );

  const calculated = async (): Promise<QuestionnaireResponse> => {
    const questionnaire = q();
    return calculate(
      questionnaire,
      withOccurrences(newResponse(questionnaire), 'tekst', [{ linkId: 'tekst', answer: [{ valueString: 'abc' }] }])
    );
  };

  it.each(['heltall', 'desimal', 'sant', 'dato', 'valg'])(
    'K20 (PDR-REFERO-001): equivalence class, the text abc in a readOnly %s item gives no answer',
    async linkId => {
      expect(answersOf((await calculated()).item, linkId)).toEqual([]);
    }
  );

  it('K20 (PDR-REFERO-001): boundary value, an empty result in a readOnly boolean tom gives no answer, not false', async () => {
    expect(answersOf((await calculated()).item, 'tom')).toEqual([]);
  });

  it('K20 (PDR-REFERO-001): an answer that fit before is removed when tekst becomes abc, and stays out when tekst is emptied', async () => {
    const questionnaire = q();
    const withTekst = (response: QuestionnaireResponse, value?: string): QuestionnaireResponse =>
      withOccurrences(response, 'tekst', [{ linkId: 'tekst', ...(value !== undefined && { answer: [{ valueString: value }] }) }]);

    const twelve = await calculate(questionnaire, withTekst(newResponse(questionnaire), '12'));
    const abc = await calculate(questionnaire, withTekst(twelve, 'abc'));
    const empty = await calculate(questionnaire, withTekst(abc, undefined));

    expect(answersOf(twelve.item, 'heltall')).toEqual([{ valueInteger: 12 }]);
    expect(answersOf(abc.item, 'heltall')).toEqual([]);
    expect(answersOf(empty.item, 'heltall')).toEqual([]);
  });

  it('K20 (PDR-REFERO-001): the string source tekst keeps its answer abc', async () => {
    expect(answersOf((await calculated()).item, 'tekst')).toEqual([{ valueString: 'abc' }]);
  });
});

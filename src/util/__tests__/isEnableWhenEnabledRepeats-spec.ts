import { describe, it, expect } from 'vitest';

import type { Path } from '../refero-core';
import type { QuestionnaireItemEnableWhen, QuestionnaireResponseItem } from 'fhir/r4';

import { isEnableWhenEnabled } from '../isEnableWhenEnabled';

const confirmed: QuestionnaireItemEnableWhen[] = [{ question: 'bekreft', operator: '=', answerBoolean: true }];
const repetition = (value: boolean): QuestionnaireResponseItem => ({
  linkId: 'gruppe',
  item: [
    { linkId: 'bekreft', answer: [{ valueBoolean: value }] },
    { linkId: 'gruppe.info', item: [] },
  ],
});
const other: QuestionnaireResponseItem = { linkId: 'annen', item: [{ linkId: 'annen.info' }] };
const container = (...items: QuestionnaireResponseItem[]): QuestionnaireResponseItem => ({ linkId: 'container', item: items });

const outside: Path[] = [
  { linkId: 'annen', index: 0 },
  { linkId: 'annen.info', index: 0 },
];
const inContainer = (path: Path[]): Path[] => [{ linkId: 'container', index: 0 }, ...path];
const inRepetition = (index: number): Path[] => [
  { linkId: 'gruppe', index },
  { linkId: 'gruppe.info', index: 0 },
];

describe('enableWhen on a question in a repeating group', () => {
  it('is on outside the group when any repetition matches', () => {
    expect(isEnableWhenEnabled(confirmed, undefined, outside, [repetition(false), repetition(true), other])).toBe(true);
    expect(isEnableWhenEnabled(confirmed, undefined, outside, [repetition(false), repetition(false), other])).toBe(false);
  });

  it('is on outside the group when any repetition matches, also when the groups are inside another group', () => {
    const items = [container(repetition(false), repetition(true), other)];
    expect(isEnableWhenEnabled(confirmed, undefined, inContainer(outside), items)).toBe(true);
    expect(isEnableWhenEnabled(confirmed, undefined, inContainer(outside), [container(repetition(false), repetition(false), other)])).toBe(
      false
    );
  });

  it('is on when an answer nested under a question in a later repetition matches', () => {
    const navn = (answer?: QuestionnaireResponseItem['answer']): QuestionnaireResponseItem => ({
      linkId: 'gruppe',
      item: [{ linkId: 'navn', ...(answer && { answer }) }],
    });
    const exists: QuestionnaireItemEnableWhen[] = [{ question: 'navn.mengde', operator: 'exists', answerBoolean: true }];
    const items = [
      container(
        navn([{ valueString: 'a', item: [{ linkId: 'navn.mengde' }] }]),
        navn([{ valueString: 'b', item: [{ linkId: 'navn.mengde', answer: [{ valueQuantity: { value: 25 } }] }] }]),
        other
      ),
    ];
    expect(isEnableWhenEnabled(exists, undefined, inContainer(outside), items)).toBe(true);
  });

  it('with enableBehavior all, needs every repetition outside the group to match', () => {
    const check = (...values: boolean[]): boolean =>
      isEnableWhenEnabled(confirmed, 'all', inContainer(outside), [container(...values.map(repetition), other)]);
    expect(check(true, false)).toBe(false);
    expect(check(true, true)).toBe(true);
  });

  it('checks only its own repetition inside the group', () => {
    const items = [container(repetition(false), repetition(true), other)];
    expect(isEnableWhenEnabled(confirmed, undefined, inContainer(inRepetition(0)), items)).toBe(false);
    expect(isEnableWhenEnabled(confirmed, undefined, inContainer(inRepetition(1)), items)).toBe(true);
  });
});

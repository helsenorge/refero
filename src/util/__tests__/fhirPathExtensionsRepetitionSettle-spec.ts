import { describe, it, expect } from 'vitest';

import type { Extension, Questionnaire, QuestionnaireItem, QuestionnaireResponse, QuestionnaireResponseItem } from 'fhir/r4';

import { withRepetitionsApplied } from '../FhirPathExtensions';

const ALL_MEDISIN = "%resource.descendants().where(linkId='medisin')";
const repetitionContext = (expression: string, name = 'row'): Extension => ({
  url: 'http://helsenorge.no/fhir/StructureDefinition/sdf-item-repetition-context',
  valueExpression: { language: 'text/fhirpath', name, expression },
});
const calc = (expression: string): Extension[] => [
  {
    url: 'http://hl7.org/fhir/uv/sdc/StructureDefinition/sdc-questionnaire-calculatedExpression',
    valueExpression: { language: 'text/fhirpath', expression },
  },
];
const fromRow = (linkId: string, name = 'row'): Extension[] => calc(`%${name}.descendants().where(linkId='${linkId}').answer.value`);
const isTrue = (question: string): QuestionnaireItem['enableWhen'] => [{ question, operator: '=', answerBoolean: true }];

const medisin: QuestionnaireItem = {
  linkId: 'medisin',
  type: 'group',
  repeats: true,
  item: [
    { linkId: 'medisin.navn', type: 'string' },
    { linkId: 'medisin.vis', type: 'boolean' },
  ],
};
const medisinRow = (navn: string, vis: boolean): QuestionnaireResponseItem => ({
  linkId: 'medisin',
  item: [
    { linkId: 'medisin.navn', answer: [{ valueString: navn }] },
    { linkId: 'medisin.vis', answer: [{ valueBoolean: vis }] },
  ],
});
const ROWS = [medisinRow('Paracet', true), medisinRow('Ibux', false), medisinRow('Aspirin', true)];

const calculate = (
  items: QuestionnaireItem[],
  responseItems: QuestionnaireResponseItem[],
  rows: QuestionnaireResponseItem[] = ROWS
): QuestionnaireResponse =>
  withRepetitionsApplied({ resourceType: 'Questionnaire', status: 'active', item: [medisin, ...items] } as Questionnaire, {
    resourceType: 'QuestionnaireResponse',
    status: 'in-progress',
    item: [...rows, ...responseItems],
  });

const occurrencesIn = (items: QuestionnaireResponseItem[] | undefined, linkId: string): QuestionnaireResponseItem[] =>
  (items ?? []).flatMap(item => [
    ...(item.linkId === linkId ? [item] : []),
    ...occurrencesIn([...(item.item ?? []), ...(item.answer ?? []).flatMap(a => a.item ?? [])], linkId),
  ]);
const stringsIn = (item: QuestionnaireResponseItem, linkId: string): (string | undefined)[] =>
  occurrencesIn([item], linkId).flatMap(found => (found.answer ?? []).map(a => a.valueString));

describe('Settling enableWhen in a repetition context', () => {
  it('checks a condition of the repetition context on its own rows per row', () => {
    const response = calculate(
      [
        {
          linkId: 'kopi',
          type: 'group',
          repeats: true,
          readOnly: true,
          extension: [repetitionContext(ALL_MEDISIN)],
          enableWhen: isTrue('kopi.vis'),
          item: [
            { linkId: 'kopi.navn', type: 'string', readOnly: true, extension: fromRow('medisin.navn') },
            { linkId: 'kopi.vis', type: 'boolean', readOnly: true, extension: fromRow('medisin.vis') },
          ],
        },
      ],
      []
    );

    expect(occurrencesIn(response.item, 'kopi').map(row => stringsIn(row, 'kopi.navn'))).toEqual([['Paracet'], ['Aspirin']]);
  });

  it('checks the condition of a repeating item in a row against its own occurrence', () => {
    const response = calculate(
      [
        {
          linkId: 'kopi',
          type: 'group',
          readOnly: true,
          repeats: true,
          extension: [repetitionContext("%resource.descendants().where(linkId='medisin').first()")],
          item: [
            {
              linkId: 'kopi.liste',
              type: 'group',
              repeats: true,
              readOnly: true,
              extension: [repetitionContext(ALL_MEDISIN, 'element')],
              enableWhen: isTrue('kopi.liste.vis'),
              item: [
                { linkId: 'kopi.liste.navn', type: 'string', readOnly: true, extension: fromRow('medisin.navn', 'element') },
                { linkId: 'kopi.liste.vis', type: 'boolean', readOnly: true, extension: fromRow('medisin.vis', 'element') },
              ],
            },
          ],
        },
      ],
      []
    );

    const liste = occurrencesIn(response.item, 'kopi.liste');
    expect(liste.map(item => stringsIn(item, 'kopi.liste.navn'))).toEqual([['Paracet'], ['Aspirin']]);
  });

  it('checks the condition of the repetition context once under each parent', () => {
    const avdeling = (vis: boolean): QuestionnaireResponseItem => ({
      linkId: 'avdeling',
      item: [{ linkId: 'avdeling.vis', answer: [{ valueBoolean: vis }] }],
    });
    const response = calculate(
      [
        {
          linkId: 'avdeling',
          type: 'group',
          repeats: true,
          item: [
            { linkId: 'avdeling.vis', type: 'boolean' },
            {
              linkId: 'avdeling.kopi',
              type: 'group',
              repeats: true,
              readOnly: true,
              extension: [repetitionContext(ALL_MEDISIN)],
              enableWhen: isTrue('avdeling.vis'),
              item: [{ linkId: 'avdeling.kopi.navn', type: 'string', readOnly: true, extension: fromRow('medisin.navn') }],
            },
          ],
        },
      ],
      [avdeling(true), avdeling(false)]
    );

    const perParent = occurrencesIn(response.item, 'avdeling').map(parent =>
      occurrencesIn(parent.item, 'avdeling.kopi').map(row => stringsIn(row, 'avdeling.kopi.navn'))
    );
    expect(perParent).toEqual([[['Paracet'], ['Ibux'], ['Aspirin']], [[]]]);
  });

  it('reads a condition on the question that holds the item in that row', () => {
    const response = calculate(
      [
        {
          linkId: 'alle-medisiner',
          type: 'string',
          repeats: true,
          readOnly: true,
          extension: [repetitionContext(ALL_MEDISIN), ...fromRow('medisin.navn')],
          item: [
            {
              linkId: 'alle-medisiner.kopi',
              type: 'string',
              readOnly: true,
              extension: fromRow('medisin.navn'),
              enableWhen: [{ question: 'alle-medisiner', operator: '=', answerString: 'Ibux' }],
            },
          ],
        },
      ],
      []
    );

    expect(occurrencesIn(response.item, 'alle-medisiner').map(item => stringsIn(item, 'alle-medisiner.kopi'))).toEqual([[], ['Ibux'], []]);
  });
});

describe('A condition of a repeating item that points into its own rows, as the form shows it', () => {
  const NAMES = ['Paracet', 'Ibux', 'Aspirin'];
  const rowsWith = (...vis: boolean[]): QuestionnaireResponseItem[] => vis.map((on, index) => medisinRow(NAMES[index], on));
  const minOccurs = (value: number): Extension => ({
    url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-minOccurs',
    valueInteger: value,
  });

  const kopi = (extension: Extension[] = []): QuestionnaireItem => ({
    linkId: 'kopi',
    type: 'group',
    repeats: true,
    readOnly: true,
    extension: [repetitionContext(ALL_MEDISIN), ...extension],
    enableWhen: isTrue('kopi.vis'),
    item: [
      { linkId: 'kopi.navn', type: 'string', readOnly: true, extension: fromRow('medisin.navn') },
      { linkId: 'kopi.vis', type: 'boolean', readOnly: true, extension: fromRow('medisin.vis') },
    ],
  });
  const kopiNames = (rows: QuestionnaireResponseItem[], extension?: Extension[]): (string | undefined)[][] =>
    occurrencesIn(calculate([kopi(extension)], [], rows).item, 'kopi').map(row => stringsIn(row, 'kopi.navn'));

  const listeNames = (rows: QuestionnaireResponseItem[]): (string | undefined)[][] => {
    const response = calculate(
      [
        {
          linkId: 'ramme',
          type: 'group',
          repeats: true,
          readOnly: true,
          extension: [repetitionContext("%resource.descendants().where(linkId='medisin').first()")],
          item: [
            {
              ...kopi(),
              linkId: 'liste',
              extension: [repetitionContext(ALL_MEDISIN, 'element')],
              enableWhen: isTrue('liste.vis'),
              item: [
                { linkId: 'liste.navn', type: 'string', readOnly: true, extension: fromRow('medisin.navn', 'element') },
                { linkId: 'liste.vis', type: 'boolean', readOnly: true, extension: fromRow('medisin.vis', 'element') },
              ],
            },
          ],
        },
      ],
      [],
      rows
    );
    return occurrencesIn(response.item, 'liste').map(item => stringsIn(item, 'liste.navn'));
  };

  it('clears every row of a repetition context when its first row is off', () => {
    expect(kopiNames(rowsWith(false, true))).toEqual([[]]);
  });

  it('clears every occurrence of a repeating item in a row when its first occurrence is off', () => {
    expect(listeNames(rowsWith(false, true))).toEqual([[]]);
  });

  it('keeps an off row below minOccurs empty and an on row with its values', () => {
    expect(kopiNames(rowsWith(true, false, true), [minOccurs(2)])).toEqual([['Paracet'], [], ['Aspirin']]);
  });

  it('deletes an off row above minOccurs', () => {
    expect(kopiNames(rowsWith(true, true, false), [minOccurs(2)])).toEqual([['Paracet'], ['Ibux']]);
  });
});

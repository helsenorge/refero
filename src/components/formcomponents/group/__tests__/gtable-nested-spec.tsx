import { renderRefero, screen, waitFor, within } from '@test/test-utils.tsx';

import type { Questionnaire, QuestionnaireItem, QuestionnaireResponse } from 'fhir/r4';

import { getResources } from '../../../../../preview/resources/referoResources';

const resources = getResources('');
const gtable = {
  url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
  valueCodeableConcept: { coding: [{ system: 'http://hl7.org/fhir/ValueSet/questionnaire-item-control', code: 'gtable' }] },
};

const render = async (questionnaire: Questionnaire, questionnaireResponse?: QuestionnaireResponse, pdf = false): Promise<void> => {
  await waitFor(async () => await renderRefero({ questionnaire, props: { resources, pdf, questionnaireResponse } }));
};

const form = (outer: Partial<QuestionnaireItem> = {}, details: Partial<QuestionnaireItem> = {}): Questionnaire => ({
  resourceType: 'Questionnaire',
  status: 'draft',
  item: [
    {
      linkId: 'rad',
      text: 'Rader',
      type: 'group',
      repeats: true,
      extension: [gtable],
      ...outer,
      item: [
        { linkId: 'navn', text: 'Navn', type: 'string' },
        {
          linkId: 'detaljer',
          text: 'Detaljer',
          type: 'group',
          ...details,
          item: [{ linkId: 'merknad', text: 'Merknad', type: 'string' }],
        },
        {
          linkId: 'doser',
          text: 'Doser',
          type: 'group',
          repeats: true,
          extension: [gtable],
          item: [{ linkId: 'tid', text: 'Tid', type: 'string' }],
        },
      ],
    },
  ],
});

const row = (navn: string, merknad: string, tider: string[]): NonNullable<QuestionnaireResponse['item']>[number] => ({
  linkId: 'rad',
  text: 'Rader',
  item: [
    { linkId: 'navn', text: 'Navn', answer: [{ valueString: navn }] },
    { linkId: 'detaljer', text: 'Detaljer', item: [{ linkId: 'merknad', text: 'Merknad', answer: [{ valueString: merknad }] }] },
    ...tider.map(tid => ({ linkId: 'doser', text: 'Doser', item: [{ linkId: 'tid', text: 'Tid', answer: [{ valueString: tid }] }] })),
  ],
});

const response: QuestionnaireResponse = {
  resourceType: 'QuestionnaireResponse',
  status: 'in-progress',
  item: [row('Paracet', 'Etter mat', ['08', '20']), row('Ibux', 'Ved behov', ['12'])],
};

const outerTable = (): HTMLElement => screen.getAllByTestId('gtable')[0];
const outerRows = (): HTMLElement[] =>
  within(outerTable())
    .getAllByRole('row')
    .filter(element => element.closest('[data-testid="gtable"]') === outerTable() && element.parentElement?.tagName === 'TBODY');
const headerTexts = (table: HTMLElement): string[] =>
  within(table)
    .getAllByRole('columnheader')
    .filter(header => header.closest('[data-testid="gtable"]') === table)
    .map(header => header.textContent ?? '');

describe('gtable with groups as columns', () => {
  it('shows a group child as a column named after the group', async () => {
    await render(form(), response);
    expect(headerTexts(outerTable())).toEqual(expect.arrayContaining(['Navn', 'Detaljer', 'Doser']));
  });

  it('renders the questions of a group column in the cell with their own labels', async () => {
    await render(form(), response);
    const [first] = outerRows();
    expect(within(first).getByLabelText('Merknad')).toHaveValue('Etter mat');
  });

  it('does not repeat the group text inside its cell, since the column header names it', async () => {
    await render(form(), response);
    const [first] = outerRows();
    const cell = within(first).getByTestId('detaljer-0');
    expect(within(cell).queryByText('Detaljer')).not.toBeInTheDocument();
  });

  it('gives a nested gtable its own table in each row, with the repetitions of that row', async () => {
    await render(form(), response);
    const rows = outerRows();
    const nested = rows.map(element => within(element).getByTestId('gtable'));
    expect(nested).toHaveLength(2);
    expect(
      within(nested[0])
        .getAllByRole('textbox')
        .map(box => (box as HTMLInputElement).value)
    ).toEqual(['08', '20']);
    expect(
      within(nested[1])
        .getAllByRole('textbox')
        .map(box => (box as HTMLInputElement).value)
    ).toEqual(['12']);
  });

  it('keeps a nested gtable read-only when the outer table is read-only', async () => {
    await render(form({ readOnly: true }), response);
    const [first] = outerRows();
    const nested = within(first).getByTestId('gtable');
    expect(within(nested).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(nested).getByText('08')).toBeInTheDocument();
  });

  it('shows the content of group columns and nested gtables in the pdf', async () => {
    await render(form(), response, true);
    const [first] = outerRows();
    expect(within(first).getByText('Etter mat')).toBeInTheDocument();
    expect(within(within(first).getByTestId('gtable')).getByText('20')).toBeInTheDocument();
  });

  it('shows no buttons to add or delete a repeating group column in a read-only table', async () => {
    await render(form({ readOnly: true }, { repeats: true }), response);
    const table = outerTable();
    expect(within(table).queryByRole('button', { name: /Legg til/ })).not.toBeInTheDocument();
    expect(within(table).queryByRole('button', { name: /Slett/ })).not.toBeInTheDocument();
  });

  it('shows no buttons to add or delete a repeating group column in the pdf', async () => {
    await render(form({}, { repeats: true }), response, true);
    const table = outerTable();
    expect(within(table).queryByRole('button', { name: /Legg til/ })).not.toBeInTheDocument();
  });

  it('does not offer to sort on a group column in a read-only table', async () => {
    await render(form({ readOnly: true }), response);
    const headers = within(outerTable())
      .getAllByRole('columnheader')
      .filter(header => header.closest('[data-testid="gtable"]') === outerTable());
    const detaljer = headers.find(header => header.textContent === 'Detaljer');
    const navn = headers.find(header => header.textContent === 'Navn');
    expect(within(detaljer as HTMLElement).queryByRole('button')).not.toBeInTheDocument();
    expect(within(navn as HTMLElement).getByRole('button')).toBeInTheDocument();
  });
});

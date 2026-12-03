import { renderRefero, screen } from '@test/test-utils.tsx';

import type { Questionnaire, QuestionnaireResponse, QuestionnaireResponseItemAnswer } from 'fhir/r4';

import { getResources } from '../../../../../preview/resources/referoResources';

const resources = getResources('');
const OTHER = { system: 'http://helsenorge.no/fhir/CodeSystem/open-choice', code: 'other', display: 'Annet' };
const LAV = { system: 'urn:test', code: 'lav', display: 'Lav' };

const questionnaire = (control: 'radio-button' | 'drop-down' | 'check-box'): Questionnaire => ({
  resourceType: 'Questionnaire',
  status: 'active',
  item: [
    {
      linkId: 'niva',
      text: 'Nivå',
      type: 'open-choice',
      readOnly: true,
      answerOption: [{ valueCoding: LAV }, { valueCoding: OTHER }],
      extension: [
        {
          url: 'http://hl7.org/fhir/StructureDefinition/questionnaire-itemControl',
          valueCodeableConcept: { coding: [{ system: 'http://hl7.org/fhir/ValueSet/questionnaire-item-control', code: control }] },
        },
      ],
    },
  ],
});

const response = (answer: QuestionnaireResponseItemAnswer[]): QuestionnaireResponse => ({
  resourceType: 'QuestionnaireResponse',
  status: 'in-progress',
  item: [{ linkId: 'niva', answer }],
});

const render = async (
  control: 'radio-button' | 'drop-down' | 'check-box',
  answer: QuestionnaireResponseItemAnswer[],
  pdf = false
): Promise<void> => {
  await renderRefero({ questionnaire: questionnaire(control), props: { resources, pdf, questionnaireResponse: response(answer) } });
};

describe.each(['radio-button', 'drop-down', 'check-box'] as const)('read-only open-choice %s', control => {
  it('shows free text without «Annet»', async () => {
    await render(control, [{ valueString: 'Svært høy' }]);
    expect(screen.getByText('Svært høy')).toBeInTheDocument();
    expect(screen.queryByText(resources.ikkeBesvart)).not.toBeInTheDocument();
  });

  it('shows free text without «Annet» in the PDF', async () => {
    await render(control, [{ valueString: 'Svært høy' }], true);
    expect(screen.getByText('Svært høy')).toBeInTheDocument();
  });

  it('shows «Annet» with text as the text, as before', async () => {
    await render(control, [{ valueCoding: OTHER }, { valueString: 'Svært høy' }]);
    expect(screen.getByText('Svært høy')).toBeInTheDocument();
  });

  it('shows a chosen option by its display, as before', async () => {
    await render(control, [{ valueCoding: LAV }]);
    expect(screen.getByText('Lav')).toBeInTheDocument();
  });

  it('shows «Ikke besvart» without an answer, as before', async () => {
    await render(control, []);
    expect(screen.getByText(resources.ikkeBesvart)).toBeInTheDocument();
  });
});

import type { QuestionnaireItem, QuestionnaireResponseItemAnswer } from 'fhir/r4';

import { createQuestionnaireResponseAnswer } from '@/util/createQuestionnaireResponseAnswer';

export function hasValueX(answer: QuestionnaireResponseItemAnswer): boolean {
  if ('valueBoolean' in answer) {
    if (answer.valueBoolean !== undefined && answer.valueBoolean !== false) return true;
  }
  const otherKeys: (keyof QuestionnaireResponseItemAnswer)[] = [
    'valueDecimal',
    'valueInteger',
    'valueDate',
    'valueDateTime',
    'valueTime',
    'valueString',
    'valueCoding',
    'valueQuantity',
    'valueAttachment',
    'valueUri',
    'valueReference',
  ];
  return otherKeys.some(k => answer[k] !== undefined);
}

export function resetAnswerValuePure({
  answer,
  item,
}: {
  answer?: QuestionnaireResponseItemAnswer;
  item?: QuestionnaireItem;
}): QuestionnaireResponseItemAnswer | undefined {
  if (!answer || !item) return undefined;
  const initialAnswer = createQuestionnaireResponseAnswer(item);
  const newAnswer = nullAnswerValue(answer, initialAnswer);

  return newAnswer;
}

export function nullAnswerValue(
  answer: QuestionnaireResponseItemAnswer | undefined,
  initialAnswer?: QuestionnaireResponseItemAnswer
): QuestionnaireResponseItemAnswer | undefined {
  if (!answer) return undefined;

  const valueKeys = [
    'valueBoolean',
    'valueDecimal',
    'valueInteger',
    'valueDate',
    'valueDateTime',
    'valueTime',
    'valueString',
    'valueCoding',
    'valueQuantity',
    'valueAttachment',
    'valueUri',
    'valueReference',
  ] as const;

  type ValueKey = (typeof valueKeys)[number];

  const key = valueKeys.find(k => answer[k] !== undefined) as ValueKey | undefined;
  if (!key) return undefined;

  const out: QuestionnaireResponseItemAnswer = { ...answer };

  switch (key) {
    case 'valueBoolean': {
      const init = initialAnswer?.valueBoolean;
      out.valueBoolean = init !== undefined ? init : false;
      break;
    }
    case 'valueDecimal': {
      const init = initialAnswer?.valueDecimal;
      if (init !== undefined) out.valueDecimal = init;
      else delete out.valueDecimal;
      break;
    }
    case 'valueInteger': {
      const init = initialAnswer?.valueInteger;
      if (init !== undefined) out.valueInteger = init;
      else delete out.valueInteger;
      break;
    }
    case 'valueDate': {
      const init = initialAnswer?.valueDate;
      if (init !== undefined) out.valueDate = init;
      else delete out.valueDate;
      break;
    }
    case 'valueDateTime': {
      const init = initialAnswer?.valueDateTime;
      if (init !== undefined) out.valueDateTime = init;
      else delete out.valueDateTime;
      break;
    }
    case 'valueTime': {
      const init = initialAnswer?.valueTime;
      if (init !== undefined) out.valueTime = init;
      else delete out.valueTime;
      break;
    }
    case 'valueString': {
      const init = initialAnswer?.valueString;
      if (init !== undefined) out.valueString = init;
      else delete out.valueString;
      break;
    }
    case 'valueCoding': {
      const init = initialAnswer?.valueCoding;
      if (init !== undefined) out.valueCoding = init;
      else delete out.valueCoding;
      break;
    }
    case 'valueQuantity': {
      const init = initialAnswer?.valueQuantity;
      if (init !== undefined) out.valueQuantity = init;
      else delete out.valueQuantity;
      break;
    }
    case 'valueAttachment': {
      const init = initialAnswer?.valueAttachment;
      if (init !== undefined) out.valueAttachment = init;
      else delete out.valueAttachment;
      break;
    }
    case 'valueUri': {
      const init = initialAnswer?.valueUri;
      if (init !== undefined) out.valueUri = init;
      else delete out.valueUri;
      break;
    }
    case 'valueReference': {
      const init = initialAnswer?.valueReference;
      if (init !== undefined) out.valueReference = init;
      else delete out.valueReference;
      break;
    }
  }

  return isEmptyObject(out) ? undefined : out;
}

function isEmptyObject(obj: object | undefined | null): boolean {
  if (typeof obj !== 'object' || obj === null || obj === undefined) {
    return false;
  }

  return Object.keys(obj).length === 0;
}
export function pruneEmptyAnswers(answers: QuestionnaireResponseItemAnswer[] | undefined): QuestionnaireResponseItemAnswer[] | undefined {
  if (!answers || answers.length === 0) return undefined;
  const answersFiltered = answers.filter(answer => !isEmptyObject(answer));
  return answersFiltered.length > 0 ? answersFiltered : undefined;
}

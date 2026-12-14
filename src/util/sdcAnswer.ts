import type { Coding, Quantity, QuestionnaireItem, QuestionnaireResponseItemAnswer, Reference } from 'fhir/r4';

import itemType from '../constants/itemType';
import { getQuestionnaireUnitExtensionValue } from './extension';
import { isNumericResult } from './fhirPathOptions';

import { getDecimalValue } from '.';

const FHIR_DATE = /^([0-9]([0-9]([0-9][1-9]|[1-9]0)|[1-9]00)|[1-9]000)(-(0[1-9]|1[0-2])(-(0[1-9]|[1-2][0-9]|3[0-1]))?)?$/;
const FHIR_DATE_TIME =
  /^([0-9]([0-9]([0-9][1-9]|[1-9]0)|[1-9]00)|[1-9]000)(-(0[1-9]|1[0-2])(-(0[1-9]|[1-2][0-9]|3[0-1])(T([01][0-9]|2[0-3]):[0-5][0-9]:([0-5][0-9]|60)(\.[0-9]+)?(Z|(\+|-)((0[0-9]|1[0-3]):[0-5][0-9]|14:00)))?)?)?$/;
const FHIR_TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]:([0-5][0-9]|60)(\.[0-9]+)?$/;

const ANSWER_KEYS_BY_ITEM_TYPE: Record<string, ReadonlyArray<keyof QuestionnaireResponseItemAnswer>> = {
  [itemType.BOOLEAN]: ['valueBoolean'],
  [itemType.DECIMAL]: ['valueDecimal'],
  [itemType.INTEGER]: ['valueInteger'],
  [itemType.DATE]: ['valueDate'],
  [itemType.DATETIME]: ['valueDateTime'],
  [itemType.TIME]: ['valueTime'],
  [itemType.STRING]: ['valueString'],
  [itemType.TEXT]: ['valueString'],
  [itemType.URL]: ['valueUri'],
  [itemType.CHOICE]: ['valueCoding'],
  [itemType.OPENCHOICE]: ['valueCoding', 'valueString'],
  [itemType.ATTATCHMENT]: ['valueAttachment'],
  [itemType.REFERENCE]: ['valueReference'],
  [itemType.QUANTITY]: ['valueQuantity'],
};

export function createQuantity(item: QuestionnaireItem, value?: number | string | undefined): Quantity {
  const unit = getQuestionnaireUnitExtensionValue(item);
  const decimal = value || value === 0 ? getDecimalValue(item, Number(value)) : undefined;
  return {
    ...(unit?.display && { unit: unit.display }),
    ...(unit?.system && { system: unit.system }),
    ...(unit?.code && { code: unit.code }),
    ...(decimal !== undefined && { value: decimal }),
  };
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && isNumericResult(value.trim())) return Number(value);
  return undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCoding(value: unknown): value is Coding {
  return isObject(value) && typeof value.code === 'string' && value.code !== '';
}

function isNumericQuantity(value: unknown): value is Quantity {
  return isObject(value) && typeof value.value === 'number' && Number.isFinite(value.value);
}

const REFERENCE_KEYS: ReadonlyArray<keyof Reference> = ['id', 'extension', 'reference', 'type', 'identifier', 'display'];

function toReference(value: unknown): Reference | undefined {
  if (!isObject(value) || (value.reference === undefined && value.display === undefined)) return undefined;
  return Object.fromEntries(REFERENCE_KEYS.filter(key => value[key] !== undefined).map(key => [key, value[key]])) as Reference;
}

function matching(value: unknown, pattern: RegExp): string | undefined {
  return typeof value === 'string' && pattern.test(value) ? value : undefined;
}

export function toSdcAnswer(item: QuestionnaireItem, value: unknown): QuestionnaireResponseItemAnswer | undefined {
  switch (item.type) {
    case itemType.BOOLEAN:
      return typeof value === 'boolean' ? { valueBoolean: value } : undefined;
    case itemType.DECIMAL: {
      const number = toFiniteNumber(value);
      return number === undefined ? undefined : { valueDecimal: getDecimalValue(item, number) };
    }
    case itemType.INTEGER: {
      const number = toFiniteNumber(value);
      return number === undefined ? undefined : { valueInteger: Math.round(number) };
    }
    case itemType.QUANTITY: {
      if (isNumericQuantity(value)) return { valueQuantity: value };
      const number = toFiniteNumber(value);
      return number === undefined ? undefined : { valueQuantity: createQuantity(item, number) };
    }
    case itemType.DATE: {
      const date = matching(value, FHIR_DATE);
      return date === undefined ? undefined : { valueDate: date };
    }
    case itemType.DATETIME: {
      const dateTime = matching(value, FHIR_DATE_TIME);
      return dateTime === undefined ? undefined : { valueDateTime: dateTime };
    }
    case itemType.TIME: {
      const time = matching(value, FHIR_TIME);
      return time === undefined ? undefined : { valueTime: time };
    }
    case itemType.STRING:
    case itemType.TEXT:
      return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
        ? { valueString: String(value) }
        : undefined;
    case itemType.CHOICE:
      return isCoding(value) ? { valueCoding: value } : undefined;
    case itemType.OPENCHOICE:
      if (typeof value === 'string') return { valueString: value };
      return isCoding(value) ? { valueCoding: value } : undefined;
    case itemType.ATTATCHMENT:
      return isObject(value) ? { valueAttachment: value } : undefined;
    case itemType.URL:
      return typeof value === 'string' ? { valueUri: value } : undefined;
    case itemType.REFERENCE: {
      const reference = toReference(value);
      return reference === undefined ? undefined : { valueReference: reference };
    }
    default:
      return undefined;
  }
}

export function answerFitsItemType(item: QuestionnaireItem, answer: QuestionnaireResponseItemAnswer): boolean {
  const allowed = ANSWER_KEYS_BY_ITEM_TYPE[item.type] ?? [];
  const valueKeys = (Object.keys(answer) as Array<keyof QuestionnaireResponseItemAnswer>).filter(
    key => key.startsWith('value') && answer[key] !== undefined
  );
  return valueKeys.length > 0 && valueKeys.every(key => allowed.includes(key));
}

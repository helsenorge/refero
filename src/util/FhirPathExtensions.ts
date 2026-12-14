import type {
  Questionnaire,
  QuestionnaireItem,
  QuestionnaireResponse,
  QuestionnaireResponseItemAnswer,
  QuestionnaireResponseItem,
  Extension,
  Coding,
  Quantity,
  Attachment,
} from 'fhir/r4';

import itemType from '../constants/itemType';
import {
  ALL_DEPENDENCIES,
  analyzeExpression,
  resolveLinkIdFilters,
  ResponseIndex,
  type ExpressionAnalysis,
  type ExpressionDependencies,
} from './expressionDependencies';
import {
  getAnyCopyExtension,
  getCalculatedExpressionExtension,
  getCopyExpressionText,
  getItemControlExtensionValue,
  getItemCopyVariableName,
  getMinOccursExtensionValue,
  getRepetitionContextExtension,
  isItemCopyTarget,
  isSdcCalculationAllowed,
} from './extension';
import { evaluateOnPrivateCopy, type FhirPathEnvVars } from './fhirpathHelper';
import {
  isNumericResult,
  resolveFhirPathCalculationOptions,
  type FhirPathCalculationOptions,
  type ResolvedFhirPathCalculationOptions,
} from './fhirPathOptions';
import { isEnableWhenEnabled, isEnabledWithParents } from './isEnableWhenEnabled';
import {
  enableWhenMatchesAnswer,
  getAllResponseitemsByLinkIdAndQuestionnaireResponse,
  getQuestionnaireDefinitionItem,
  getResponseItemsWithLinkId,
  getResponseItemWithPath,
  type Path,
} from './refero-core';
import { hasValueX, pruneEmptyAnswers, resetAnswerValuePure } from './resetAnswerValue';
import { answerFitsItemType, createQuantity, toSdcAnswer } from './sdcAnswer';
import { isQuantity } from './typeguards';

import { getDecimalValue } from '.';

import { Extensions } from '@/constants/extensions';
import { OPEN_CHOICE_ID } from '@/constants/index';
import itemControlConstants from '@/constants/itemcontrol';

function answersTheItemHolds(qItem: QuestionnaireItem, answers: QuestionnaireResponseItemAnswer[]): QuestionnaireResponseItemAnswer[] {
  const isCheckbox = getItemControlExtensionValue(qItem)?.some(coding => coding.code === itemControlConstants.CHECKBOX) ?? false;
  if (qItem.repeats || isCheckbox) return answers;
  return firstAnswer(qItem, answers);
}

function firstAnswer(qItem: QuestionnaireItem, answers: QuestionnaireResponseItemAnswer[]): QuestionnaireResponseItemAnswer[] {
  const candidates = qItem.type === itemType.OPENCHOICE ? answers.filter(answer => answer.valueCoding?.code !== OPEN_CHOICE_ID) : answers;
  return candidates.slice(0, 1);
}

export interface AnswerPad {
  [linkId: string]: number | undefined | string | Coding | boolean | Coding[] | Quantity | QuestionnaireResponseItemAnswer[] | null;
}

export interface Repetitions {
  parentPath: Path[];
  linkId: string;
  items: QuestionnaireResponseItem[];
  siblingOrder: string[];
}

function isResponseItemList(result: unknown[]): result is QuestionnaireResponseItem[] {
  return (
    result.length > 0 &&
    result.every(r => typeof r === 'object' && r !== null && typeof (r as QuestionnaireResponseItem).linkId === 'string')
  );
}

interface RepetitionElements {
  rowValues: unknown[];
  extension: Extension;
}

function toPlainItems(items: QuestionnaireResponseItem[]): QuestionnaireResponseItem[] {
  return JSON.parse(JSON.stringify(items));
}

function answersWithoutNestedItems(item: QuestionnaireResponseItem): QuestionnaireResponseItemAnswer[] {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return (item.answer ?? []).map(({ item: _nested, ...answer }) => answer);
}

function emptyResponseItem(qItem: QuestionnaireItem): QuestionnaireResponseItem {
  const responseItem: QuestionnaireResponseItem = { linkId: qItem.linkId, ...(qItem.text && { text: qItem.text }) };
  if (!qItem.item?.length) return responseItem;
  const children = qItem.item.map(emptyResponseItem);
  return qItem.type === itemType.GROUP ? { ...responseItem, item: children } : { ...responseItem, answer: [{ item: children }] };
}

export function withoutDisabledAnswers(
  qItems: QuestionnaireItem[],
  children: QuestionnaireResponseItem[],
  response: QuestionnaireResponse
): QuestionnaireResponseItem[] {
  const result = [...children];
  const answersOf = (linkId: string): QuestionnaireResponseItemAnswer[] | undefined => {
    const inCopy = getResponseItemsWithLinkId(linkId, result);
    const found = inCopy.length > 0 ? inCopy : getResponseItemsWithLinkId(linkId, response.item);
    return found.length > 0 ? found.flatMap(item => item.answer ?? []) : undefined;
  };
  result.forEach((child, index) => {
    const qChild = qItems.find(q => q.linkId === child.linkId);
    if (!qChild?.enableWhen?.length || !child.answer) return;
    const matches = qChild.enableWhen.map(condition => enableWhenMatchesAnswer(condition, answersOf(condition.question)));
    const enabled = qChild.enableBehavior === 'all' ? matches.every(Boolean) : matches.some(Boolean);
    if (!enabled) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { answer: _removed, ...withoutAnswer } = child;
      result[index] = withoutAnswer;
    }
  });
  return result;
}

function occurrencesKeptWhenDisabled(qItem: QuestionnaireItem): number {
  return Math.max(getMinOccursExtensionValue(qItem) ?? 0, 1);
}

function childLists(responseItem: QuestionnaireResponseItem): QuestionnaireResponseItem[][] {
  return [responseItem.item, ...(responseItem.answer ?? []).map(answer => answer.item)].filter(
    (list): list is QuestionnaireResponseItem[] => !!list
  );
}

function clearAnswers(qItem: QuestionnaireItem, responseItem: QuestionnaireResponseItem): void {
  for (const list of childLists(responseItem)) {
    for (const child of list) {
      const qChild = qItem.item?.find(q => q.linkId === child.linkId);
      if (qChild) clearAnswers(qChild, child);
    }
  }
  const answers = pruneEmptyAnswers(
    responseItem.answer?.map(answer => (hasValueX(answer) ? { ...resetAnswerValuePure({ answer, item: qItem }) } : answer))
  );
  if (answers) responseItem.answer = answers;
  else delete responseItem.answer;
}

function clearDisabledDescendants(
  qItem: QuestionnaireItem,
  responseItem: QuestionnaireResponseItem,
  path: Path[],
  responseItems: QuestionnaireResponseItem[]
): void {
  for (const list of childLists(responseItem)) {
    for (const qChild of qItem.item ?? []) {
      const occurrences = list.filter(child => child.linkId === qChild.linkId);
      occurrences.forEach((occurrence, index) => {
        const childPath: Path[] = [...path, { linkId: qChild.linkId, ...(qChild.repeats && { index }) }];
        if (!qChild.enableWhen?.length || isEnableWhenEnabled(qChild.enableWhen, qChild.enableBehavior, childPath, responseItems)) {
          clearDisabledDescendants(qChild, occurrence, childPath, responseItems);
          return;
        }
        clearAnswers(qChild, occurrence);
        if (qChild.repeats && index >= occurrencesKeptWhenDisabled(qChild)) list.splice(list.indexOf(occurrence), 1);
      });
    }
  }
}

function settleEnableWhen(
  questionnaire: Questionnaire,
  qItem: QuestionnaireItem,
  occurrences: QuestionnaireResponseItem[],
  parentPath: Path[],
  responseItems: QuestionnaireResponseItem[]
): QuestionnaireResponseItem[] {
  return occurrences.filter((occurrence, index) => {
    const path: Path[] = [...parentPath, { linkId: qItem.linkId, index }];
    if (isEnabledWithParents(questionnaire, path, responseItems)) {
      clearDisabledDescendants(qItem, occurrence, path, responseItems);
      return true;
    }
    clearAnswers(qItem, occurrence);
    return index < occurrencesKeptWhenDisabled(qItem);
  });
}

export function getChildResponseItems(responseItem: QuestionnaireResponseItem): QuestionnaireResponseItem[] {
  return [...(responseItem.item ?? []), ...(responseItem.answer ?? []).flatMap(answer => answer.item ?? [])];
}
export function applyRepetitions(
  response: QuestionnaireResponse,
  questionnaire: Questionnaire | null | undefined,
  repetitions: Repetitions[]
): void {
  for (const repetition of repetitions) {
    const siblings = getOrCreateSiblingsForRepetitions(response, questionnaire, repetition);
    if (!siblings) continue;

    const current = siblings.filter(sibling => sibling.linkId === repetition.linkId);
    if (JSON.stringify(current) === JSON.stringify(repetition.items)) continue;

    let insertAt = siblings.findIndex(sibling => sibling.linkId === repetition.linkId);
    if (insertAt === -1) {
      const ownPosition = repetition.siblingOrder.indexOf(repetition.linkId);
      insertAt = siblings.findIndex(sibling => repetition.siblingOrder.indexOf(sibling.linkId) > ownPosition);
      if (insertAt === -1) insertAt = siblings.length;
    }
    for (let i = siblings.length - 1; i >= 0; i--) {
      if (siblings[i].linkId === repetition.linkId) siblings.splice(i, 1);
    }
    siblings.splice(insertAt, 0, ...repetition.items);
  }
}

function getOrCreateSiblingsForRepetitions(
  response: QuestionnaireResponse,
  questionnaire: Questionnaire | null | undefined,
  repetition: Repetitions
): QuestionnaireResponseItem[] | undefined {
  if (repetition.parentPath.length === 0) {
    response.item ??= [];
    return response.item;
  }
  const parent = getResponseItemWithPath(repetition.parentPath, { Content: response });
  if (!parent) return undefined;
  const parentLinkId = repetition.parentPath[repetition.parentPath.length - 1].linkId;
  if (getQuestionnaireDefinitionItem(parentLinkId, questionnaire?.item)?.type === itemType.GROUP) {
    parent.item ??= [];
    return parent.item;
  }
  parent.answer ??= [];
  if (parent.answer.length === 0) parent.answer.push({});
  parent.answer[0].item ??= [];
  return parent.answer[0].item;
}

function containsRepetitionTarget(items: QuestionnaireItem[] | undefined): boolean {
  return (items ?? []).some(item => isItemCopyTarget(item) || containsRepetitionTarget(item.item));
}

export function withRepetitionsApplied(questionnaire: Questionnaire, response: QuestionnaireResponse): QuestionnaireResponse {
  if (!containsRepetitionTarget(questionnaire.item)) return response;
  const engine = new FhirPathExtensions(questionnaire);
  const repetitions = engine.collectRepetitions(engine.evaluateAllExpressions(response));
  const result = structuredClone(response);
  applyRepetitions(result, questionnaire, repetitions);
  return result;
}

const MEMO_ENTRIES_PER_ITEM = 3;

interface MemoEntry {
  extension: Extension;
  signature: string;
  result: EvaluatedExpression;
}

interface EvaluatedExpression {
  answers: QuestionnaireResponseItemAnswer[] | null;
  omitted: boolean;
}

export enum FhirPathItemType {
  QUESTION_FHIRPATH_SCORE = 'QUESTION_FHIRPATH_SCORE',
  QUESTION_FHIRPATH_COPY = 'QUESTION_FHIRPATH_COPY',
  NONE = 'NONE',
}

export function fhirPathItemType(item: QuestionnaireItem): FhirPathItemType {
  if (item.extension) {
    for (const extension of item.extension) {
      if (extension.url === Extensions.COPY_EXPRESSION_URL) {
        return FhirPathItemType.QUESTION_FHIRPATH_COPY;
      }
      if (
        extension.url === Extensions.CALCULATED_EXPRESSION_URL ||
        (extension.url === Extensions.SDC_CALCULATED_EXPRESSION_URL && isSdcCalculationAllowed(item))
      ) {
        return FhirPathItemType.QUESTION_FHIRPATH_SCORE;
      }
    }
  }

  return FhirPathItemType.NONE;
}
export class FhirPathExtensions {
  private questionnaire: Questionnaire;
  private questionnaireForExpressions?: Questionnaire;
  private options: ResolvedFhirPathCalculationOptions;
  private fhirScoreCache: Map<string, QuestionnaireItem> = new Map<string, QuestionnaireItem>();
  private repetitionTargets: Set<string> = new Set<string>();
  /**
   * Recent results per linkId, with the expression and the signature of the response parts they were computed
   * from. A result is reused when the signature matches; see expressionDependencies.
   */
  private memo = new Map<string, MemoEntry[]>();
  private analyses = new Map<Extension, { analysis: ExpressionAnalysis; dependencies?: string[] }>();
  private questionnaireLinkIds?: Set<string>;
  private responseIndex?: { response: QuestionnaireResponse; index: ResponseIndex };
  /** The private copy expressions are evaluated against, made once per response instead of once per expression. */
  private evaluationCopy?: { source: QuestionnaireResponse; copy: QuestionnaireResponse };

  constructor(questionnaire: Questionnaire, options?: FhirPathCalculationOptions) {
    this.questionnaire = questionnaire;
    this.options = resolveFhirPathCalculationOptions(options);
    this.initializeCaches(questionnaire);
  }

  private initializeCaches(questionnaire: Questionnaire): void {
    this.traverseQuestionnaire(questionnaire);
  }

  private traverseQuestionnaire(qItem: Questionnaire | QuestionnaireItem, insideRepetition = false): void {
    const isTarget = this.isOfTypeQuestionnaireItem(qItem) && isItemCopyTarget(qItem);
    if (isTarget) {
      this.repetitionTargets.add(qItem.linkId);
    }

    if (qItem.item) {
      for (const subItem of qItem.item) {
        this.traverseQuestionnaire(subItem, insideRepetition || isTarget);
      }
    }

    if (insideRepetition || isTarget) {
      return;
    }
    return this.processItem(qItem);
  }

  private processItem(qItem: Questionnaire | QuestionnaireItem): void {
    if (!this.isOfTypeQuestionnaireItem(qItem)) {
      return;
    }

    const type = fhirPathItemType(qItem);

    switch (type) {
      case FhirPathItemType.QUESTION_FHIRPATH_COPY:
      case FhirPathItemType.QUESTION_FHIRPATH_SCORE:
        this.fhirScoreCache.set(qItem.linkId, qItem);
        break;
      default:
        break;
    }
  }

  private isOfTypeQuestionnaireItem(item: Questionnaire | QuestionnaireItem): item is QuestionnaireItem {
    return 'type' in item;
  }

  /**
   * Environment variables made available to every expression in this
   * questionnaire. %questionnaire lets an expression reach the definition side
   * of the form - answerOption, ordinalValue, item.code and so on - instead of
   * only the answers. %resource is bound to the QuestionnaireResponse by
   * evaluateOnPrivateCopy.
   *
   * %questionnaire is a private copy: fhirpath.js attaches a __path__ property
   * to objects it returns, which would mutate, or throw on, a frozen original.
   */
  private getEnvVars(): FhirPathEnvVars {
    this.questionnaireForExpressions ??= structuredClone(this.questionnaire);
    return { questionnaire: this.questionnaireForExpressions };
  }

  /**
   * Picks the expression to evaluate for an item that may carry both a copy
   * expression and a calculated expression.
   *
   * legacyPreference is the extension that this particular code path has always
   * preferred. The two paths disagree, which is why 'legacy' has to be told
   * where it is being called from.
   */
  private getExpressionExtension(qItem: QuestionnaireItem, legacyPreference: 'copy' | 'calculated'): Extension | undefined {
    if (qItem.type === itemType.DISPLAY || qItem.type === itemType.GROUP) return undefined;
    const calculatedExtension = getCalculatedExpressionExtension(qItem);
    const copyExtension = getAnyCopyExtension(qItem);

    switch (this.options.expressionPriority) {
      case 'copy-first':
        return copyExtension ?? calculatedExtension;
      case 'calculated-first':
        return calculatedExtension ?? copyExtension;
      default:
        return legacyPreference === 'copy' ? (copyExtension ?? calculatedExtension) : (calculatedExtension ?? copyExtension);
    }
  }

  private toDecimalAnswer(qItem: QuestionnaireItem, value: string | number | undefined): QuestionnaireResponseItemAnswer | undefined {
    if (this.options.omitNonNumericResults && !isNumericResult(value)) {
      return undefined;
    }
    if (this.options.keepZeroValues) {
      return {
        valueDecimal: value === null || value === undefined ? undefined : getDecimalValue(qItem, Number(value)),
      };
    }
    return { valueDecimal: getDecimalValue(qItem, value !== 0 && value !== null ? Number(value) : undefined) };
  }

  private toIntegerAnswer(value: string | number): QuestionnaireResponseItemAnswer | undefined {
    const isNumeric = isNumericResult(value);
    if (this.options.omitNonNumericResults && !isNumeric) {
      return undefined;
    }
    return { valueInteger: isNumeric ? Math.round(Number(value)) : 0 };
  }
  public evaluateAllExpressions(questionnaireResponse: QuestionnaireResponse): QuestionnaireResponse {
    try {
      return this.evaluateCalculatedExpressions(questionnaireResponse);
    } finally {
      this.evaluationCopy = undefined;
      this.responseIndex = undefined;
    }
  }

  /**
   * Dropped at the end of every public call, so a response that is changed in place between calls is never
   * evaluated from a stale copy.
   */
  private getEvaluationCopy(response: QuestionnaireResponse): QuestionnaireResponse {
    if (this.evaluationCopy?.source !== response) {
      this.evaluationCopy = { source: response, copy: structuredClone(response) };
    }
    return this.evaluationCopy.copy;
  }

  public calculateFhirScore(questionnaireResponse: QuestionnaireResponse): AnswerPad {
    const answerPad: AnswerPad = {};
    try {
      for (const [key, value] of this.fhirScoreCache) {
        const expressionExtension = this.getExpressionExtension(value, 'calculated');
        if (!expressionExtension) continue;
        answerPad[key] = this.evaluateExpressionDetailed(value, expressionExtension, questionnaireResponse).answers;
      }
    } finally {
      this.evaluationCopy = undefined;
      this.responseIndex = undefined;
    }
    return answerPad;
  }

  public collectRepetitions(questionnaireResponse: QuestionnaireResponse): Repetitions[] {
    const repetitions: Repetitions[] = [];
    if (this.repetitionTargets.size === 0) return repetitions;
    const response = structuredClone(questionnaireResponse);
    const walk = (qItems: QuestionnaireItem[], qrItems: QuestionnaireResponseItem[], parentPath: Path[]): void => {
      const siblingOrder = qItems.map(q => q.linkId);
      for (const qItem of qItems) {
        const occurrences = qrItems.filter(qrItem => qrItem.linkId === qItem.linkId);
        if (this.repetitionTargets.has(qItem.linkId)) {
          const items = settleEnableWhen(this.questionnaire, qItem, occurrences, parentPath, response.item ?? []);
          repetitions.push({ parentPath, linkId: qItem.linkId, items, siblingOrder });
          continue;
        }
        if (!qItem.item?.length) continue;
        occurrences.forEach((occurrence, index) => {
          const path: Path[] = [...parentPath, { linkId: qItem.linkId, ...(qItem.repeats && { index }) }];
          walk(qItem.item ?? [], getChildResponseItems(occurrence), path);
        });
      }
    };
    walk(this.questionnaire.item ?? [], response.item ?? [], []);
    return repetitions;
  }

  private getExpressionText(expressionExtension: Extension): string | undefined {
    return expressionExtension.url === Extensions.COPY_EXPRESSION_URL ||
      expressionExtension.url === Extensions.SDC_CALCULATED_EXPRESSION_URL
      ? getCopyExpressionText(expressionExtension)
      : expressionExtension.valueString;
  }

  private selectRepetitionElements(
    qItem: QuestionnaireItem,
    response: QuestionnaireResponse,
    envVars: FhirPathEnvVars
  ): RepetitionElements | undefined {
    const extension = getRepetitionContextExtension(qItem);
    if (!extension) return undefined;
    const rowValues = evaluateOnPrivateCopy(
      extension.valueExpression!.expression!,
      this.getEvaluationCopy(response),
      { ...this.getEnvVars(), ...envVars },
      qItem.linkId
    );
    return { rowValues, extension };
  }

  private answersForElement(
    qItem: QuestionnaireItem,
    variableName: string,
    response: QuestionnaireResponse,
    rowEnvVars: FhirPathEnvVars
  ): QuestionnaireResponseItemAnswer[] {
    const expressionExtension: Extension = getCalculatedExpressionExtension(qItem) ?? {
      url: Extensions.COPY_EXPRESSION_URL,
      valueExpression: { language: 'text/fhirpath', expression: `%${variableName}` },
    };
    const computed = this.computeExpression(qItem, expressionExtension, response, rowEnvVars).answers ?? [];
    return computed.filter(answer => Object.entries(answer).some(([key, value]) => key.startsWith('value') && value !== undefined));
  }

  private buildRepetitions(
    qItem: QuestionnaireItem,
    selected: RepetitionElements,
    envVars: FhirPathEnvVars,
    response: QuestionnaireResponse,
    traverseItems: (
      qItems: QuestionnaireItem[],
      qrItems: QuestionnaireResponseItem[],
      envVars: FhirPathEnvVars
    ) => QuestionnaireResponseItem[]
  ): QuestionnaireResponseItem[] {
    const variableName = getItemCopyVariableName(selected.extension);
    const occurrence: QuestionnaireResponseItem = { linkId: qItem.linkId, ...(qItem.text && { text: qItem.text }) };
    const childrenFor = (rowEnvVars: FhirPathEnvVars): QuestionnaireResponseItem[] | undefined =>
      qItem.item?.length
        ? withoutDisabledAnswers(qItem.item, traverseItems(qItem.item, qItem.item.map(emptyResponseItem), rowEnvVars), response)
        : undefined;

    return selected.rowValues.map(rowValue => {
      const rowEnvVars = { ...envVars, [variableName]: rowValue };
      if (qItem.type === itemType.GROUP) {
        const children = childrenFor(rowEnvVars);
        return { ...occurrence, ...(children && { item: children }) };
      }
      const [first, ...rest] = this.answersForElement(qItem, variableName, response, rowEnvVars);
      if (!first) return occurrence;
      const children = childrenFor(rowEnvVars);
      return { ...occurrence, answer: [{ ...first, ...(children && { item: children }) }, ...rest] };
    });
  }

  public hasFhirPaths(): boolean {
    const hasScoringInItem = (item: QuestionnaireItem): boolean => {
      if (fhirPathItemType(item) !== FhirPathItemType.NONE) {
        return true;
      }
      if (item.item && item.item.length > 0) {
        return item.item.some(nestedItem => hasScoringInItem(nestedItem));
      }
      return false;
    };

    return this.questionnaire?.item?.some(item => hasScoringInItem(item)) ?? false;
  }
  private getResponseIndex(response: QuestionnaireResponse): ResponseIndex {
    if (this.responseIndex?.response !== response) {
      this.responseIndex = { response, index: new ResponseIndex(response) };
    }
    return this.responseIndex.index;
  }

  private getQuestionnaireLinkIds(): Set<string> {
    if (!this.questionnaireLinkIds) {
      const linkIds = new Set<string>();
      const walk = (items: QuestionnaireItem[] | undefined): void => {
        for (const item of items ?? []) {
          linkIds.add(item.linkId);
          walk(item.item);
        }
      };
      walk(this.questionnaire.item);
      this.questionnaireLinkIds = linkIds;
    }
    return this.questionnaireLinkIds;
  }

  /**
   * The linkIds an expression reads. Filters are resolved once against the questionnaire's linkIds; a response
   * that holds linkIds the questionnaire does not have gets those checked as well.
   */
  private getDependencies(expressionExtension: Extension, index: ResponseIndex): ExpressionDependencies {
    let entry = this.analyses.get(expressionExtension);
    if (!entry) {
      const expression = this.getExpressionText(expressionExtension);
      entry = { analysis: expression ? analyzeExpression(expression) : ALL_DEPENDENCIES };
      this.analyses.set(expressionExtension, entry);
    }
    const { analysis } = entry;
    if (analysis === ALL_DEPENDENCIES) {
      return ALL_DEPENDENCIES;
    }
    const known = this.getQuestionnaireLinkIds();
    entry.dependencies ??= resolveLinkIdFilters(analysis, known);
    const unknown = index.unknownLinkIds(known);
    return unknown.length === 0
      ? entry.dependencies
      : [...new Set([...entry.dependencies, ...resolveLinkIdFilters(analysis, unknown)])].sort();
  }

  /**
   * The result of an expression, reused when the parts of the response it depends on are the same as for an
   * earlier result. The result does not depend on which occurrence of the item is calculated, so items that
   * occur many times are computed once.
   *
   * A few results are kept per item: a calculation evaluates the response and then the updated response, and
   * when an expression only reads answers (not other calculations) both see the same parts, so the second pass
   * reuses the first. Expressions that read other calculations see different parts in the two passes; keeping
   * more than one result stops the passes from evicting each other.
   */
  private evaluateExpressionDetailed(
    qItem: QuestionnaireItem,
    expressionExtension: Extension,
    response: QuestionnaireResponse,
    envVars: FhirPathEnvVars = {}
  ): EvaluatedExpression {
    if (Object.keys(envVars).length > 0) {
      return this.computeExpression(qItem, expressionExtension, response, envVars);
    }
    const index = this.getResponseIndex(response);
    const dependencies = this.getDependencies(expressionExtension, index);
    if (dependencies === ALL_DEPENDENCIES) {
      return this.computeExpression(qItem, expressionExtension, response);
    }
    const signature = index.signature(dependencies, qItem.linkId);
    const entries = this.memo.get(qItem.linkId) ?? [];
    const remembered = entries.find(entry => entry.extension === expressionExtension && entry.signature === signature);
    if (remembered) {
      return remembered.result;
    }
    const result = this.computeExpression(qItem, expressionExtension, response);
    this.memo.set(qItem.linkId, [{ extension: expressionExtension, signature, result }, ...entries].slice(0, MEMO_ENTRIES_PER_ITEM));
    return result;
  }

  /**
   * omitted is true when omitNonNumericResults dropped every result of the expression.
   * When the expression selects QR items rather than values, the answers are the selected items' answers.
   */
  private computeExpression = (
    qItem: QuestionnaireItem,
    expressionExtension: Extension,
    response: QuestionnaireResponse,
    envVars: FhirPathEnvVars = {}
  ): EvaluatedExpression => {
    const expression = this.getExpressionText(expressionExtension);
    if (expression) {
      const isSdfCalculated = expressionExtension.url === Extensions.CALCULATED_EXPRESSION_URL;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result: any[] = evaluateOnPrivateCopy(
        expression,
        this.getEvaluationCopy(response),
        { ...this.getEnvVars(), ...(isSdfCalculated ? {} : envVars) },
        qItem.linkId
      );
      const isSdcCalculated = expressionExtension.url === Extensions.SDC_CALCULATED_EXPRESSION_URL;
      const isCalculated = isSdfCalculated || isSdcCalculated;
      if (isResponseItemList(result)) {
        const copied = toPlainItems(result).flatMap(answersWithoutNestedItems);
        const fitting = isSdcCalculated ? copied.filter(answer => answerFitsItemType(qItem, answer)) : copied;
        const answers = isCalculated ? answersTheItemHolds(qItem, fitting) : fitting;
        return { answers: answers.length > 0 ? answers : null, omitted: fitting.length === 0 && copied.length > 0 };
      }
      const insideRepetition = Object.keys(envVars).length > 0;
      const qrItem = insideRepetition ? undefined : getAllResponseitemsByLinkIdAndQuestionnaireResponse(qItem.linkId, response);
      const itemAnswer = isSdcCalculated
        ? result.map(value => toSdcAnswer(qItem, value)).filter((x): x is QuestionnaireResponseItemAnswer => x !== undefined)
        : this.toLegacyAnswers(qItem, result);
      const qrItemAnswer = (isCalculated ? answersTheItemHolds(qItem, itemAnswer) : itemAnswer).map(
        (x: QuestionnaireResponseItemAnswer, index: number) => ({
          ...(x && { ...x }),
          ...(qrItem?.[0]?.answer?.[index]?.item && { item: qrItem?.[0]?.answer?.[index]?.item }),
        })
      );
      if (qrItemAnswer.length === 0) {
        const omitted = result.length > 0 && (isSdcCalculated || qItem.type === itemType.DECIMAL || qItem.type === itemType.INTEGER);
        if (!qrItem?.[0]?.answer) {
          return { answers: null, omitted };
        }
        const fallback = qrItem[0].answer
          .map((y: QuestionnaireResponseItemAnswer) => (y.item ? ({ item: y.item } as QuestionnaireResponseItemAnswer) : undefined))
          .filter((a): a is QuestionnaireResponseItemAnswer => a !== undefined);
        return { answers: fallback, omitted };
      }
      return { answers: qrItemAnswer, omitted: false };
    }
    return { answers: null, omitted: false };
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toLegacyAnswers(qItem: QuestionnaireItem, result: any[]): QuestionnaireResponseItemAnswer[] {
    const itemAnswer: QuestionnaireResponseItemAnswer[] = [];
    switch (qItem.type) {
      case itemType.BOOLEAN: {
        const res: boolean[] = result.length === 0 ? [false] : result;
        itemAnswer.push(...res.map((x: boolean): QuestionnaireResponseItemAnswer => ({ valueBoolean: Boolean(x) })));
        break;
      }

      case itemType.DECIMAL:
        itemAnswer.push(
          ...result
            .map((x: string | number | undefined) => this.toDecimalAnswer(qItem, x))
            .filter((x): x is QuestionnaireResponseItemAnswer => x !== undefined)
        );
        break;

      case itemType.INTEGER:
        itemAnswer.push(
          ...result
            .map((x: string | number) => this.toIntegerAnswer(x))
            .filter((x): x is QuestionnaireResponseItemAnswer => x !== undefined)
        );
        break;
      case itemType.QUANTITY:
        itemAnswer.push(
          ...result.map((x: string | number | Quantity): QuestionnaireResponseItemAnswer => ({
            valueQuantity: isQuantity(x) ? x : createQuantity(qItem, x),
          }))
        );
        break;
      case itemType.DATE:
        itemAnswer.push(...result.map((x: string | number): QuestionnaireResponseItemAnswer => ({ valueDate: String(x) })));
        break;
      case itemType.DATETIME:
        itemAnswer.push(...result.map((x: string | number): QuestionnaireResponseItemAnswer => ({ valueDateTime: String(x) })));
        break;
      case itemType.TIME:
        itemAnswer.push(...result.map((x: string | number): QuestionnaireResponseItemAnswer => ({ valueTime: String(x) })));
        break;
      case itemType.STRING:
      case itemType.TEXT: {
        const res: Array<string | undefined> = result ?? [undefined];
        itemAnswer.push(...res.map((x: string | number | undefined): QuestionnaireResponseItemAnswer => ({ valueString: String(x) })));
        break;
      }

      case itemType.CHOICE:
        itemAnswer.push(...result.map((x: Coding): QuestionnaireResponseItemAnswer => ({ valueCoding: x })));
        break;
      case itemType.OPENCHOICE:
        // An open-choice answer is a Coding or free text (FHIR R4), e.g. «Annet» with its text; the text stays a string.
        itemAnswer.push(
          ...result.map((x: Coding | string): QuestionnaireResponseItemAnswer =>
            typeof x === 'string' ? { valueString: x } : { valueCoding: x }
          )
        );
        break;
      case itemType.ATTATCHMENT:
        itemAnswer.push(...result.map((x: Attachment): QuestionnaireResponseItemAnswer => ({ valueAttachment: x })));
        break;
      default:
        break;
    }
    return itemAnswer;
  }

  private evaluateCalculatedExpressions(qr: QuestionnaireResponse): QuestionnaireResponse {
    const traverseItems = (
      qItems: QuestionnaireItem[],
      qrItems: QuestionnaireResponseItem[],
      response: QuestionnaireResponse,
      envVars: FhirPathEnvVars = {}
    ): QuestionnaireResponseItem[] => {
      const result: QuestionnaireResponseItem[] = [];

      for (const qItem of qItems) {
        const selected = this.selectRepetitionElements(qItem, response, envVars);
        if (selected) {
          result.push(
            ...this.buildRepetitions(qItem, selected, envVars, response, (childQItems, childQrItems, childEnvVars) =>
              traverseItems(childQItems, childQrItems, response, childEnvVars)
            )
          );
          continue;
        }

        const matches = qrItems.filter(x => x.linkId === qItem.linkId);

        for (const qrItem of matches) {
          let newQrItem: QuestionnaireResponseItem = { ...qrItem };

          const calculatedAgainByScore = this.fhirScoreCache.has(qItem.linkId);
          const expressionExtension = this.getExpressionExtension(qItem, calculatedAgainByScore ? 'copy' : 'calculated');
          const evaluated = expressionExtension
            ? this.evaluateExpressionDetailed(qItem, expressionExtension, response, envVars)
            : undefined;
          const newAnswer = evaluated?.answers ?? null;

          const origAnswers = qrItem.answer ?? [];
          const finalAnswers: QuestionnaireResponseItemAnswer[] = [];

          if (evaluated?.omitted) {
            // The value is dropped so dependent expressions cannot read it; nested items are kept.
            for (const orig of origAnswers) {
              if (orig.item) {
                finalAnswers.push({ item: qItem.item ? traverseItems(qItem.item, orig.item, response, envVars) : orig.item });
              }
            }
          } else if (!newAnswer || newAnswer.length === 0) {
            for (const orig of origAnswers) {
              const a = { ...orig };
              if (a.item && qItem.item) {
                a.item = traverseItems(qItem.item, a.item, response, envVars);
              }
              finalAnswers.push(a);
            }
          } else {
            for (let i = 0; i < newAnswer.length; i++) {
              const comp = { ...newAnswer[i] };

              if (!comp.item && origAnswers[i]?.item) {
                comp.item = origAnswers[i].item;
              }
              if (comp.item && qItem.item) {
                comp.item = traverseItems(qItem.item, comp.item, response, envVars);
              }

              finalAnswers.push(comp);
            }
          }

          if (finalAnswers.length > 0) {
            newQrItem = { ...newQrItem, answer: finalAnswers };
          } else if (evaluated?.omitted) {
            delete newQrItem.answer;
          }

          if (qrItem.item && qItem.item) {
            newQrItem = {
              ...newQrItem,
              item: traverseItems(qItem.item, qrItem.item, response, envVars),
            };
          }

          result.push(newQrItem);
        }
      }

      return result;
    };

    return {
      ...qr,
      item: qr.item ? traverseItems(this.questionnaire.item || [], qr.item, qr) : undefined,
    };
  }
}

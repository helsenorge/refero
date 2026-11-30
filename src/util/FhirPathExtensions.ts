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
import { getCalculatedExpressionExtension, getCopyExtension, getQuestionnaireUnitExtensionValue } from './extension';
import { evaluateOnPrivateCopy, type FhirPathEnvVars } from './fhirpathHelper';
import {
  isNumericResult,
  resolveFhirPathCalculationOptions,
  type FhirPathCalculationOptions,
  type ResolvedFhirPathCalculationOptions,
} from './fhirPathOptions';
import { getAllResponseitemsByLinkIdAndQuestionnaireResponse } from './refero-core';
import { isQuantity } from './typeguards';

import { getDecimalValue } from '.';

import { Extensions } from '@/constants/extensions';

export interface AnswerPad {
  [linkId: string]: number | undefined | string | Coding | boolean | Coding[] | Quantity | QuestionnaireResponseItemAnswer[] | null;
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
      if (extension.url === Extensions.CALCULATED_EXPRESSION_URL) {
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

  private traverseQuestionnaire(qItem: Questionnaire | QuestionnaireItem): void {
    if (qItem.item) {
      for (const subItem of qItem.item) {
        this.traverseQuestionnaire(subItem);
      }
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
   * evaluateFhirpathExpressionToGetString.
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
    // FHIR R4: a display item cannot have an answer, so an expression on it is never evaluated.
    if (qItem.type === itemType.DISPLAY) return undefined;
    const calculatedExtension = getCalculatedExpressionExtension(qItem);
    const copyExtension = getCopyExtension(qItem);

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
  private createQuantity(item: QuestionnaireItem, extension?: Coding, value?: number | string | undefined): Quantity {
    return {
      unit: extension?.display || '',
      system: extension?.system || '',
      code: extension?.code || '',
      ...(value !== undefined && value !== null && { value: value || value === 0 ? getDecimalValue(item, Number(value)) : undefined }),
    };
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
      entry = { analysis: expressionExtension.valueString ? analyzeExpression(expressionExtension.valueString) : ALL_DEPENDENCIES };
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
    response: QuestionnaireResponse
  ): EvaluatedExpression {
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

  /** omitted is true when omitNonNumericResults dropped every result of the expression. */
  private computeExpression = (
    qItem: QuestionnaireItem,
    expressionExtension: Extension,
    response: QuestionnaireResponse
  ): EvaluatedExpression => {
    if (expressionExtension.valueString) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result: any[] = evaluateOnPrivateCopy(
        expressionExtension.valueString,
        this.getEvaluationCopy(response),
        this.getEnvVars(),
        qItem.linkId
      );
      const qrItem = getAllResponseitemsByLinkIdAndQuestionnaireResponse(qItem.linkId, response);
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
              valueQuantity: isQuantity(x) ? x : this.createQuantity(qItem, getQuestionnaireUnitExtensionValue(qItem), x),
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
          itemAnswer.push(...result.map((x: Coding | Quantity): QuestionnaireResponseItemAnswer => ({ valueCoding: x })));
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
      const qrItemAnswer = itemAnswer.map((x: QuestionnaireResponseItemAnswer, index: number) => ({
        ...(x && { ...x }),
        ...(qrItem?.[0]?.answer?.[index]?.item && { item: qrItem?.[0]?.answer?.[index]?.item }),
      }));
      if (qrItemAnswer.length === 0) {
        const omitted = result.length > 0 && (qItem.type === itemType.DECIMAL || qItem.type === itemType.INTEGER);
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

  private evaluateCalculatedExpressions(qr: QuestionnaireResponse): QuestionnaireResponse {
    const traverseItems = (
      qItems: QuestionnaireItem[],
      qrItems: QuestionnaireResponseItem[],
      response: QuestionnaireResponse
    ): QuestionnaireResponseItem[] => {
      const result: QuestionnaireResponseItem[] = [];

      for (const qItem of qItems) {
        const matches = qrItems.filter(x => x.linkId === qItem.linkId);

        for (const qrItem of matches) {
          let newQrItem: QuestionnaireResponseItem = { ...qrItem };

          const expressionExtension = this.getExpressionExtension(qItem, 'copy');
          const evaluated = expressionExtension ? this.evaluateExpressionDetailed(qItem, expressionExtension, response) : undefined;
          const newAnswer = evaluated?.answers ?? null;

          const origAnswers = qrItem.answer ?? [];
          const finalAnswers: QuestionnaireResponseItemAnswer[] = [];

          if (evaluated?.omitted) {
            // The value is dropped so dependent expressions cannot read it; nested items are kept.
            for (const orig of origAnswers) {
              if (orig.item) {
                finalAnswers.push({ item: qItem.item ? traverseItems(qItem.item, orig.item, response) : orig.item });
              }
            }
          } else if (!newAnswer || newAnswer.length === 0) {
            for (const orig of origAnswers) {
              const a = { ...orig };
              if (a.item && qItem.item) {
                a.item = traverseItems(qItem.item, a.item, response);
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
                comp.item = traverseItems(qItem.item, comp.item, response);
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
              item: traverseItems(qItem.item, qrItem.item, response),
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

import React from 'react';

import { type FieldValues, type RegisterOptions, useFormContext } from 'react-hook-form';

import type { QuestionnaireComponentItemProps } from '@/components/createQuestionnaire/GenerateQuestionnaireComponents';

import Checkbox from '@helsenorge/designsystem-react/components/Checkbox';
import FormFieldTag from '@helsenorge/designsystem-react/components/FormFieldTag';
import FormGroup from '@helsenorge/designsystem-react/components/FormGroup';
import Label from '@helsenorge/designsystem-react/components/Label';

import SafeText from '../../referoLabel/SafeText';
import styles from '../common-styles.module.css';
import RenderDeleteButton from '../repeat/RenderDeleteButton';
import RenderRepeatButton from '../repeat/RenderRepeatButton';
import Pdf from './pdf';

import { newBooleanValueAsync } from '@/actions/newValue';
import RenderHelpButton from '@/components/formcomponents/help-button/RenderHelpButton';
import RenderHelpElement from '@/components/formcomponents/help-button/RenderHelpElement';
import { getErrorMessage, required } from '@/components/validation/rules';
import { shouldValidate } from '@/components/validation/utils';
import { useExternalRenderContext } from '@/context/externalRender/useExternalRender';
import { useGetAnswer } from '@/hooks/useGetAnswer';
import useOnAnswerChange from '@/hooks/useOnAnswerChange';
import { useResetFormField } from '@/hooks/useResetFormField';
import { useAppDispatch, useAppSelector } from '@/reducers';
import { getFormDefinition } from '@/reducers/form';
import { findQuestionnaireItem, RequiredLevelSelector } from '@/reducers/selectors';
import { isReadOnly, getId, getLabelText } from '@/util/index';
import { isInTable } from '@/util/renderContext';
import { tableRowText } from '@/util/tableTexts';

export type Props = QuestionnaireComponentItemProps & {
  children?: React.ReactNode;
};

const Boolean = (props: Props): React.JSX.Element | null => {
  const { path, pdf, id, index, idWithLinkIdAndItemIndex, linkId, children } = props;

  const item = useAppSelector(state => findQuestionnaireItem(state, linkId));

  const formDefinition = useAppSelector(state => getFormDefinition(state));
  const questionnaire = formDefinition?.Content;

  const { formState, getFieldState, register } = useFormContext<FieldValues>();
  const fieldState = getFieldState(idWithLinkIdAndItemIndex, formState);
  const { error } = fieldState;
  const labelId = `${getId(id)}-label-boolean`;
  const labelIdReadOnly = `${getId(id)}-label-boolean-readonly`;

  const dispatch = useAppDispatch();
  const { onRenderMarkdown, promptLoginMessage, globalOnChange, resources } = useExternalRenderContext();
  // In a table the column header is the title: the checkbox keeps its label for screen readers only, with the row number.
  const inTable = isInTable(props.renderContext);
  const tableRowSuffix = inTable && props.renderContext.Row ? `, ${tableRowText(resources)} ${props.renderContext.Row}` : '';
  // The design system Checkbox only renders labelTexts and passes no aria-label to the input, so in a table the label
  // text stays (it names the checkbox) and is hidden visually with a class on the <label> (labelClassName).
  const tableLabelClassName = inTable ? styles.checkboxLabelHidden : undefined;
  const labelTextsInContext = [{ text: `${item?.text || ''}${tableRowSuffix}`, type: 'subdued' as const }];
  const { level, errorLevelResources } = useAppSelector(state => RequiredLevelSelector(state, item, resources));

  const onAnswerChange = useOnAnswerChange(globalOnChange);

  const [isHelpVisible, setIsHelpVisible] = React.useState(false);
  const answer = useGetAnswer(linkId, path);
  const getValue = (): boolean => {
    if (answer && Array.isArray(answer)) {
      return answer.map(m => m.valueBoolean).filter(f => f !== undefined)[0] ?? false;
    }
    if (answer && answer.valueBoolean !== undefined) {
      return answer.valueBoolean;
    }
    if (!item || !item.initial || item.initial.length === 0 || !item.initial[0].valueBoolean) {
      return false;
    }
    return item.initial[0].valueBoolean;
  };
  const value = getValue();

  useResetFormField(props.idWithLinkIdAndItemIndex, value);

  const handleChange = (): void => {
    const newValue = !getValue();
    if (dispatch && item && path) {
      dispatch(newBooleanValueAsync(path, newValue, item))?.then(
        newState => onAnswerChange && onAnswerChange(newState, item, { valueBoolean: newValue })
      );
    }

    promptLoginMessage?.();
  };

  const labelText = getLabelText(item, onRenderMarkdown, questionnaire, resources);

  const validationRules: RegisterOptions<FieldValues, string> | undefined = {
    required: required({ item, resources }),
    shouldUnregister: true,
  };
  const { onChange, ...rest } = register(
    idWithLinkIdAndItemIndex,
    shouldValidate(item, pdf, props.renderContext) ? validationRules : undefined
  );

  if (pdf) {
    return <Pdf item={item} checked={getValue()} />;
  } else if (isReadOnly(item, props.renderContext)) {
    return (
      <FormGroup error={getErrorMessage(item, error)}>
        <Checkbox
          testId={`${getId(id)}-readonly`}
          label={
            <Label
              labelId={labelIdReadOnly}
              testId={`${getId(id)}-label-readonly`}
              labelTexts={labelTextsInContext}
              labelClassName={tableLabelClassName}
              afterLabelChildren={
                <RenderHelpButton
                  item={item}
                  setIsHelpVisible={setIsHelpVisible}
                  isHelpVisible={isHelpVisible}
                  ariaLabeledBy={labelIdReadOnly}
                />
              }
            />
          }
          checked={getValue()}
          disabled={true}
          onChange={(): void => {
            /*kan ikke endres, er alltid disabled*/
          }}
          className="page_refero__input"
        />
      </FormGroup>
    );
  }
  return (
    <div className="page_refero__component page_refero__component_boolean">
      <FormGroup error={getErrorMessage(item, error)} errorWrapperClassName={styles.paddingBottom}>
        {level && (
          <span className={inTable ? styles.visuallyHidden : undefined}>
            <FormFieldTag id={getId(id) + '-boolean-formfieldtag'} level={level} resources={errorLevelResources} />
          </span>
        )}
        <Checkbox
          {...rest}
          testId={`test-boolean-${getId(id)}`}
          inputId={getId(id)}
          aria-describedby={getId(id) + '-boolean-formfieldtag'}
          label={
            <Label
              labelId={labelId}
              testId={`${getId(id)}-label-boolean`}
              labelTexts={labelTextsInContext}
              labelClassName={tableLabelClassName}
              htmlFor={getId(id)}
              className="page_refero__label label_helpButton_align"
              afterLabelChildren={
                <RenderHelpButton item={item} setIsHelpVisible={setIsHelpVisible} isHelpVisible={isHelpVisible} ariaLabeledBy={labelId} />
              }
            >
              <SafeText text={labelText} />
            </Label>
          }
          checked={value}
          onChange={(e): void => {
            handleChange();
            onChange(e);
          }}
          className="page_refero__input"
        />
        <RenderHelpElement item={item} isHelpVisible={isHelpVisible} />
      </FormGroup>
      <RenderDeleteButton item={item} path={path} index={index} className="page_refero__deletebutton--margin-top" />

      <RenderRepeatButton path={path} item={item} index={index} />

      <div className="nested-fieldset nested-fieldset--full-height">{children}</div>
    </div>
  );
};

export default Boolean;

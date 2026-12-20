// src/components/atoms/input.tsx
'use client';

import {
  ChangeEvent,
  InputHTMLAttributes,
  TextareaHTMLAttributes,
  ReactNode,
  memo,
  forwardRef,
  useId,
} from 'react';

type InputType =
  | 'text'
  | 'number'
  | 'email'
  | 'password'
  | 'url'
  | 'date'
  | 'search'
  | 'tel';

interface BaseProps {
  label?: string;
  name?: string;
  placeholder?: string;
  icon?: ReactNode;
  iconPosition?: 'left' | 'right';
  prefix?: string;
  suffix?: ReactNode;
  required?: boolean;
  helper?: string;
  className?: string;
  disabled?: boolean;
  readOnly?: boolean;
  error?: string;
  title?: string;
  containerClassName?: string;
}

type InputNativeAttrs = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'onChange' | 'value' | 'type' | 'size'
>;
type TextareaNativeAttrs = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'onChange' | 'value'
>;

export type InputProps = BaseProps &
  (InputNativeAttrs | TextareaNativeAttrs) & {
    value?: string | number;
    type?: InputType;
    rows?: number;
    onChange?: (value: string, event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  };

const TW = {
  base: 'w-full rounded-ui border-2 bg-ui-surface text-ui-ink shadow-ui outline-none transition-all duration-200 text-base font-medium placeholder:text-ui-muted',
  padding: 'px-4 py-3',
  paddingLeftIcon: 'pl-11',
  paddingRightIcon: 'pr-11',
  paddingLeftPrefix: 'pl-16',
  normal: 'border-ui-line focus:border-ui-brand focus:ring-4 focus:ring-ui-brand/20 hover:border-ui-brand/60',
  error: 'border-rose-400 focus:border-rose-500 focus:ring-rose-200/70 hover:border-rose-400',
  disabled: 'bg-slate-100 text-slate-500 cursor-not-allowed opacity-70',
  readOnly: 'bg-slate-50 text-slate-700 cursor-default',
  icon: 'absolute top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none',
  prefix:
    'absolute left-0 top-0 h-full flex items-center px-3 bg-slate-100 border-r border-slate-200 rounded-l-2xl text-sm font-medium text-slate-600',
  suffixButton: 'absolute right-1 top-1/2 -translate-y-1/2',
  label: 'text-sm font-semibold text-slate-700 mb-1.5 block',
};

export const Input = memo(
  forwardRef<HTMLInputElement | HTMLTextAreaElement, InputProps>(
    (
      {
        label,
        name,
        value,
        onChange,
        placeholder,
        icon,
        iconPosition = 'left',
        prefix,
        suffix,
        required,
        helper,
        className = '',
        containerClassName = '',
        disabled,
        readOnly,
        error,
        title,
        rows,
        type = 'text',
        id,
        ...rest
      },
      ref
    ) => {
      const generatedId = useId();
      const inputId = id || generatedId;
      const messageId = `${inputId}-message`;
      const description = [rest['aria-describedby'], error || helper ? messageId : null].filter(Boolean).join(' ') || undefined;
      const handleChange = (
        e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
      ) => {
        onChange?.(e.target.value, e);
      };

      const hasIcon = !!icon;
      const hasPrefix = !!prefix;
      const paddingClass = hasIcon
        ? iconPosition === 'left'
          ? TW.paddingLeftIcon
          : TW.paddingRightIcon
        : hasPrefix
        ? TW.paddingLeftPrefix
        : '';

      const mergedClass = [
        TW.base,
        TW.padding,
        paddingClass,
        disabled ? TW.disabled : '',
        readOnly ? TW.readOnly : '',
        error ? TW.error : TW.normal,
        className,
      ]
        .filter(Boolean)
        .join(' ');

      // Union ref (input | textarea) — hər iki elementə eyni callback ref
      const setRef = (node: HTMLInputElement | HTMLTextAreaElement | null) => {
        if (typeof ref === 'function') ref(node as HTMLInputElement);
        else if (ref) (ref as { current: HTMLInputElement | HTMLTextAreaElement | null }).current = node;
      };

      const inputElement = rows ? (
        <textarea
          {...(rest as TextareaNativeAttrs)}
          ref={setRef}
          id={inputId}
          required={required}
          aria-invalid={error ? true : rest['aria-invalid']}
          aria-describedby={description}
          name={name}
          rows={rows}
          value={value?.toString() ?? ''}
          disabled={disabled}
          readOnly={readOnly}
          placeholder={placeholder}
          onChange={handleChange}
          title={title}
          className={`${mergedClass} resize-y`}
        />
      ) : (
        <input
          {...(rest as InputNativeAttrs)}
          ref={setRef}
          id={inputId}
          required={required}
          aria-invalid={error ? true : rest['aria-invalid']}
          aria-describedby={description}
          name={name}
          type={type}
          value={value?.toString() ?? ''}
          disabled={disabled}
          readOnly={readOnly}
          placeholder={placeholder}
          onChange={handleChange}
          title={title}
          className={mergedClass}
        />
      );

      return (
        <div className={`flex flex-col space-y-1.5 ${containerClassName}`}>
          {label && (
            <label htmlFor={inputId} className={TW.label}>
              {label}
              {required && <span aria-hidden="true" className="text-rose-500 ml-1">*</span>}
            </label>
          )}

          <div className="relative">
            {prefix && <div className={TW.prefix}>{prefix}</div>}

            {hasIcon && iconPosition === 'left' && (
              <span className={`${TW.icon} left-3`}>{icon}</span>
            )}

            {inputElement}

            {hasIcon && iconPosition === 'right' && (
              <span className={`${TW.icon} right-3`}>{icon}</span>
            )}

            {suffix && <div className={TW.suffixButton}>{suffix}</div>}
          </div>

          {helper && !error && <p id={messageId} className="text-xs text-slate-500">{helper}</p>}
          {error && <p id={messageId} role="alert" className="text-xs text-rose-600">{error}</p>}
        </div>
      );
    }
  )
);

Input.displayName = 'Input';
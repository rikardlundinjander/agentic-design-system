import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import styles from './Input.module.css';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** Visible label. Required: placeholder text is not a label. */
  label: ReactNode;
  /** Help text under the field. Hidden while an error is shown. */
  description?: ReactNode;
  /** Error message. Setting it marks the field invalid and announces the message. */
  error?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, description, error, id, className, disabled, ...props }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    const messageId = `${inputId}-message`;
    const message = error ?? description;
    return (
      <div className={[styles.field, className].filter(Boolean).join(' ')}>
        <label htmlFor={inputId} className={styles.label} data-disabled={disabled || undefined}>
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          className={styles.input}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          {...props}
        />
        {message ? (
          <p id={messageId} className={error ? styles.error : styles.description} role={error ? 'alert' : undefined}>
            {message}
          </p>
        ) : null}
      </div>
    );
  },
);
Input.displayName = 'Input';

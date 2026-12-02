import React from 'react';

interface AutoWidthInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  value: string;
  wrapperClassName?: string;
}

/**
 * Google-style inline input that shrink-wraps to the exact width of its text
 * and dynamically expands/compresses as the user types or deletes.
 */
export const AutoWidthInput: React.FC<AutoWidthInputProps> = ({
  value,
  className = '',
  wrapperClassName = '',
  style,
  placeholder,
  ...rest
}) => {
  const mirrorText = value || placeholder || ' ';

  return (
    <span className={`inline-grid items-center max-w-full ${wrapperClassName}`}>
      <span
        aria-hidden="true"
        style={style}
        className={`invisible whitespace-pre col-start-1 row-start-1 pointer-events-none select-none overflow-hidden ${className}`}
      >
        {mirrorText + '\u200A'}
      </span>
      <input
        {...rest}
        value={value}
        placeholder={placeholder}
        style={style}
        className={`col-start-1 row-start-1 w-full min-w-[2ch] ${className}`}
      />
    </span>
  );
};

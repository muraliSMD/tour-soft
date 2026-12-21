"use client";

import React from 'react';
import DatePicker from '@/components/ui/DatePicker';

const Input = ({
  label,
  className = '',
  rightElement,
  error = '',
  success = false,
  successMessage = '',
  helperText = '',
  type,
  ...props
}) => {
  if (type === 'date' || type === 'month') {
    return (
      <DatePicker
        mode={type}
        label={label}
        error={error}
        helperText={helperText}
        className={className}
        {...props}
      />
    );
  }
  const stateBorderClass = error
    ? 'border-red-500/70 border-b-2 border-b-red-500 focus:ring-red-500/30 focus:border-red-500'
    : success
    ? 'border-white/10 border-b-2 border-b-green-500 focus:ring-green-500/30 focus:border-b-green-400'
    : 'border-white/10 focus:ring-primary/50 focus:border-primary/50';

  return (
    <div className="w-full">
      {label && (
        <label className="block text-xs sm:text-sm font-medium text-text-muted mb-1 sm:mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          type={type}
          className={`
            w-full bg-surface-highlight border rounded-xl sm:rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 text-sm text-white placeholder-text-muted/50
            focus:outline-none focus:ring-2 transition-all
            ${stateBorderClass}
            ${rightElement ? 'pr-10 sm:pr-11' : ''}
            ${className}
          `}
          aria-invalid={Boolean(error)}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
            {rightElement}
          </div>
        )}
      </div>
      {error ? (
        <p className="mt-1 text-[11px] sm:text-xs text-red-400">{error}</p>
      ) : success && successMessage ? (
        <p className="mt-1 text-[11px] sm:text-xs text-green-400 font-medium">{successMessage}</p>
      ) : helperText ? (
        <p className="mt-1 text-[11px] sm:text-xs text-text-muted">{helperText}</p>
      ) : null}
    </div>
  );
};

export default Input;

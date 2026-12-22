import { forwardRef, useId, useState } from 'react';

const Input = forwardRef(({ label, helperText, error, className = '', ...props }, ref) => {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const isPassword = props.type === 'password';
  const [visible, setVisible] = useState(false);
  const input = (
    <input
      ref={ref}
      {...props}
      id={id}
      type={isPassword && visible ? 'text' : props.type}
      className={`w-full rounded-lg border border-slate-300 bg-white ${isPassword ? 'pl-3 pr-11' : 'px-3'} py-2 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:bg-slate-50 disabled:text-slate-500 sm:text-sm ${className}`}
    />
  );

  return (
    <div>
      {label ? <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label> : null}
      {isPassword ? (
        <div className="relative">
          {input}
          <button
            type="button"
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-controls={id}
            disabled={props.disabled}
            onClick={() => setVisible((value) => !value)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {visible && <path d="M3 3l18 18" />}
            </svg>
          </button>
        </div>
      ) : input}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : null}
      {!error && helperText ? <span className="mt-1 block text-xs text-slate-500">{helperText}</span> : null}
    </div>
  );
});

Input.displayName = 'Input';

export default Input;

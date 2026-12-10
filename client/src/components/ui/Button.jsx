const styles = {
  primary:
    'bg-brand-600 text-white shadow-xs hover:bg-brand-700 focus:ring-brand-500/20',
  secondary:
    'border border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200/80 focus:ring-slate-400/20',
  neutral:
    'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 focus:ring-slate-400/20',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 focus:ring-rose-500/20',
  dangerOutline:
    'border border-rose-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50 focus:ring-rose-500/15',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 focus:ring-emerald-500/20'
};

const sizes = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-3.5 py-2 text-sm',
  lg: 'px-4 py-2.5 text-sm',
  xl: 'px-5 py-2.5 text-sm'
};

const Button = ({ variant = 'primary', size = 'md', className = '', ...props }) => {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-150 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size] || sizes.md} ${styles[variant] || styles.primary} ${className}`}
    />
  );
};

export default Button;

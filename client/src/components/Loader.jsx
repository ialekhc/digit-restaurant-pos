const Loader = ({ text = 'Loading...' }) => {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
      <p className="mt-3 text-sm text-slate-500">{text}</p>
    </div>
  );
};

export default Loader;

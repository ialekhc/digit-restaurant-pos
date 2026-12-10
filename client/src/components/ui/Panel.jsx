const Panel = ({ title, subtitle, right, children, className = '' }) => {
  return (
    <section className={`app-card min-w-0 overflow-hidden p-5 ${className}`}>
      {(title || right) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h3 className="app-title">{title}</h3> : null}
            {subtitle ? <p className="app-subtitle">{subtitle}</p> : null}
          </div>
          {right ? <div className="flex flex-wrap items-center gap-2">{right}</div> : null}
        </div>
      )}
      {children}
    </section>
  );
};

export default Panel;

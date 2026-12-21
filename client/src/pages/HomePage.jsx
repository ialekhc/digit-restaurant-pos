import { Link } from 'react-router-dom';

const modules = [
  {
    title: 'Tables & Floor',
    description: 'See table status at a glance, manage active dine-in orders, and transfer tables effortlessly.'
  },
  {
    title: 'Order Entry',
    description: 'Fast dine-in, takeaway, and QR ordering with instant routing to the right station.'
  },
  {
    title: 'Kitchen, Bar & Smoke',
    description: 'Dedicated live preparation queues so every station knows what to make next.'
  },
  {
    title: 'Billing & Receipts',
    description: 'Simple NPR billing, table checkout, credit tracking, receipt printing, and Excel export.'
  },
  {
    title: 'Inventory & Purchases',
    description: 'Track stock levels, purchase-in and purchase-out entries, suppliers, and low-stock alerts.'
  },
  {
    title: 'Sales Reports',
    description: 'Clear daily, weekly, monthly, and yearly summaries of revenue and top-selling items.'
  }
];

const steps = [
  'Select table',
  'Place order',
  'Kitchen prepares',
  'Serve guest',
  'Collect bill'
];

const HomePage = () => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/digit-nepal/mark-light.png"
              alt="Digit Nepal"
              className="h-8 w-8 rounded-lg object-cover ring-1 ring-slate-200"
            />
            <div className="leading-tight">
              <span className="block text-sm font-semibold text-slate-900">Digit Restaurant POS</span>
              <span className="block text-[11px] text-slate-500">by Digit Nepal</span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a className="transition hover:text-slate-900" href="#modules">Modules</a>
            <a className="transition hover:text-slate-900" href="#workflow">Workflow</a>
          </nav>

          <Link
            to="/login"
            className="inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-4 py-14 sm:px-6 sm:py-20">
        <section className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Restaurant Management System
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
            Simple, fast POS for every part of your restaurant.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            Manage tables, orders, kitchen displays, billing, inventory, and sales reports from one clean workspace built for restaurant teams.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/login"
              className="inline-flex items-center rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700"
            >
              Sign in to workspace
            </Link>
            <a
              href="#modules"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              See what’s included
            </a>
          </div>
        </section>

        <section id="modules" className="space-y-6">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Everything you need to run service</h2>
            <p className="mt-1 text-sm text-slate-500">Focused tools organized around real front-of-house and kitchen workflows.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((item) => (
              <div key={item.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="workflow" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">How service flows</h2>
              <p className="mt-1 text-sm text-slate-500">From table seating to final receipt in five clear steps.</p>
            </div>
            <Link
              to="/login"
              className="text-sm font-medium text-brand-600 transition hover:text-brand-700"
            >
              Open POS →
            </Link>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-5">
            {steps.map((step, index) => (
              <div key={step} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
                  {index + 1}
                </span>
                <p className="mt-3 text-sm font-medium text-slate-900">{step}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6">
          <span className="font-medium text-slate-700">Digit Restaurant POS</span>
          <span>by Digit Nepal</span>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;

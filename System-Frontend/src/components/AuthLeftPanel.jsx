export default function AuthLeftPanel() {
  return (
    <div className="hidden flex-col justify-between bg-linear-to-br from-blue-700 via-blue-600 to-sky-500 p-12 text-white lg:flex">
      <div className="flex items-center gap-3 text-xl font-semibold">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/20 text-lg">
          🎫
        </span>
        TicketDesk
      </div>

      <div className="max-w-md">
        <h1 className="text-4xl font-bold leading-tight">
          Support that keeps up with{" "}
          <span className="text-yellow-300">your customers.</span>
        </h1>
        <p className="mt-4 text-blue-100">
          Raise a request, follow it from open to resolved, and reply by web
          or email, all in one place.
        </p>

        {/* ticket preview card */}
        <div className="mt-10 rounded-2xl bg-white p-5 text-slate-800 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-slate-400">
              TKT-2026-000142
            </span>
            <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-700">
              In Progress
            </span>
          </div>
          <p className="mt-2 font-semibold">Cannot access billing page</p>
          <p className="mt-1 text-sm text-slate-500">
            I get an error every time I open my invoices...
          </p>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="rounded-md bg-orange-100 px-2 py-1 font-medium text-orange-600">
              High priority
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-green-500"></span>
              Agent assigned
            </span>
          </div>
        </div>

        <ul className="mt-8 space-y-3 text-sm text-blue-50">
          <li className="flex items-center gap-2">
            <span className="text-lg text-green-300">✓</span> Track every request in one place
          </li>
          <li className="flex items-center gap-2">
            <span className="text-lg text-green-300">✓</span> Email replies land in the same thread
          </li>
          <li className="flex items-center gap-2">
            <span className="text-lg text-green-300">✓</span> Clear status from Open to Closed
          </li>
        </ul>
      </div>

      <p className="text-sm text-blue-100">
        © {new Date().getFullYear()} TicketDesk. All rights reserved.
      </p>
    </div>
  );
}
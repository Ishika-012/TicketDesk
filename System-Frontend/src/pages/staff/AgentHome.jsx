  import { Navigate, NavLink, Outlet } from "react-router-dom";
  import Navbar from "../../components/Navbar";
  import { useAuth } from "../../auth/useAuth";

  const links = [
  { to: "/agent-home/dashboard", label: "Dashboard" },
  { to: "/agent-home/tickets", label: "My Tickets" },
  { to: "/agent-home/profile", label: "Profile" },
];

  export default function AgentHome() {
    const { user } = useAuth();

    if (user && user.role !== "Agent") {
      return <Navigate to="/" replace />;
    }

    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        {/* NAVBAR */}
        <Navbar />

        <div className="flex flex-1">
          {/* SIDEBAR */}
          <aside className="hidden w-64 shrink-0 flex-col bg-indigo-100 p-5 text-slate-700 lg:flex">
            <div className="mb-6 text-xs font-semibold uppercase tracking-widest text-indigo-800">
              Agent Panel
            </div>

            <nav
              aria-label="Agent navigation"
              className="space-y-1"
            >
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    `flex items-center rounded-lg px-4 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? "bg-white text-indigo-800 shadow-sm"
                        : "text-slate-600 hover:bg-white/70 hover:text-indigo-800"
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>

            {/* AGENT HELP BOX */}
            <div className="mt-auto rounded-xl bg-white/70 p-4 text-sm">
              <p className="font-semibold text-slate-700">
                Agent workspace
              </p>

              <p className="mt-1 text-slate-500">
                Review your workload and resolve assigned customer tickets.
              </p>
            </div>
          </aside>

          {/* RIGHT SIDE */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* MOBILE MENU */}
            <nav
              aria-label="Agent navigation"
              className="flex flex-wrap gap-2 bg-white p-3 lg:hidden"
            >
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    `shrink-0 rounded-full px-4 py-2 text-sm font-medium ${
                      isActive
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-50 text-slate-600 ring-1 ring-slate-200"
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>

            {/* PAGE CONTENT */}
            <main className="min-w-0 flex-1 p-4 sm:p-8">
              <Outlet />
            </main>
          </div>
        </div>
      </div>
    );
  }


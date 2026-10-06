import { NavLink, Navigate, Outlet } from "react-router-dom";
import Navbar from "../../components/Navbar";
import { useAuth } from "../../auth/useAuth";

const menu = [
  { to: "/admin-home/dashboard", label: "Dashboard" },
  { to: "/admin-home/tickets", label: "Tickets" },
  { to: "/admin-home/agents", label: "Agents" },
  { to: "/admin-home/profile", label: "Profile" },
];

export default function AdminHome() {
  const { user } = useAuth();

  if (user && user.role !== "Admin") {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans antialiased">
      <Navbar />

      {/* DESKTOP SIDEBAR */}
      <aside className="fixed left-0 top-16 z-40 hidden h-[calc(100vh-4rem)] w-64 flex-col bg-[#dcfce7] p-5 text-slate-700 lg:flex">
        <div className="mb-5 px-1 text-[11px] font-semibold uppercase tracking-widest text-[#4d7c5f]">
          Admin Panel
        </div>

        <nav
          aria-label="Admin navigation"
          className="space-y-1"
        >
          {menu.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center rounded-lg px-4 py-2.5 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${
                  isActive
                    ? "bg-white font-semibold text-[#2f6b47] shadow-sm"
                    : "font-medium text-slate-600 hover:bg-white/70 hover:text-[#2f6b47]"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto rounded-xl bg-white/70 p-4">
          <p className="text-sm font-semibold text-slate-700">
            Admin tools
          </p>

          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Manage tickets, agents and categories from here.
          </p>
        </div>
      </aside>

      {/* RIGHT SIDE */}
      <div className="lg:ml-64">
        {/* MOBILE MENU */}
        <nav
          aria-label="Admin navigation"
          className="flex gap-2 border-b border-slate-200 bg-white p-3 lg:hidden"
        >
          {menu.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex-1 rounded-full px-3 py-2 text-center text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 sm:flex-none sm:px-5 sm:text-sm ${
                  isActive
                    ? "bg-green-700 font-semibold text-white"
                    : "bg-slate-50 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* PAGE CONTENT */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
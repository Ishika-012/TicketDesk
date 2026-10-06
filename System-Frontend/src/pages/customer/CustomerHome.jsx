import { NavLink, Navigate, Outlet } from "react-router-dom";
import Navbar from "../../components/Navbar";
import { useAuth } from "../../auth/useAuth";

const menu = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/create-ticket", label: "Create Ticket" },
  { to: "/customer-home/tickets", label: "My Tickets" },
  { to: "/profile", label: "Profile" },
];

function CustomerHome() {
  const { user } = useAuth();

  if (user && user.role !== "Customer") {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* NAVBAR */}
      <Navbar />

      <div className="flex flex-1">
        {/* SIDEBAR */}
        <aside className="hidden w-64 shrink-0 flex-col bg-[#dbeafe] p-5 text-slate-700 lg:flex">
          <div className="mb-6 text-xs font-semibold uppercase tracking-widest text-[#4f6f95]">
            Customer Panel
          </div>

          <nav className="space-y-1">
            {menu.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center rounded-lg px-4 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-white text-[#3b5f8a] shadow-sm"
                      : "text-slate-600 hover:bg-white/70 hover:text-[#3b5f8a]"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* HELP BOX */}
          <div className="mt-auto rounded-xl bg-white/70 p-4 text-sm">
            <p className="font-semibold text-slate-700">
              Need help?
            </p>

            <p className="mt-1 text-slate-500">
              Create a ticket and our support team will get back to you.
            </p>
          </div>
        </aside>

        {/* RIGHT SIDE */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* MOBILE MENU */}
          <nav
            aria-label="Customer navigation"
            className="flex flex-wrap gap-2 bg-white p-3 lg:hidden"
          >
            {menu.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `shrink-0 rounded-full px-4 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-[#6b8fb8] text-white"
                      : "bg-slate-50 text-slate-600 ring-1 ring-slate-200"
                  }`
                }
              >
                {item.label}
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

export default CustomerHome;

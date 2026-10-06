import { useEffect } from "react";
import { Navigate, Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import { useAuth } from "../auth/useAuth";

// start hidden and slightly lower; the observer below fades each section in
const reveal =
  "scroll-animate opacity-0 translate-y-6 transition duration-700 ease-out";

const features = [
  { icon: "+", box: "bg-blue-100 text-blue-600", title: "Create Tickets", text: "Submit support requests with descriptions, priorities, and relevant information." },
  { icon: "✓", box: "bg-green-100 text-green-600", title: "Track Progress", text: "Follow ticket status and stay updated from creation through resolution." },
  { icon: "↗", box: "bg-yellow-100 text-yellow-600", title: "Assign & Resolve", text: "Support agents can manage assigned tickets and work toward faster resolutions." },
  { icon: "◉", box: "bg-blue-100 text-blue-600", title: "Role-Based Access", text: "Customers, agents, and administrators get access to the tools relevant to their responsibilities." },
  { icon: "↻", box: "bg-green-100 text-green-600", title: "Status Management", text: "Keep every request organized with clear ticket states and workflow updates." },
  { icon: "▣", box: "bg-yellow-100 text-yellow-600", title: "Centralized System", text: "Bring customer requests, support work, and administration together in one platform." },
];

const steps = [
  { n: "01", title: "Create", text: "A customer submits a support ticket with the required details." },
  { n: "02", title: "Assign", text: "The support team assigns the request to the appropriate agent." },
  { n: "03", title: "Resolve", text: "The agent works on the issue and updates its progress." },
  { n: "04", title: "Close", text: "Once resolved, the ticket is marked complete and tracked." },
];

const roles = [
  {
    n: "01", title: "Customers",
    text: "Create tickets, monitor requests, and communicate with the support team.",
    points: ["Create tickets", "Track requests", "View ticket history"],
    top: "border-t-blue-500", num: "text-blue-500", tick: "text-blue-600",
  },
  {
    n: "02", title: "Agents",
    text: "Handle assigned tickets, communicate with customers, and resolve support requests.",
    points: ["Manage assigned tickets", "Update ticket status", "Resolve requests"],
    top: "border-t-green-500", num: "text-green-500", tick: "text-green-600",
  },
  {
    n: "03", title: "Administrators",
    text: "Manage users, monitor support activity, and oversee the entire ticketing system.",
    points: ["Manage users", "Assign agents", "Monitor tickets"],
    top: "border-t-orange-500", num: "text-orange-500", tick: "text-orange-600",
  },
];

const demoTickets = [
  { title: "Login issue", id: "#TK-1024", status: "Open", badge: "bg-blue-100 text-blue-700" },
  { title: "Payment problem", id: "#TK-1023", status: "Resolved", badge: "bg-green-100 text-green-700" },
  { title: "Account request", id: "#TK-1022", status: "Pending", badge: "bg-orange-100 text-orange-700" },
];

function SectionHeading({ label, title, text }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <span className="text-sm font-semibold tracking-widest text-blue-600">{label}</span>
      <h2 className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">{title}</h2>
      <p className="mt-3 text-slate-600">{text}</p>
    </div>
  );
}

function Home() {
  const { ready, user, isAuthenticated } = useAuth();

  useEffect(() => {
    const elements = document.querySelectorAll(".scroll-animate");

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.remove("opacity-0", "translate-y-6");
            entry.target.classList.add("opacity-100", "translate-y-0");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  if (ready && isAuthenticated) {
    if (user.role === "Customer") return <Navigate to="/dashboard" replace />;
    if (user?.role === "Agent") return <Navigate to="/agent-home" replace />;
    if (user?.role === "Admin") return <Navigate to="/admin-home" replace />;
  }

  return (
    <div className="min-h-screen bg-white text-slate-800">
      <Navbar />

      {/* HERO */}
      <section className="bg-linear-to-b from-blue-50 to-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <div className="inline-flex rounded-full bg-blue-100 px-4 py-1.5 text-sm font-medium text-blue-700">
              Simple. Organized. Efficient.
            </div>

            <h1 className="mt-6 text-5xl font-extrabold tracking-tight text-slate-900 lg:text-6xl">
              Support made <span className="text-blue-600">simple.</span>
            </h1>

            <p className="mt-6 max-w-xl text-lg text-slate-600">
              Manage customer support requests, track tickets, assign work, and
              resolve issues efficiently from one centralized platform.
            </p>

            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/register"
                className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                Get Started
              </Link>
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Login
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              <span><span className="text-green-600">✓</span> Easy ticket management</span>
              <span><span className="text-green-600">✓</span> Real-time tracking</span>
              <span><span className="text-green-600">✓</span> Role-based access</span>
            </div>
          </div>

          {/* dashboard card */}
          <div className="animate-float rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200 motion-reduce:animate-none">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Overview</span>
                <h3 className="text-lg font-semibold text-slate-900">Ticket Dashboard</h3>
              </div>
              <span className="h-3 w-3 rounded-full bg-green-500"></span>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-blue-50 p-3">
                <span className="block text-xs text-blue-700">Total Tickets</span>
                <strong className="text-2xl text-blue-700">128</strong>
              </div>
              <div className="rounded-xl bg-green-50 p-3">
                <span className="block text-xs text-green-700">Resolved</span>
                <strong className="text-2xl text-green-700">96</strong>
              </div>
              <div className="rounded-xl bg-yellow-50 p-3">
                <span className="block text-xs text-yellow-700">Pending</span>
                <strong className="text-2xl text-yellow-700">32</strong>
              </div>
            </div>

            <div className="mt-5 divide-y divide-slate-100">
              {demoTickets.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-3">
                  <div>
                    <strong className="block text-sm text-slate-900">{t.title}</strong>
                    <span className="text-xs text-slate-400">{t.id}</span>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-medium ${t.badge}`}>
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* STATS STRIP */}
      <section className={`mx-auto max-w-5xl px-6 ${reveal}`}>
        <div className="grid grid-cols-2 gap-6 rounded-2xl bg-blue-600 px-6 py-8 text-center text-white md:grid-cols-4">
          {[
            ["3", "User Roles"],
            ["24/7", "Ticket Tracking"],
            ["100%", "Centralized Support"],
            ["1", "Unified Platform"],
          ].map(([value, label]) => (
            <div key={label}>
              <strong className="block text-3xl font-bold">{value}</strong>
              <span className="text-sm text-blue-100">{label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section className={`mx-auto max-w-7xl px-6 py-20 ${reveal}`}>
        <SectionHeading
          label="FEATURES"
          title="Everything you need to manage support"
          text="Keep customer requests organized and give support teams everything they need to resolve issues efficiently."
        />

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:shadow-lg"
            >
              <div className={`grid h-12 w-12 place-items-center rounded-xl text-xl font-bold ${f.box}`}>
                {f.icon}
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className={`bg-slate-50 py-20 ${reveal}`}>
        <div className="mx-auto max-w-7xl px-6">
          <SectionHeading
            label="HOW IT WORKS"
            title="From issue to resolution"
            text="A simple workflow keeps everyone on the same page."
          />

          <div className="flex flex-col gap-6 md:flex-row md:items-stretch md:gap-0">
            {steps.map((s, i) => (
              <div key={s.n} className="flex flex-1 flex-col md:flex-row md:items-center">
                <div className="flex-1 rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
                  <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-blue-600 font-bold text-white">
                    {s.n}
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">{s.title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{s.text}</p>
                </div>
                {i < steps.length - 1 && (
                  <div className="hidden h-0.5 w-8 bg-blue-200 md:block"></div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ROLES */}
      <section className={`mx-auto max-w-7xl px-6 py-20 ${reveal}`}>
        <SectionHeading
          label="BUILT FOR EVERYONE"
          title="One system, different responsibilities"
          text="Every role gets a focused workspace without unnecessary clutter."
        />

        <div className="grid gap-6 md:grid-cols-3">
          {roles.map((r) => (
            <div
              key={r.title}
              className={`rounded-2xl border border-slate-200 border-t-4 bg-white p-6 shadow-sm ${r.top}`}
            >
              <div className={`text-sm font-bold ${r.num}`}>{r.n}</div>
              <h3 className="mt-1 text-xl font-semibold text-slate-900">{r.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{r.text}</p>

              <ul className="mt-5 space-y-2 text-sm text-slate-700">
                {r.points.map((p) => (
                  <li key={p} className="flex items-center gap-2">
                    <span className={r.tick}>✓</span> {p}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* TICKET PREVIEW */}
      <section className={`mx-auto max-w-7xl px-6 pb-20 ${reveal}`}>
        <div className="grid items-center gap-12 rounded-3xl bg-blue-50 p-8 lg:grid-cols-2 lg:p-14">
          <div>
            <span className="text-sm font-semibold tracking-widest text-blue-600">ORGANIZED SUPPORT</span>
            <h2 className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">
              Every ticket has a <span className="text-blue-600">clear path forward.</span>
            </h2>
            <p className="mt-4 text-slate-600">
              Keep track of ticket priority, status, assigned agents, and customer
              requests without jumping between different systems.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                "Clear ticket statuses",
                "Priority-based workflow",
                "Assigned support agents",
                "Centralized ticket history",
              ].map((p) => (
                <div key={p} className="flex items-center gap-2 text-sm text-slate-700">
                  <span className="text-green-600">✓</span> {p}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs uppercase tracking-wide text-slate-400">Ticket</span>
                <h3 className="text-lg font-semibold text-slate-900">#TK-1048</h3>
              </div>
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700">
                Open
              </span>
            </div>

            <div className="mt-4 rounded-lg bg-slate-50 px-4 py-3 font-medium text-slate-800">
              Payment failed during checkout
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <span className="block text-xs text-slate-400">Priority</span>
                <strong className="text-orange-600">High</strong>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Assigned To</span>
                <strong className="text-slate-800">Support Agent</strong>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Created</span>
                <strong className="text-slate-800">Today</strong>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Resolution progress</span>
                <strong className="text-slate-800">65%</strong>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-100">
                <div className="h-2 w-[65%] rounded-full bg-linear-to-r from-blue-500 to-green-500"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className={`mx-auto max-w-7xl px-6 pb-20 ${reveal}`}>
        <div className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-linear-to-r from-blue-700 to-blue-500 p-10 text-center text-white md:flex-row md:text-left">
          <div>
            <span className="text-sm font-semibold tracking-widest text-yellow-300">GET STARTED</span>
            <h2 className="mt-2 text-3xl font-bold">Make support easier to manage.</h2>
            <p className="mt-2 max-w-xl text-blue-100">
              Create your account and bring your support workflow into one
              centralized system.
            </p>
          </div>

          <Link
            to="/register"
            className="shrink-0 rounded-lg bg-white px-6 py-3 font-semibold text-blue-700 shadow transition hover:bg-blue-50"
          >
            Create Account
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-200 py-10 text-center">
        <div className="text-xl font-bold text-slate-900">
          Ticket<span className="text-blue-600">Flow</span>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          A centralized ticketing system for modern support teams.
        </p>
        <span className="mt-2 block text-xs text-slate-400">© 2026 TicketFlow</span>
      </footer>
    </div>
  );
}

export default Home;
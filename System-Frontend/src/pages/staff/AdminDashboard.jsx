import { useEffect, useState } from "react";
import { useAuth } from "../../auth/useAuth";
import { api, getApiError } from "../../services/api";

const statuses = [
  "Open",
  "In Progress",
  "Pending",
  "Resolved",
  "Closed",
  "Reopened",
];

const statusColor = {
  Open: "text-blue-700",
  "In Progress": "text-green-700",
  Pending: "text-orange-600",
  Resolved: "text-emerald-700",
  Closed: "text-red-700",
  Reopened: "text-yellow-700",
};

const inputClass =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20";

export default function AdminDashboard() {
  const { user } = useAuth();

  const [tickets, setTickets] = useState([]);
  const [categories, setCategories] = useState([]);

  const [form, setForm] = useState({
    name: "",
    description: "",
  });

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [loadingCategories, setLoadingCategories] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  // -----------------------------------------
  // LOAD CATEGORIES
  // -----------------------------------------
  const loadCategories = async () => {
    try {
      setLoadingCategories(true);

      const { data } = await api.get("/api/admin/categories");

      setCategories(data.categories || []);
    } catch (e) {
      console.error("Load categories error:", e);

      setError(getApiError(e, "Could not load categories"));
    } finally {
      setLoadingCategories(false);
    }
  };

  // -----------------------------------------
  // INITIAL DATA
  // -----------------------------------------
  useEffect(() => {
    let active = true;

    const loadInitialData = async () => {
      try {
        setError("");

        const [ticketsResponse, categoriesResponse] = await Promise.all([
          api.get("/api/tickets"),
          api.get("/api/admin/categories"),
        ]);

        if (!active) return;

        setTickets(ticketsResponse.data.tickets || []);
        setCategories(categoriesResponse.data.categories || []);
      } catch (e) {
        console.error("Admin dashboard loading error:", e);

        if (active) {
          setError(
            getApiError(e, "Could not load admin dashboard data")
          );
        }
      } finally {
        if (active) {
          setLoadingCategories(false);
        }
      }
    };

    loadInitialData();

    return () => {
      active = false;
    };
  }, []);

  // -----------------------------------------
  // COUNT TICKETS
  // -----------------------------------------
  const countOf = (status) =>
    tickets.filter((ticket) => ticket.status === status).length;

  // -----------------------------------------
  // ADD CATEGORY
  // -----------------------------------------
  const saveCategory = async (event) => {
    event.preventDefault();

    setError("");
    setNotice("");

    const name = form.name.trim();
    const description = form.description.trim();

    if (!name) {
      setError("Category name is required.");
      return;
    }

    setSaving(true);

    try {
      await api.post("/api/admin/categories", {
        name,
        description,
      });

      setNotice("Category added successfully.");

      setForm({
        name: "",
        description: "",
      });

      await loadCategories();
    } catch (e) {
      console.error("Create category error:", e);

      setError(getApiError(e, "Could not add category"));
    } finally {
      setSaving(false);
    }
  };

  // -----------------------------------------
  // DELETE / ARCHIVE CATEGORY
  // -----------------------------------------
  const deleteCategory = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this category?"
    );

    if (!confirmed) {
      return;
    }

    setError("");
    setNotice("");
    setDeletingId(id);

    try {
      await api.delete(`/api/admin/categories/${id}`);

      setNotice("Category deleted successfully.");

      await loadCategories();
    } catch (e) {
      console.error("Delete category error:", e);

      setError(getApiError(e, "Could not delete category"));
    } finally {
      setDeletingId("");
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl font-sans antialiased">
      {/* HEADER */}
      <header className="rounded-2xl bg-gradient-to-r from-emerald-800 to-green-600 p-5 text-white shadow-sm sm:p-8">
        <p className="text-xs font-medium uppercase tracking-widest text-white/70">
          Admin workspace
        </p>

        <h1 className="mt-1 break-words text-xl font-bold tracking-tight sm:text-3xl">
          Welcome, {user?.fullName || "Admin"}
        </h1>

        <p className="mt-2 text-sm font-normal leading-relaxed text-white/90 sm:text-base">
          Oversee tickets, assignments, team members, and categories.
        </p>
      </header>

      {/* ERROR */}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* SUCCESS */}
      {notice && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          {notice}
        </div>
      )}

      {/* TICKET OVERVIEW */}
      <section className="mt-6">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Ticket overview
        </h2>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 xl:grid-cols-7">
          {/* TOTAL */}
          <div className="col-span-2 min-w-0 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:col-span-1">
            <p className="truncate text-xs font-medium text-slate-500 sm:text-sm">
              Total
            </p>

            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-800 sm:text-3xl">
              {tickets.length}
            </p>
          </div>

          {/* STATUS COUNTS */}
          {statuses.map((status) => (
            <div
              key={status}
              className="min-w-0 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200"
            >
              <p className="truncate text-xs font-medium text-slate-500 sm:text-sm">
                {status}
              </p>

              <p
                className={`mt-1 text-2xl font-semibold tabular-nums sm:text-3xl ${statusColor[status]}`}
              >
                {countOf(status)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* CATEGORY MANAGEMENT */}
      <section className="mt-8">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Ticket categories
        </h2>

        <div className="grid min-w-0 items-start gap-4 sm:gap-5 lg:grid-cols-5">
          {/* ADD CATEGORY FORM */}
          <form
            onSubmit={saveCategory}
            className="min-w-0 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5 lg:col-span-2"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Add category
            </h3>

            <label className="mt-4 block text-sm font-medium text-slate-700">
              Name

              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={form.name}
                onChange={(e) =>
                  setForm((previous) => ({
                    ...previous,
                    name: e.target.value,
                  }))
                }
                placeholder="e.g. Technical Support"
                className={inputClass}
              />
            </label>

            <label className="mt-3 block text-sm font-medium text-slate-700">
              Description (optional)

              <textarea
                maxLength={300}
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm((previous) => ({
                    ...previous,
                    description: e.target.value,
                  }))
                }
                placeholder="Describe what this category is used for"
                className={inputClass}
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="mt-4 cursor-pointer rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 focus:outline-none focus:ring-2 focus:ring-green-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:py-2"
            >
              {saving ? "Adding..." : "Add category"}
            </button>
          </form>

          {/* CATEGORY LIST */}
          <div className="min-w-0 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5 lg:col-span-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                All categories
              </h3>

              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                {categories.length}
              </span>
            </div>

            {/* LOADING */}
            {loadingCategories ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Loading categories...
              </p>
            ) : (
              <ul className="mt-3 max-h-96 divide-y divide-slate-100 overflow-y-auto">
                {categories.map((category) => (
                  <li
                    key={category._id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-slate-800">
                        {category.name}
                      </p>

                      {category.description && (
                        <p className="mt-0.5 break-words text-xs leading-snug text-slate-500">
                          {category.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteCategory(category._id)}
                      disabled={deletingId === category._id}
                      className="w-fit shrink-0 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-red-600 ring-1 ring-red-200 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                    >
                      {deletingId === category._id
                        ? "Deleting..."
                        : "Delete"}
                    </button>
                  </li>
                ))}

                {/* EMPTY STATE */}
                {categories.length === 0 && (
                  <li className="py-6 text-center text-sm text-slate-500">
                    No categories yet.
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
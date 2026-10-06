import { useEffect, useState } from "react";
import { api, getApiError } from "../../services/api";

function CreateTicket() {
  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  const [formData, setFormData] = useState({
    category: "",
    subject: "",
    description: "",
    priority: "Medium",
  });
  const [attachments, setAttachments] = useState([]);
  const [createdTicket, setCreatedTicket] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // GET CATEGORIES
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setLoadingCategories(true);
        setError("");

        const { data } = await api.get("/api/categories");

        const categoryList = Array.isArray(data)
          ? data
          : data.categories || data.data || [];

        setCategories(categoryList);
      } catch (err) {
        setError(getApiError(err, "Failed to load categories"));
      } finally {
        setLoadingCategories(false);
      }
    };

    fetchCategories();
  }, []);

  // INPUT CHANGE
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // CREATE TICKET
  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!formData.category) {
      setError("Please select a category.");
      return;
    }

    if (!formData.subject.trim()) {
      setError("Please enter a subject.");
      return;
    }

    if (!formData.description.trim()) {
      setError("Please enter a description.");
      return;
    }
    if (attachments.length > 5 || attachments.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("Choose at most 5 files, each no larger than 5 MB.");
      return;
    }

    try {
      setLoading(true);

      const payload = new FormData();
      payload.set("category", formData.category);
      payload.set("subject", formData.subject.trim());
      payload.set("description", formData.description.trim());
      payload.set("priority", formData.priority);
      attachments.forEach((file) => payload.append("attachments", file));

      const { data } = await api.post("/api/tickets", payload, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setCreatedTicket(data.ticket);
      setSuccess(`${data.ticketNumber} created with status ${data.status}.`);

      setFormData({
        category: "",
        subject: "",
        description: "",
        priority: "Medium",
      });
      setAttachments([]);
    } catch (err) {
      setError(getApiError(err, "Failed to create ticket."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      {/* HEADER */}
      <div className="mb-6">
        <p className="text-sm text-[#6b86a5]">
          Customer Support
        </p>

        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
          Create a Ticket
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Tell us what you need help with and our support
          team will get back to you.
        </p>
      </div>

      {/* FORM */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-8">
        <form
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          {/* CATEGORY */}
          <div>
            <label
              htmlFor="category"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Category
            </label>

            <select
              id="category"
              name="category"
              value={formData.category}
              onChange={handleChange}
              disabled={loadingCategories}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#6b8fb8] focus:ring-2 focus:ring-[#dcecff]"
            >
              <option value="">
                {loadingCategories
                  ? "Loading categories..."
                  : "Select a category"}
              </option>

              {categories.map((category) => {
                const id =
                  category._id || category.id;

                const name =
                  category.name ||
                  category.title ||
                  category.category;

                return (
                  <option key={id} value={id}>
                    {name}
                  </option>
                );
              })}
            </select>
          </div>

          {/* SUBJECT */}
          <div>
            <label
              htmlFor="subject"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Subject
            </label>

            <input
              id="subject"
              name="subject"
              type="text"
              value={formData.subject}
              onChange={handleChange}
              placeholder="Enter your issue"
              className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#6b8fb8] focus:ring-2 focus:ring-[#dcecff]"
            />
          </div>

          <div>
            <label htmlFor="priority" className="mb-2 block text-sm font-semibold text-slate-700">
              Priority
            </label>
            <select
              id="priority"
              name="priority"
              value={formData.priority}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none focus:border-[#6b8fb8] focus:ring-2 focus:ring-[#dcecff]"
            >
              {["Low", "Medium", "High", "Urgent"].map((priority) => (
                <option key={priority} value={priority}>{priority}</option>
              ))}
            </select>
          </div>

          {/* DESCRIPTION */}
          <div>
            <label
              htmlFor="description"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Description
            </label>

            <textarea
              id="description"
              name="description"
              rows="6"
              value={formData.description}
              onChange={handleChange}
              placeholder="Describe your issue in detail..."
              className="w-full resize-none rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#6b8fb8] focus:ring-2 focus:ring-[#dcecff]"
            />
          </div>

          <div>
            <label htmlFor="attachments" className="mb-2 block break-words text-sm font-semibold text-slate-700">
              Attachments <span className="font-normal text-slate-500">(optional, up to 5 files; 5 MB each)</span>
            </label>
            <input
              id="attachments"
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.txt"
              onChange={(event) => setAttachments(Array.from(event.target.files || []))}
              className="block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            />
            <p className="mt-1 text-xs text-slate-500">PDF, PNG, JPG, JPEG, or TXT.</p>
          </div>

          {/* ERROR */}
          {error && (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* SUCCESS */}
          {success && (
            <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-600">
              {success}
              {createdTicket && (
                <p className="mt-2">
                  <a href="/my-tickets" className="font-semibold underline">View ticket details and activity</a>
                </p>
              )}
            </div>
          )}

          {/* SUBMIT */}
          <div className="flex justify-stretch sm:justify-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {loading
                ? "Creating..."
                : "Create Ticket"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CreateTicket;
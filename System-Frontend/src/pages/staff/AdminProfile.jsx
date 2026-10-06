    import { useAuth } from "../../auth/useAuth";

    export default function Profile() {
      const { user } = useAuth();

      const role = user?.role || "Customer";
      const displayName = user?.fullName || "User";
      const initial = displayName.charAt(0).toUpperCase();

      const roleConfig = {
        Admin: {  
          label: "Administrator",
          badgeClass: "bg-green-100 text-green-800",
          avatarClass: "bg-green-700",
        },

        Agent: {
          label: "Support Agent",
          badgeClass: "bg-indigo-100 text-indigo-800",
          avatarClass: "bg-indigo-600",
        },

        Customer: {
          label: "User",
          badgeClass: "bg-blue-100 text-blue-800",
          avatarClass: "bg-blue-600",
        },
      };

      const config = roleConfig[role] || roleConfig.Customer;

      return (
        <div className="min-h-full">
          {/* HEADER */}
          <div className="mb-6 text-center">
            <p className="text-sm font-medium text-slate-600">
              Account
            </p>

            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              My Profile
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              View your account information and access details.
            </p>
          </div>

          {/* PROFILE CARD */}
          <div className="mx-auto w-full max-w-3xl">
            <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
              {/* PROFILE HEADER */}
              <div className="bg-gradient-to-r from-slate-50 to-blue-50 px-5 py-7 sm:px-8">
                <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
                  {/* AVATAR */}
                  <div
                    className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl text-3xl font-bold text-white shadow-sm ring-4 ring-white ${config.avatarClass}`}
                  >
                    {initial}
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-slate-900">
                      {displayName}
                    </h2>

                    <p className="mt-1 break-all text-sm text-slate-600">
                      {user?.email || "No email available"}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${config.badgeClass}`}
                      >
                        {config.label}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ACCOUNT INFORMATION */}
              <div className="p-5 sm:p-8">
                <div className="mb-5 text-center sm:text-left">
                  <h3 className="text-base font-semibold text-slate-900">
                    Account information
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">
                    Your registered account details.
                  </p>
                </div>

                <div className="divide-y divide-slate-100">
                  <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                    <span className="text-sm text-slate-500">
                      Full name
                    </span>

                    <span className="text-sm font-medium text-slate-800 sm:text-right">
                      {user?.fullName || "-"}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                    <span className="text-sm text-slate-500">
                      Email address
                    </span>

                    <span className="break-all text-sm font-medium text-slate-800 sm:text-right">
                      {user?.email || "-"}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                    <span className="text-sm text-slate-500">
                      Phone number
                    </span>

                    <span className="text-sm font-medium text-slate-800 sm:text-right">
                      {user?.phone || "-"}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      );
    }
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { api, getApiError } from "../services/api";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100";

export default function Login() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const [contact, setContact] = useState("");
  const [loginMethod, setLoginMethod] = useState("password");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState("");
  const [passwordAttemptsRemaining, setPasswordAttemptsRemaining] = useState(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      if (loginMethod === "password") {
        const { data } = await api.post("/api/auth/login", { email: contact, password });
        setPasswordAttemptsRemaining(null);
        setSession(data);
        navigate(
          data.user.role === "Customer"
            ? "/dashboard"
            : data.user.role === "Agent"
              ? "/agent-home"
              : "/admin-home",
        );
      } else if (!otpSent) {
        const { data } = await api.post("/api/auth/login/email-otp", {
          email: contact,
        });
        setOtpSent(true);
        setOtp("");
        setNotice(data.message || "Enter the OTP sent to your email.");
      } else {
        const { data } = await api.post("/api/auth/login/email-otp/verify", {
          email: contact,
          otp,
        });
        setSession(data);
        navigate(
          data.user?.role === "Customer"
            ? "/dashboard"
            : data.user?.role === "Agent"
              ? "/agent-home"
              : "/admin-home",
        );
      }
    } catch (requestError) {
      setError(getApiError(requestError, "Login failed"));
      if (loginMethod === "password") {
        setPasswordAttemptsRemaining(requestError.response?.data?.remainingAttempts ?? null);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-linear-to-br from-blue-700 via-blue-600 to-sky-500 p-12 text-white lg:flex">
        <Link to="/" className="text-xl font-semibold text-white">TicketDesk</Link>
        <div className="max-w-md">
          <h1 className="text-4xl font-bold leading-tight">
            Support that keeps up with <span className="text-yellow-300">your customers.</span>
          </h1>
          <p className="mt-4 text-blue-100">
            Raise a request, follow it from open to resolved, and reply by web or email.
          </p>
        </div>
        <p className="text-sm text-blue-100">© {new Date().getFullYear()} TicketDesk</p>
      </div>

      <div className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-md">
          <h2 className="text-3xl font-bold text-slate-900">Welcome back</h2>
          <p className="mt-2 text-slate-500">Choose how you want to log in.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            {notice && <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">{notice}</div>}

            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                aria-pressed={loginMethod === "password"}
                onClick={() => {
                  setLoginMethod("password");
                  setOtpSent(false);
                  setOtp("");
                  setError("");
                  setNotice("");
                  setPasswordAttemptsRemaining(null);
                }}
                className={`rounded-md px-3 py-2 text-sm font-semibold transition ${loginMethod === "password" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
              >
                Email + Password
              </button>
              <button
                type="button"
                aria-pressed={loginMethod === "otp"}
                onClick={() => {
                  setLoginMethod("otp");
                  setOtpSent(false);
                  setOtp("");
                  setError("");
                  setNotice("");
                  setPasswordAttemptsRemaining(null);
                }}
                className={`rounded-md px-3 py-2 text-sm font-semibold transition ${loginMethod === "otp" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
              >
                Email OTP
              </button>
            </div>

            <div>
              <label htmlFor="contact" className="mb-1 block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="contact"
                type="email"
                value={contact}
                onChange={(event) => {
                  setContact(event.target.value);
                  setOtpSent(false);
                  setOtp("");
                  setError("");
                  setNotice("");
                  setPasswordAttemptsRemaining(null);
                }}
                placeholder="you@example.com"
                autoComplete="email"
                required
                className={inputClass}
              />
            </div>

            {loginMethod === "password" ? (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label>
                  <Link to="/forgot-password" className="text-sm font-medium text-blue-600 hover:text-blue-800">Forgot password?</Link>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                    className={`${inputClass} pr-16`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute inset-y-0 right-3 text-sm font-medium text-blue-600 hover:text-blue-800"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                {passwordAttemptsRemaining !== null && (
                  <p role="status" className="mt-2 text-sm text-amber-700">
                    {passwordAttemptsRemaining > 0
                      ? `${passwordAttemptsRemaining} password ${passwordAttemptsRemaining === 1 ? "attempt" : "attempts"} remaining before a 24-hour lockout.`
                      : "No password attempts remain. This account is locked for 24 hours."}
                  </p>
                )}
              </div>
            ) : otpSent ? (
              <div>
                <label htmlFor="otp" className="mb-1 block text-sm font-medium text-slate-700">6-digit OTP</label>
                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(event) => setOtp(event.target.value)}
                  autoComplete="one-time-code"
                  required
                  className={inputClass}
                />
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Please wait…"
                : loginMethod === "password"
                  ? "Log in"
                  : otpSent
                    ? "Verify OTP and log in"
                    : "Send OTP"}
            </button>
            {loginMethod === "otp" && otpSent && (
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setError("");
                  setNotice("");
                  setLoading(true);
                  try {
                    const { data } = await api.post("/api/auth/resend-otp", {
                      purpose: "email_login",
                      email: contact,
                    });
                    setNotice(data.message);
                  } catch (requestError) {
                    setError(getApiError(requestError, "Could not resend OTP"));
                  } finally {
                    setLoading(false);
                  }
                }}
                className="w-full text-sm font-medium text-blue-600 hover:text-blue-800"
              >
                Resend OTP
              </button>
            )}
          </form>

          <p className="mt-8 text-center text-sm text-slate-500">
            Need an account? <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-800">Register</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

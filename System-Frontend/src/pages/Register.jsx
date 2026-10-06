import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLeftPanel from "../components/AuthLeftPanel";
import { api, getApiError } from "../services/api";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100";
const labelClass = "mb-1 block text-sm font-medium text-slate-700";

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "", confirmPassword: "" });
  const [verification, setVerification] = useState(null);
  const [emailOtp, setEmailOtp] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (event) =>
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const submitRegistration = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post("/api/auth/register", {
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        password: form.password,
      });
      setVerification({
        email: form.email,
      });
      setNotice(data.message);
    } catch (requestError) {
      setError(getApiError(requestError, "Registration failed"));
    } finally {
      setLoading(false);
    }
  };

  const verifyEmail = async () => {
    setError("");
    setNotice("");
    setLoading(true);
    try {
      await api.post("/api/auth/verify-email-otp", {
        email: verification.email,
        otp: emailOtp,
      });
      setEmailVerified(true);
      setNotice("Email verified. You can now log in.");
    } catch (requestError) {
      setError(getApiError(requestError, "Could not verify email"));
    } finally {
      setLoading(false);
    }
  };

  const resendEmail = async () => {
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const { data } = await api.post("/api/auth/resend-otp", {
        purpose: "email_verification",
        email: verification.email,
      });
      setNotice(data.message);
    } catch (requestError) {
      setError(getApiError(requestError, "Could not resend OTP"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <AuthLeftPanel />
      <div className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-md">
          <h2 className="text-3xl font-bold text-slate-900">
            {verification ? "Verify your email" : "Create your account"}
          </h2>
          <p className="mt-2 text-slate-500">
            {verification
              ? "Enter the OTP sent to your email to activate your account."
              : "Sign up to raise and track your support tickets."}
          </p>

          {error && <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {notice && <div role="status" className="mt-5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">{notice}</div>}

          {!verification ? (
            <form onSubmit={submitRegistration} className="mt-7 space-y-5">
              <div>
                <label htmlFor="fullName" className={labelClass}>Full name</label>
                <input id="fullName" name="fullName" type="text" value={form.fullName} onChange={handleChange} autoComplete="name" required minLength={2} className={inputClass} />
              </div>
              <div>
                <label htmlFor="email" className={labelClass}>Email</label>
                <input id="email" name="email" type="email" value={form.email} onChange={handleChange} autoComplete="email" required className={inputClass} />
              </div>
              <div>
                <label htmlFor="phone" className={labelClass}>Phone number</label>
                <input id="phone" name="phone" type="tel" value={form.phone} onChange={handleChange} autoComplete="tel" placeholder="+919999900000" required className={inputClass} />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="password" className={labelClass}>Password</label>
                  <button type="button" onClick={() => setShowPassword((visible) => !visible)} className="text-sm font-medium text-blue-600 hover:text-blue-800">
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <input id="password" name="password" type={showPassword ? "text" : "password"} value={form.password} onChange={handleChange} autoComplete="new-password" minLength={8} required className={inputClass} />
                <p className="mt-1 text-xs text-slate-500">Use at least 8 characters with uppercase, lowercase, and a number.</p>
              </div>
              <div>
                <label htmlFor="confirmPassword" className={labelClass}>Confirm password</label>
                <input id="confirmPassword" name="confirmPassword" type={showPassword ? "text" : "password"} value={form.confirmPassword} onChange={handleChange} autoComplete="new-password" required className={inputClass} />
              </div>
              <button type="submit" disabled={loading} className="w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? "Creating account…" : "Create account"}
              </button>
            </form>
          ) : (
            <div className="mt-7 space-y-5">
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-900">Email verification</h3>
                    <p className="text-sm text-slate-500">{verification.email}</p>
                  </div>
                  {emailVerified && <span className="text-sm font-medium text-emerald-700">Verified</span>}
                </div>
                {!emailVerified && (
                  <>
                    <label htmlFor="email-otp" className={labelClass}>6-digit OTP</label>
                    <input
                      id="email-otp"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={emailOtp}
                      onChange={(event) => setEmailOtp(event.target.value)}
                      autoComplete="one-time-code"
                      className={inputClass}
                    />
                    <div className="mt-3 flex items-center gap-4">
                      <button type="button" disabled={loading || emailOtp.length !== 6} onClick={verifyEmail} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Verify</button>
                      <button type="button" disabled={loading} onClick={resendEmail} className="text-sm font-medium text-blue-600 hover:text-blue-800">Resend OTP</button>
                    </div>
                  </>
                )}
              </div>
              {emailVerified && (
                <button type="button" onClick={() => navigate("/login")} className="w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white hover:bg-blue-700">
                  Continue to login
                </button>
              )}
            </div>
          )}

          {!verification && (
            <p className="mt-8 text-center text-sm text-slate-500">
              Already have an account? <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-800">Log in</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

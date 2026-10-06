import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export default function RequireAuth({ roles }) {
  const { ready, isAuthenticated, user } = useAuth();

  if (!ready) {
    return <div className="p-8 text-center text-slate-600">Restoring your session…</div>;
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user?.role)) return <Navigate to="/" replace />;

  return <Outlet />;
}

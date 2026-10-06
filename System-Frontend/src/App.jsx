import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import CustomerHome from "./pages/customer/CustomerHome";
import Login from "./pages/Login";
import Home from "./pages/Home";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import CustomerDashboard from "./pages/customer/Cust_Dashboard";
import CreateTicket from "./pages/customer/CreateTicket";
import MyTickets from "./pages/customer/MyTickets";
import CustomerTicketDetail from "./pages/customer/CustomerTicketDetail";

import AdminHome from "./pages/staff/AdminHome";
import AdminDashboard from "./pages/staff/AdminDashboard";
import AdminAgents from "./pages/staff/AdminAgents";
import AdminProfile from "./pages/staff/AdminProfile";

import AgentHome from "./pages/staff/AgentHome";
import AgentDashboard from "./pages/staff/AgentDashboard";
import TicketList from "./pages/staff/TicketList";
import TicketDetail from "./pages/staff/TicketDetail";

import RequireAuth from "./components/RequireAuth";
import { AuthProvider } from "./auth/AuthContext.jsx";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* PUBLIC ROUTES */}
          <Route path="/" element={<Home />} />

          <Route path="/login" element={<Login />} />

          <Route path="/register" element={<Register />} />

          <Route
            path="/forgot-password"
            element={<ForgotPassword />}
          />

          {/* CUSTOMER */}
          <Route
            element={<RequireAuth roles={["Customer"]} />}
          >
            <Route element={<CustomerHome />}>
              <Route
                path="/dashboard"
                element={<CustomerDashboard />}
              />

              <Route
                path="/create-ticket"
                element={<CreateTicket />}
              />

              <Route
                path="/customer-home/tickets"
                element={<MyTickets />}
              />

              <Route
                path="/customer-home/tickets/:ticketId"
                element={<CustomerTicketDetail />}
              />

              {/* Redirect old customer ticket URL */}
              <Route
                path="/my-tickets"
                element={
                  <Navigate
                    to="/customer-home/tickets"
                    replace
                  />
                }
              />

              {/* SHARED PROFILE */}
              <Route
                path="/profile"
                element={<AdminProfile />}
              />
            </Route>
          </Route>

          {/* AGENT */}
          <Route
            element={<RequireAuth roles={["Agent"]} />}
          >
            <Route
              path="/agent-home"
              element={<AgentHome />}
            >
              <Route
                index
                element={
                  <Navigate
                    to="dashboard"
                    replace
                  />
                }
              />

              <Route
                path="dashboard"
                element={<AgentDashboard />}
              />

              <Route
                path="tickets"
                element={<TicketList role="Agent" />}
              />

              <Route
                path="tickets/:ticketId"
                element={<TicketDetail role="Agent" />}
              />
              

              {/* SHARED PROFILE */}
              <Route
                path="profile"
                element={<AdminProfile />}
              />
            </Route>
          </Route>

          {/* ADMIN */}
          <Route
            element={<RequireAuth roles={["Admin"]} />}
          >
            <Route
              path="/admin-home"
              element={<AdminHome />}
            >
              <Route
                index
                element={
                  <Navigate
                    to="dashboard"
                    replace
                  />
                }
              />

              <Route
                path="dashboard"
                element={<AdminDashboard />}
              />

              <Route
                path="tickets"
                element={<TicketList role="Admin" />}
              />

              <Route
                path="tickets/:ticketId"
                element={<TicketDetail role="Admin" />}
              />

              <Route
                path="agents"
                element={<AdminAgents />}
              />

              {/* SHARED PROFILE */}
              <Route
                path="profile"
                element={<AdminProfile />}
              />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const cors = require("cors");
const dns = require("dns");
const { createServer } = require("http");

dotenv.config();

dns.setServers(["8.8.8.8", "1.1.1.1"]);

// Auth controller
const {
  register,
  verifyEmailOtp,
  verifyPhoneOtp,
  login,
  sendLoginOtp,
  sendPhoneLoginOtp,
  loginWithEmailOtp,
  loginWithPhoneOtp,
  forgotPassword,
  resetPassword,
  resendOtp,
  logout,
  refresh,
} = require("./src/modules/auth/auth.controller");

// Category controller
const {
  getCategories,
  getAdminCategories,
  createCategory,
  deleteCategory,
} = require("./src/modules/category/category.controller");

// Ticket controller
const {
  createTicket,
  getMyTickets,
  getAllTickets,
  getTicketById,
  getMyTicketById,
  getTicketConversation,
  addReply,
  updateTicketStatus,
  updateTicketPriority,
  downloadAttachment,
} = require("./src/modules/ticket");

// Profile controller
const { getProfile } = require("./src/modules/profile");

// Admin controller
const {
  createAgent,
  getAgents,
  getAvailableAgents,
  assignTicket,
} = require("./src/modules/adminController");

// Agent controller
const {
  getAssignedTickets,
  getAssignedTicketById,
  updateAssignedTicketStatus,
} = require("./src/modules/agentController");

// Middleware
const {
  authenticate,
  authorize,
} = require("./src/middleware/auth.middleware");

const {
  uploadTicketFiles,
} = require("./src/middleware/ticketUpload");

// Email
const {
  receiveEmailFromAppsScript,
} = require("./src/modules/ticketEmail");

// Socket
const {
  initializeTicketSockets,
} = require("./src/utils/ticketSockets");

// Ticket migration
const migrateTicketCollections = require("./src/utils/migrateTicketCollections");

// App
const app = express();
const server = createServer(app);

const PORT = process.env.PORT || 5050;

app.use(cors());

/*
|--------------------------------------------------------------------------
| Apps Script Webhook
|--------------------------------------------------------------------------
*/

app.post(
  "/api/webhooks/apps-script",
  express.json({ limit: "40mb" }),
  receiveEmailFromAppsScript
);

app.use(express.json());

initializeTicketSockets(server);

/*
|--------------------------------------------------------------------------
| Authentication APIs
|--------------------------------------------------------------------------
*/

app.post("/api/auth/register", register);

app.post(
  "/api/auth/verify-email-otp",
  verifyEmailOtp
);

app.post(
  "/api/auth/verify-phone-otp",
  verifyPhoneOtp
);

app.post(
  "/api/auth/login",
  login
);

app.post(
  "/api/auth/login/email-otp",
  sendLoginOtp
);

app.post(
  "/api/auth/login/email-otp/verify",
  loginWithEmailOtp
);

app.post(
  "/api/auth/login/phone-otp",
  sendPhoneLoginOtp
);

app.post(
  "/api/auth/login/phone-otp/verify",
  loginWithPhoneOtp
);

app.post(
  "/api/auth/forgot-password",
  forgotPassword
);

app.post(
  "/api/auth/reset-password",
  resetPassword
);

app.post(
  "/api/auth/resend-otp",
  resendOtp
);

app.post(
  "/api/auth/logout",
  authenticate,
  logout
);

app.post(
  "/api/auth/refresh",
  refresh
);

/*
|--------------------------------------------------------------------------
| Profile
|--------------------------------------------------------------------------
*/

app.get(
  "/api/profile",
  authenticate,
  getProfile
);

/*
|--------------------------------------------------------------------------
| Category APIs
|--------------------------------------------------------------------------
*/

// Customer
app.get(
  "/api/categories",
  getCategories
);

// Admin
app.get(
  "/api/admin/categories",
  authenticate,
  authorize("Admin"),
  getAdminCategories
);

app.post(
  "/api/admin/categories",
  authenticate,
  authorize("Admin"),
  createCategory
);

app.delete(
  "/api/admin/categories/:categoryId",
  authenticate,
  authorize("Admin"),
  deleteCategory
);

/*
|--------------------------------------------------------------------------
| Customer Ticket APIs
|--------------------------------------------------------------------------
*/

app.post(
  "/api/tickets",
  authenticate,
  authorize("Customer"),
  uploadTicketFiles,
  createTicket
);

app.get(
  "/api/myTickets",
  authenticate,
  authorize("Customer"),
  getMyTickets
);

app.get(
  "/api/myTickets/:ticketId",
  authenticate,
  authorize("Customer"),
  getMyTicketById
);

app.get(
  "/api/myTickets/:ticketId/conversation",
  authenticate,
  authorize("Customer"),
  getTicketConversation
);

app.post(
  "/api/myTickets/:ticketId/replies",
  authenticate,
  authorize("Customer"),
  uploadTicketFiles,
  addReply
);

app.patch(
  "/api/myTickets/:ticketId/status",
  authenticate,
  authorize("Customer"),
  updateTicketStatus
);

app.get(
  "/api/tickets/:ticketId/attachments/:storageName",
  authenticate,
  downloadAttachment
);

/*
|--------------------------------------------------------------------------
| Admin Ticket APIs
|--------------------------------------------------------------------------
*/

app.get(
  "/api/tickets",
  authenticate,
  authorize("Admin"),
  getAllTickets
);

app.get(
  "/api/tickets/:ticketId",
  authenticate,
  authorize("Admin"),
  getTicketById
);

app.get(
  "/api/tickets/:ticketId/conversation",
  authenticate,
  authorize("Admin"),
  getTicketConversation
);

app.post(
  "/api/tickets/:ticketId/replies",
  authenticate,
  authorize("Admin"),
  uploadTicketFiles,
  addReply
);

app.patch(
  "/api/tickets/:ticketId/status",
  authenticate,
  authorize("Admin"),
  updateTicketStatus
);

app.patch(
  "/api/tickets/:ticketId/priority",
  authenticate,
  authorize("Admin"),
  updateTicketPriority
);

/*
|--------------------------------------------------------------------------
| Admin Agent APIs
|--------------------------------------------------------------------------
*/

app.post(
  "/api/admin/agents",
  authenticate,
  authorize("Admin"),
  createAgent
);

app.get(
  "/api/admin/agents",
  authenticate,
  authorize("Admin"),
  getAgents
);

app.get(
  "/api/tickets/:ticketId/assign",
  authenticate,
  authorize("Admin"),
  getAvailableAgents
);

app.patch(
  "/api/tickets/:ticketId/assign",
  authenticate,
  authorize("Admin"),
  assignTicket
);

/*
|--------------------------------------------------------------------------
| Agent APIs
|--------------------------------------------------------------------------
*/

app.get(
  "/api/agent/tickets",
  authenticate,
  authorize("Agent"),
  getAssignedTickets
);

app.get(
  "/api/agent/tickets/:ticketId",
  authenticate,
  authorize("Agent"),
  getAssignedTicketById
);

app.get(
  "/api/agent/tickets/:ticketId/conversation",
  authenticate,
  authorize("Agent"),
  getTicketConversation
);

app.patch(
  "/api/agent/tickets/:ticketId/status",
  authenticate,
  authorize("Agent"),
  updateAssignedTicketStatus
);

app.patch(
  "/api/agent/tickets/:ticketId/priority",
  authenticate,
  authorize("Agent"),
  updateTicketPriority
);

app.post(
  "/api/agent/tickets/:ticketId/replies",
  authenticate,
  authorize("Agent"),
  uploadTicketFiles,
  addReply
);

/*
|--------------------------------------------------------------------------
| Database Connection
|--------------------------------------------------------------------------
*/

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("DB Connected");

    await migrateTicketCollections();

    server.listen(PORT, () => {
      console.log(`Server Running at port : ${PORT}`);
    });
  })
  .catch((error) => {
    console.error(
      "MongoDB startup or ticket migration failed:",
      error
    );

    process.exitCode = 1;
  });
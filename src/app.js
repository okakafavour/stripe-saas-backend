const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const stripeRoutes = require("./routes/stripeRoutes");
const stripeController = require("./controllers/stripeController");

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);

// Stripe webhook must come BEFORE express.json()
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  stripeController.handleStripeWebhook
);

app.use(express.json());

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Stripe SaaS Backend API is running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/stripe", stripeRoutes);

module.exports = app;
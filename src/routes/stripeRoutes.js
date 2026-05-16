const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const stripeController = require("../controllers/stripeController");

const router = express.Router();

router.post(
  "/create-checkout-session",
  protect,
  stripeController.createCheckoutSession
);

router.post(
  "/create-billing-portal",
  protect,
  stripeController.createBillingPortalSession
);

module.exports = router;
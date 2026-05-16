const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const User = require("../models/User");

const priceMap = {
  basic: process.env.BASIC_PRICE_ID,
  pro: process.env.PRO_PRICE_ID,
};

exports.createCheckoutSession = async (req, res) => {
  try {
    const { plan } = req.body;

    if (!plan || !priceMap[plan]) {
      return res.status(400).json({
        success: false,
        message: "Invalid subscription plan",
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Prevent duplicate subscriptions
    if (
      user.subscription.status === "active" &&
      user.subscription.stripeSubscriptionId
    ) {
      if (user.subscription.plan === plan) {
        return res.status(400).json({
          success: false,
          message: `You already have an active ${plan} subscription`,
        });
      }

      return res.status(400).json({
        success: false,
        message:
          "You already have an active subscription. Please use the billing portal to manage or change your plan.",
      });
    }

    let customerId = user.stripeCustomerId;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name,
        metadata: {
          userId: user._id.toString(),
        },
      });

      customerId = customer.id;
      user.stripeCustomerId = customerId;
      await user.save();
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      payment_method_types: ["card"],
      line_items: [
        {
          price: priceMap[plan],
          quantity: 1,
        },
      ],
      success_url: `${process.env.CLIENT_URL}/dashboard?payment=success`,
      cancel_url: `${process.env.CLIENT_URL}/pricing?payment=cancelled`,
      metadata: {
        userId: user._id.toString(),
        plan,
      },
      subscription_data: {
        metadata: {
          userId: user._id.toString(),
          plan,
        },
      },
    });

    res.status(200).json({
      success: true,
      url: session.url,
    });
  } catch (error) {
    console.error("Stripe Checkout Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create checkout session",
      error: error.message,
    });
  }
};

exports.createBillingPortalSession = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user || !user.stripeCustomerId) {
      return res.status(400).json({
        success: false,
        message: "No Stripe customer found",
      });
    }

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${process.env.CLIENT_URL}/dashboard`,
    });

    res.status(200).json({
      success: true,
      url: portalSession.url,
    });
  } catch (error) {
    console.error("Billing Portal Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create billing portal session",
      error: error.message,
    });
  }
};

exports.handleStripeWebhook = async (req, res) => {
  const signature = req.headers["stripe-signature"];

  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    console.log("Webhook verification failed:", error.message);
    return res.status(400).send(`Webhook Error: ${error.message}`);
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;

      await User.findByIdAndUpdate(session.metadata.userId, {
        stripeCustomerId: session.customer,
        "subscription.status": "active",
        "subscription.plan": session.metadata.plan,
        "subscription.stripeSubscriptionId": session.subscription,
      });

      console.log("Subscription activated:", session.metadata.userId);
    }

    if (event.type === "customer.subscription.updated") {
      const subscription = event.data.object;

      const userId = subscription.metadata.userId;
      const plan = subscription.metadata.plan;

      if (userId) {
        await User.findByIdAndUpdate(userId, {
          "subscription.status": subscription.status,
          "subscription.plan": plan,
          "subscription.stripeSubscriptionId": subscription.id,
          "subscription.currentPeriodEnd": new Date(
            subscription.current_period_end * 1000
          ),
        });

        console.log("Subscription updated:", userId);
      }
    }

    if (event.type === "customer.subscription.deleted") {
      const subscription = event.data.object;

      await User.findOneAndUpdate(
        { stripeCustomerId: subscription.customer },
        {
          "subscription.status": "canceled",
          "subscription.plan": null,
          "subscription.stripeSubscriptionId": null,
          "subscription.currentPeriodEnd": null,
        }
      );

      console.log("Subscription canceled:", subscription.id);
    }

    if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object;

      await User.findOneAndUpdate(
        { stripeCustomerId: invoice.customer },
        {
          "subscription.status": "past_due",
        }
      );

      console.log("Payment failed:", invoice.customer);
    }

    res.status(200).json({ received: true });
  } catch (error) {
    console.log("Webhook handler error:", error.message);

    res.status(500).json({
      success: false,
      message: "Webhook handler failed",
    });
  }
};
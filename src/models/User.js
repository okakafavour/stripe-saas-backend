const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, "Name is Required"],
        trim: true
    },
    email: {
        type: String,
        required: [true, "Email is Required"],
        unique: true,
        trim: true,
        lowercase: true
    },
    password: {
        type: String,
        required: [true, "Password is Required"],
        minlength: 6,
        select: false
    },

    stripeCustomerId: {
        type: String,
        default: null
    },

    subscription: {
        status: {
            type: String,
            enum: ["Inactive", "Active", "cancelled", "past_due"],
            default: "Inactive"
        },
        plan:{
            type: String,
            default: null
        },
        stripeSubscriptionId: {
            type: String,
            default: null
        },
        current_period_end: {
            type: Date,
            default: null
        },
    },
    },
    {timestamps: true}
);

module.exports = mongoose.model("User", userSchema);
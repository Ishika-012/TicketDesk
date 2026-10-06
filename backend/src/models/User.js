    const mongoose = require("mongoose");

    const userSchema = new mongoose.Schema(
      {
        fullName: {
          type: String,
          required: true,
          trim: true,
          alias: "name",
        },

        email: {
          type: String,
          required: true,
          unique: true,
          lowercase: true,
          trim: true,
        },

        phone: {
          type: String,
          required: true,
          unique: true,
          trim: true,
        },

        password: {
          type: String,
          required: true,
          alias: "passwordHash",
        },

        role: {
          type: String,
          enum: ["Customer", "Agent", "Admin"],
          default: "Customer",
        },

        isEmailVerified: {
          type: Boolean,
          default: false,
        },

        isPhoneVerified: {
          type: Boolean,
          default: false,
        },

        refreshToken: {
          type: String,
          default: null,
        },

        passwordLoginLockedUntil: {
          type: Date,
          default: null,
        },

        passwordLoginFailedAttempts: {
          type: Number,
          default: 0,
          min: 0,
        },

        passwordLoginFailureWindowStartedAt: {
          type: Date,
          default: null,
        },
      },
      {
        timestamps: true,
      }
    );

    userSchema.virtual("isVerified").get(function isVerified() {
      return this.isEmailVerified && this.isPhoneVerified;
    });

    module.exports = mongoose.model("User", userSchema);
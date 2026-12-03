// backend/src/models/ExpectedReceipt.js
//
// One row of a month's "money I expect to receive" list.
// Received money is never stored here: it is the sum of live income BankEntry
// documents that point back at this row (BankEntry.expectedReceipt).

import mongoose from "mongoose";

const expectedReceiptSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BankAccount",
      required: [true, "Bank account is required"],
      index: true,
    },

    // The month this row belongs to, "YYYY-MM". Unreceived money stays here.
    month: {
      type: String,
      required: [true, "Month is required"],
      match: [/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be in YYYY-MM format"],
      index: true,
    },

    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters"],
    },

    amount: {
      type: Number,
      required: [true, "Expected amount is required"],
      min: [0.01, "Expected amount must be greater than 0"],
      validate: {
        validator: (value) => Number.isFinite(value),
        message: "Expected amount must be a valid number",
      },
    },

    note: {
      type: String,
      trim: true,
      maxlength: [500, "Note cannot exceed 500 characters"],
      default: "",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Created by is required"],
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },

    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true },
);

expectedReceiptSchema.index({ account: 1, month: 1, deletedAt: 1 });

const ExpectedReceipt =
  mongoose.models.ExpectedReceipt ||
  mongoose.model("ExpectedReceipt", expectedReceiptSchema);

export default ExpectedReceipt;

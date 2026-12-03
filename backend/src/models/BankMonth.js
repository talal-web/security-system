// backend/src/models/BankMonth.js
//
// The opening amount of one month of the bank account. Months stand alone:
// a month with no BankMonth document opens at 0. Nothing is carried over
// from the previous month unless the admin enters it here.

import mongoose from "mongoose";

const bankMonthSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BankAccount",
      required: [true, "Bank account is required"],
    },

    // "YYYY-MM"
    month: {
      type: String,
      required: [true, "Month is required"],
      match: [/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be in YYYY-MM format"],
    },

    openingBalance: {
      type: Number,
      required: true,
      default: 0,
      min: [0, "Opening balance cannot be negative"],
      validate: {
        validator: (value) => Number.isFinite(value),
        message: "Opening balance must be a finite number",
      },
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
  },
  { timestamps: true },
);

bankMonthSchema.index({ account: 1, month: 1 }, { unique: true });

const BankMonth =
  mongoose.models.BankMonth || mongoose.model("BankMonth", bankMonthSchema);

export default BankMonth;

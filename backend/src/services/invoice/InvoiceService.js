// backend/src/services/invoice/InvoiceService.js
//
// Client invoices (money in). Developers create invoices and confirm payment.

import mongoose from "mongoose";

import Invoice from "../../models/Invoice.js";
import ApiError from "../../utils/ApiError.js";
import {
  runInTransaction,
  recordInvoiceIncome,
} from "../bank/BankService.js";

const INVOICE_FIELDS = [
  "invoiceNumber",
  "invoiceDate",
  "serviceFrom",
  "serviceTo",
  "dueDate",
  "clientName",
  "preparedBy",
  "description",
  "amount",
  "notes",
  "bankName",
  "accountTitle",
  "accountNumber",
  "iban",
];

/**
 * Save a new invoice in the pending state.
 * Field shapes are validated by createInvoiceSchema.
 */
export async function createInvoice({ data, userId }) {
  const payload = {};
  for (const field of INVOICE_FIELDS) {
    payload[field] = data[field];
  }

  return Invoice.create({
    ...payload,
    status: "pending",
    createdBy: userId,
  });
}

export async function listInvoices({ status } = {}) {
  const filter = {};
  if (status) filter.status = status;

  return Invoice.find(filter)
    .sort({ createdAt: -1 })
    .select("-__v")
    .lean();
}

export async function getInvoiceById(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid invoice ID");
  }

  const invoice = await Invoice.findById(id).select("-__v").lean();

  if (!invoice) {
    throw new ApiError(404, "Invoice not found");
  }

  return invoice;
}

/**
 * Confirm that the client's payment has been received.
 * Only a pending invoice can be confirmed. The status check is part of the
 * update filter, so two developers confirming at the same moment cannot
 * both succeed.
 */
export async function confirmInvoicePayment({
  id,
  userId,
  paymentMethod,
  paymentReference,
  paidOn,
}) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid invoice ID");
  }

  // The invoice update and the bank income entry commit together, so a paid
  // invoice always has its matching bank entry (and vice versa).
  const invoice = await runInTransaction(async (session) => {
    const paid = await Invoice.findOneAndUpdate(
      { _id: id, status: "pending" },
      {
        $set: {
          status: "paid",
          paymentMethod,
          paymentReference: paymentReference.trim(),
          paidOn: paidOn ?? new Date(),
          paidAt: new Date(),
          paidBy: userId,
        },
      },
      { new: true, session },
    ).lean();

    if (!paid) {
      const exists = await Invoice.exists({ _id: id }).session(session);
      if (!exists) throw new ApiError(404, "Invoice not found");
      throw new ApiError(400, "Only pending invoices can be marked as paid");
    }

    await recordInvoiceIncome({ invoice: paid, userId, session });

    return paid;
  });

  return invoice;
}

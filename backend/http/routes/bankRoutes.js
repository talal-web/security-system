// backend/http/routes/bankRoutes.js
//
// The company bank account is admin-only. It is not area-scoped: one account
// covers the whole company.

import express from "express";

import {
  getAccount,
  updateAccountHandler,
  setMonthOpeningHandler,
  createExpectedHandler,
  updateExpectedHandler,
  deleteExpectedHandler,
  addReceiptHandler,
  getMonth,
  getYear,
  createEntryHandler,
  updateEntryHandler,
  deleteEntryHandler,
  moveBalanceHandler,
  undoTransferHandler,
  getAuditLogs,
} from "../controllers/bankController.js";

import { authorizeRoles } from "../middlewares/roleMiddleware.js";
import { validate } from "../validators/validate.js";
import {
  createBankEntrySchema,
  updateBankEntrySchema,
  updateBankAccountSchema,
  createExpectedSchema,
  updateExpectedSchema,
  addReceiptSchema,
  moveBalanceSchema,
} from "../validators/bankSchemas.js";

const router = express.Router();

router.use(authorizeRoles("admin"));

// Account
router.get("/account", getAccount);
router.put("/account", validate(updateBankAccountSchema), updateAccountHandler);

// Month opening amount (a month with none opens at 0)
router.put("/months/:year/:month/opening", setMonthOpeningHandler);

// Expected receipts: what the admin expects to receive in a month
router.post("/expected", validate(createExpectedSchema), createExpectedHandler);
router.patch("/expected/:id", validate(updateExpectedSchema), updateExpectedHandler);
router.delete("/expected/:id", deleteExpectedHandler);
router.post("/expected/:id/receipts", validate(addReceiptSchema), addReceiptHandler);

// Reports
router.get("/reports/months/:year/:month", getMonth);
router.get("/reports/years/:year", getYear);

// Entries
router.post("/entries", validate(createBankEntrySchema), createEntryHandler);
router.patch("/entries/:id", validate(updateBankEntrySchema), updateEntryHandler);
router.delete("/entries/:id", deleteEntryHandler);

// Move leftover balance between months (":id" is the transfer ID shared by both entries)
router.post("/transfers", validate(moveBalanceSchema), moveBalanceHandler);
router.delete("/transfers/:id", undoTransferHandler);

// Audit trail
router.get("/audit", getAuditLogs);

export default router;

const router = require("express").Router();
const { adminAuth, adminRestaurantAuth } = require("../middlewares/auth");
const {
  branchIdValidator,
  createBranchValidator,
  updateBranchValidator,
  updateBranchStatusValidator,
  updateBranchScheduleValidator,
  updateBranchFiscalValidator,
  updateBranchPaymentsValidator,
} = require("../middlewares/branchValidations");
const {
  createBranch,
  getMyBranches,
  getBranchById,
  updateBranch,
  updateBranchStatus,
  updateBranchSchedule,
  updateBranchFiscalData,
  disableBranch,
  getMyBranch,
  updateBranchPaymentConfig,
} = require("../controllers/branches");

router.post("/", adminAuth, createBranchValidator, createBranch);

router.get("/", adminAuth, getMyBranches);

router.get("/my-branch", adminRestaurantAuth, getMyBranch);

router.get("/:branchId", adminRestaurantAuth, branchIdValidator, getBranchById);

router.patch("/:branchId", adminAuth, updateBranchValidator, updateBranch);

router.patch(
  "/:branchId/status",
  adminRestaurantAuth,
  updateBranchStatusValidator,
  updateBranchStatus,
);

router.patch(
  "/:branchId/schedule",
  adminAuth,
  updateBranchScheduleValidator,
  updateBranchSchedule,
);

router.patch(
  "/:branchId/fiscal",
  adminAuth,
  updateBranchFiscalValidator,
  updateBranchFiscalData,
);

router.patch(
  "/:branchId/payments",
  adminAuth,
  updateBranchPaymentsValidator,
  updateBranchPaymentConfig,
);

router.delete("/:branchId", adminAuth, branchIdValidator, disableBranch);

module.exports = router;

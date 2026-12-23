const router = require("express").Router();
const { adminAuth } = require("../middlewares/auth");
const {
  createRestaurantValidator,
  updateBasicInfoValidator,
  updateLoyaltyValidator,
  updatePromoValidator,
  updateFiscalValidator,
} = require("../middlewares/restaurantValidations");
const {
  createRestaurant,
  getMyRestaurant,
  updateBasicInfo,
  updateLoyaltyConfig,
  updateFirstPurchaseDiscount,
  updateFiscalData,
} = require("../controllers/restaurants");

router.post("/", adminAuth, createRestaurantValidator, createRestaurant);

router.get("/me", adminAuth, getMyRestaurant);

router.patch(
  "/update/basic",
  adminAuth,
  updateBasicInfoValidator,
  updateBasicInfo,
);

router.patch(
  "/update/loyalty",
  adminAuth,
  updateLoyaltyValidator,
  updateLoyaltyConfig,
);

router.patch(
  "/update/promotions",
  adminAuth,
  updatePromoValidator,
  updateFirstPurchaseDiscount,
);

router.patch(
  "/update/fiscal",
  adminAuth,
  updateFiscalValidator,
  updateFiscalData,
);

module.exports = router;

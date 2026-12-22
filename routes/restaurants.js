const router = require("express").Router();
const { adminAuth } = require("../middlewares/auth");
const {
  createRestaurantValidator,
  updateBasicInfoValidator,
  updateLoyaltyValidator,
  updatePromoValidator,
} = require("../middlewares/restaurantValidations");
const {
  createRestaurant,
  getMyRestaurant,
  updateBasicInfo,
  updateLoyaltyConfig,
  updateFirstPurchaseDiscount,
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

module.exports = router;

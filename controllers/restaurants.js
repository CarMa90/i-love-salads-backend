const Restaurant = require("../models/restaurant");
const BadRequestError = require("../errors/bad-request-err");
const ConflictError = require("../errors/conflict-err");
const ForbiddenError = require("../errors/forbidden-err");
const NotFoundError = require("../errors/not-found-err");

module.exports.createRestaurant = (req, res, next) => {
  const { _id: adminId, userType } = req.user;
  const { name, logoUrl, description, foodTypes } = req.body;

  if (userType !== "admin") {
    return next(
      new ForbiddenError(
        "Acceso denegado: Se requieren permisos de administrador para registrar una marca",
      ),
    );
  }

  // 1. Validaciones básicas del negocio
  if (!name || name.trim().length < 2) {
    return next(
      new BadRequestError(
        "El nombre de la marca gastronómica es obligatorio y debe tener al menos 2 caracteres",
      ),
    );
  }

  if (!foodTypes || !Array.isArray(foodTypes) || foodTypes.length === 0) {
    return next(
      new BadRequestError(
        "Debes seleccionar al menos una categoría de comida (ej. Ensaladas, Sopas)",
      ),
    );
  }

  // 2. Bloquear si este administrador ya tiene un restaurante registrado
  Restaurant.findOne({ ownerId: adminId })
    .then((existingRestaurant) => {
      if (existingRestaurant) {
        throw new ConflictError(
          "Acceso denegado: Este usuario administrador ya tiene una marca de restaurante registrada",
        );
      }

      // 3. Forzamos a minúsculas las etiquetas de comida para que los filtros del frontend sean inmunes a mayúsculas
      const cleanFoodTypes = foodTypes.map((type) => type.toLowerCase().trim());

      // 4. Creamos el payload esencial y ligero
      const restaurantPayload = {
        name: name.trim(),
        logoUrl: logoUrl || null,
        description: description ? description.trim() : "",
        foodTypes: cleanFoodTypes,
        ownerId: adminId,
      };

      return Restaurant.create(restaurantPayload);
    })
    .then((newRestaurant) => {
      return res.status(201).send({
        status: "success",
        data: {
          id: newRestaurant._id,
          name: newRestaurant.name,
          logoUrl: newRestaurant.logoUrl,
          description: newRestaurant.description,
          foodTypes: newRestaurant.foodTypes,
          ownerId: newRestaurant.ownerId,
          isActive: newRestaurant.isActive,
        },
        message: `¡Bienvenido! Tu marca comercial "${newRestaurant.name}" ha sido registrada con éxito. Ya puedes configurar tus sucursales y menú.`,
      });
    })
    .catch((err) => {
      if (err.code === 11000 || err.cause?.code === 11000) {
        return next(
          new ConflictError(
            "Este administrador ya cuenta con un restaurante registrado.",
          ),
        );
      }
      return next(err);
    });
};

module.exports.getMyRestaurant = (req, res, next) => {
  const { _id: adminId } = req.user;

  Restaurant.findOne({ ownerId: adminId })
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No tienes ningún restaurante registrado en la plataforma",
        );
      }
      return res.status(200).send({ status: "success", data: restaurant });
    })
    .catch(next);
};

module.exports.updateBasicInfo = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { name, logoUrl, description, foodTypes } = req.body;

  const updateFields = {};
  if (name) updateFields.name = name.trim();
  if (logoUrl !== undefined) updateFields.logoUrl = logoUrl;
  if (description !== undefined) updateFields.description = description.trim();
  if (foodTypes && Array.isArray(foodTypes) && foodTypes.length > 0) {
    updateFields.foodTypes = foodTypes.map((type) => type.toLowerCase().trim());
  }

  Restaurant.findOneAndUpdate(
    { ownerId: adminId, isActive: true },
    { $set: updateFields },
    { returnDocument: "after", runValidators: true },
  )
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }
      return res.status(200).send({
        status: "success",
        data: restaurant,
        message:
          "La información básica del restaurante se actualizó correctamente.",
      });
    })
    .catch(next);
};

module.exports.updateLoyaltyConfig = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { programType, walletSettings, pointsSettings } = req.body;

  const updateFields = {};

  updateFields["loyaltyConfig.programType"] = programType;

  if (programType === "wallet" && walletSettings) {
    updateFields["loyaltyConfig.walletSettings.cashbackPercentage"] =
      walletSettings.cashbackPercentage || 0;
  }

  if (programType === "points" && pointsSettings) {
    updateFields["loyaltyConfig.pointsSettings.pesosPerPoint"] =
      pointsSettings.pesosPerPoint || 20;
    updateFields["loyaltyConfig.pointsSettings.pointsThreshold"] =
      pointsSettings.pointsThreshold || 100;
    updateFields["loyaltyConfig.pointsSettings.rewardCouponAmount"] =
      pointsSettings.rewardCouponAmount || 150;
  }

  Restaurant.findOneAndUpdate(
    { ownerId: adminId, isActive: true },
    { $set: updateFields },
    { returnDocument: "after", runValidators: true },
  )
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }
      return res.status(200).send({
        status: "success",
        data: restaurant,
        message: `El programa de lealtad (${programType}) ha sido actualizado y activado con éxito.`,
      });
    })
    .catch(next);
};

module.exports.updateFirstPurchaseDiscount = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { firstPurchaseDiscount, isFirstPurchaseDiscountActive } = req.body;

  const updateFields = {
    "promotions.isFirstPurchaseDiscountActive":
      isFirstPurchaseDiscountActive ?? false,
  };

  if (firstPurchaseDiscount !== undefined) {
    updateFields["promotions.firstPurchaseDiscount"] = firstPurchaseDiscount;
  }

  Restaurant.findOneAndUpdate(
    { ownerId: adminId, isActive: true },
    { $set: updateFields },
    { returnDocument: "after", runValidators: true },
  )
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }
      return res.status(200).send({
        status: "success",
        data: restaurant,
        message:
          "La campaña de descuento por primera compra se configuró con éxito.",
      });
    })
    .catch(next);
};

module.exports.updateFiscalData = (req, res, next) => {
  const { _id: adminId } = req.user;
  const {
    isInvoicingEnabled,
    rfc,
    businessName,
    taxRegime,
    fiscalPostalCode,
    invoiceSeries,
    ticketHeaderMessage,
  } = req.body;

  const updateFields = {
    "fiscalData.isInvoicingEnabled": isInvoicingEnabled,
  };

  if (rfc !== undefined) {
    updateFields["fiscalData.rfc"] = rfc ? rfc.trim().toUpperCase() : null;
  }
  if (businessName !== undefined) {
    updateFields["fiscalData.businessName"] = businessName
      ? businessName.trim().toUpperCase()
      : null;
  }
  if (taxRegime !== undefined) {
    updateFields["fiscalData.taxRegime"] = taxRegime ? taxRegime.trim() : null;
  }
  if (fiscalPostalCode !== undefined) {
    updateFields["fiscalData.fiscalPostalCode"] = fiscalPostalCode
      ? fiscalPostalCode.trim()
      : null;
  }
  if (invoiceSeries !== undefined) {
    updateFields["fiscalData.invoiceSeries"] = invoiceSeries
      ? invoiceSeries.trim().toUpperCase()
      : "A";
  }
  if (ticketHeaderMessage !== undefined) {
    updateFields["fiscalData.ticketHeaderMessage"] = ticketHeaderMessage
      ? ticketHeaderMessage.trim()
      : "";
  }

  Restaurant.findOneAndUpdate(
    { ownerId: adminId, isActive: true },
    { $set: updateFields },
    { returnDocument: "after", runValidators: true },
  )
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }
      return res.status(200).send({
        status: "success",
        data: restaurant,
        message: isInvoicingEnabled
          ? "Los datos fiscales se actualizaron y la facturación está activa."
          : "Los datos fiscales se actualizaron correctamente (facturación desactivada).",
      });
    })
    .catch(next);
};

module.exports.updatePaymentConfig = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { cash, cardInBranch, cardOnDelivery, onlinePayment, bankTransfer } =
    req.body;

  const updateFields = {};

  if (cash !== undefined) {
    updateFields["paymentConfig.cash.isEnabled"] = cash.isEnabled;
  }
  if (cardInBranch !== undefined) {
    updateFields["paymentConfig.cardInBranch.isEnabled"] =
      cardInBranch.isEnabled;
  }
  if (cardOnDelivery !== undefined) {
    updateFields["paymentConfig.cardOnDelivery.isEnabled"] =
      cardOnDelivery.isEnabled;
  }
  if (onlinePayment !== undefined) {
    updateFields["paymentConfig.onlinePayment.isEnabled"] =
      onlinePayment.isEnabled;
    if (onlinePayment.provider !== undefined) {
      updateFields["paymentConfig.onlinePayment.provider"] =
        onlinePayment.provider;
    }
  }
  if (bankTransfer !== undefined) {
    updateFields["paymentConfig.bankTransfer.isEnabled"] =
      bankTransfer.isEnabled;
    if (bankTransfer.bankName !== undefined) {
      updateFields["paymentConfig.bankTransfer.bankName"] =
        bankTransfer.bankName ? bankTransfer.bankName.trim() : "";
    }
    if (bankTransfer.accountHolder !== undefined) {
      updateFields["paymentConfig.bankTransfer.accountHolder"] =
        bankTransfer.accountHolder ? bankTransfer.accountHolder.trim() : "";
    }
    if (bankTransfer.clabe !== undefined) {
      updateFields["paymentConfig.bankTransfer.clabe"] = bankTransfer.clabe
        ? bankTransfer.clabe.trim()
        : null;
    }
    if (bankTransfer.instructions !== undefined) {
      updateFields["paymentConfig.bankTransfer.instructions"] =
        bankTransfer.instructions ? bankTransfer.instructions.trim() : "";
    }
  }

  Restaurant.findOneAndUpdate(
    { ownerId: adminId, isActive: true },
    { $set: updateFields },
    { returnDocument: "after", runValidators: true },
  )
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }
      return res.status(200).send({
        status: "success",
        data: restaurant,
        message:
          "Los métodos de pago del restaurante se actualizaron con éxito.",
      });
    })
    .catch(next);
};

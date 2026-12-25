const Branch = require("../models/branch");
const Restaurant = require("../models/restaurant");
const ConflictError = require("../errors/conflict-err");
const ForbiddenError = require("../errors/forbidden-err");
const NotFoundError = require("../errors/not-found-err");

// Helper interno para obtener el restaurante activo del administrador autenticado
const findAdminRestaurant = (adminId) =>
  Restaurant.findOne({ ownerId: adminId, isActive: true }).then(
    (restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }
      return restaurant;
    },
  );

module.exports.createBranch = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { name, phone, address, openingHours, specialHours, deliverySettings } =
    req.body;

  findAdminRestaurant(adminId)
    .then((restaurant) =>
      Branch.create({
        restaurantId: restaurant._id,
        name: name.trim(),
        phone: phone.trim(),
        address,
        openingHours: openingHours || [],
        specialHours: specialHours || [],
        deliverySettings: deliverySettings || {},
      }),
    )
    .then((newBranch) =>
      res.status(201).send({
        status: "success",
        data: newBranch,
        message: `La sucursal "${newBranch.name}" ha sido registrada con éxito.`,
      }),
    )
    .catch((err) => {
      if (err.code === 11000 || err.cause?.code === 11000) {
        return next(
          new ConflictError(
            "Ya existe una sucursal con ese nombre en tu restaurante.",
          ),
        );
      }
      return next(err);
    });
};

module.exports.getMyBranches = (req, res, next) => {
  const { _id: adminId } = req.user;

  findAdminRestaurant(adminId)
    .then((restaurant) =>
      Branch.find({ restaurantId: restaurant._id, isActive: true }).sort({
        createdAt: -1,
      }),
    )
    .then((branches) =>
      res.status(200).send({
        status: "success",
        data: branches,
      }),
    )
    .catch(next);
};

module.exports.getMyBranch = (req, res, next) => {
  const { userType, branchId } = req.user;

  if (userType !== "restaurant" || !branchId) {
    return next(
      new ForbiddenError(
        "Esta ruta es exclusiva para personal asignado a una sucursal",
      ),
    );
  }

  return Branch.findOne({ _id: branchId, isActive: true })
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "No se encontró tu sucursal o se encuentra deshabilitada",
        );
      }
      return res.status(200).send({
        status: "success",
        data: branch,
      });
    })
    .catch(next);
};

module.exports.getBranchById = (req, res, next) => {
  const { _id: userId, userType, branchId: userBranchId } = req.user;
  const { branchId } = req.params;

  // Si es cajero, solo puede consultar su propia sucursal
  if (userType === "restaurant") {
    if (String(userBranchId) !== String(branchId)) {
      return next(
        new ForbiddenError(
          "Acceso denegado: No tienes permisos para consultar otra sucursal",
        ),
      );
    }

    return Branch.findOne({ _id: branchId, isActive: true })
      .then((branch) => {
        if (!branch) {
          throw new NotFoundError("No se encontró la sucursal solicitada");
        }
        return res.status(200).send({ status: "success", data: branch });
      })
      .catch(next);
  }

  // Si es admin, valida que la sucursal pertenezca a su restaurante
  return findAdminRestaurant(userId)
    .then((restaurant) =>
      Branch.findOne({
        _id: branchId,
        restaurantId: restaurant._id,
        isActive: true,
      }),
    )
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "No se encontró la sucursal o no pertenece a tu restaurante",
        );
      }
      return res.status(200).send({ status: "success", data: branch });
    })
    .catch(next);
};

module.exports.updateBranch = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { branchId } = req.params;
  const { name, phone, address, deliverySettings } = req.body;

  const updateFields = {};
  if (name !== undefined) updateFields.name = name.trim();
  if (phone !== undefined) updateFields.phone = phone.trim();
  if (address !== undefined) updateFields.address = address;

  // Actualización parcial de deliverySettings usando notación de punto
  if (deliverySettings !== undefined) {
    Object.keys(deliverySettings).forEach((key) => {
      updateFields[`deliverySettings.${key}`] = deliverySettings[key];
    });
  }

  findAdminRestaurant(adminId)
    .then((restaurant) =>
      Branch.findOneAndUpdate(
        { _id: branchId, restaurantId: restaurant._id, isActive: true },
        { $set: updateFields },
        { returnDocument: "after", runValidators: true },
      ),
    )
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "No se encontró la sucursal o no pertenece a tu restaurante",
        );
      }
      return res.status(200).send({
        status: "success",
        data: branch,
        message: "La información de la sucursal se actualizó correctamente.",
      });
    })
    .catch((err) => {
      if (err.code === 11000 || err.cause?.code === 11000) {
        return next(
          new ConflictError(
            "Ya existe otra sucursal con ese nombre en tu restaurante.",
          ),
        );
      }
      return next(err);
    });
};

module.exports.updateBranchStatus = (req, res, next) => {
  const { _id: userId, userType, branchId: userBranchId } = req.user;
  const { branchId } = req.params;
  const { isOpenNow, isDeliveryPausedNow } = req.body;

  const updateFields = {};
  if (isOpenNow !== undefined) updateFields.isOpenNow = isOpenNow;
  if (isDeliveryPausedNow !== undefined) {
    updateFields["deliverySettings.isDeliveryPausedNow"] = isDeliveryPausedNow;
  }

  const query =
    userType === "restaurant"
      ? () => {
          if (String(userBranchId) !== String(branchId)) {
            return Promise.reject(
              new ForbiddenError(
                "Acceso denegado: No puedes modificar el estado de otra sucursal",
              ),
            );
          }
          return Promise.resolve({ _id: branchId, isActive: true });
        }
      : () =>
          findAdminRestaurant(userId).then((restaurant) => ({
            _id: branchId,
            restaurantId: restaurant._id,
            isActive: true,
          }));

  query()
    .then((filter) =>
      Branch.findOneAndUpdate(
        filter,
        { $set: updateFields },
        { returnDocument: "after", runValidators: true },
      ),
    )
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "No se encontró la sucursal o no tienes permisos para modificarla",
        );
      }
      return res.status(200).send({
        status: "success",
        data: branch,
        message: "El estado operativo de la sucursal se actualizó con éxito.",
      });
    })
    .catch(next);
};

module.exports.updateBranchSchedule = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { branchId } = req.params;
  const { openingHours, specialHours, deliveryHours, specialDeliveryHours } =
    req.body;

  const updateFields = {};
  if (openingHours !== undefined) updateFields.openingHours = openingHours;
  if (specialHours !== undefined) updateFields.specialHours = specialHours;
  if (deliveryHours !== undefined) {
    updateFields["deliverySettings.deliveryHours"] = deliveryHours;
  }
  if (specialDeliveryHours !== undefined) {
    updateFields["deliverySettings.specialDeliveryHours"] =
      specialDeliveryHours;
  }

  findAdminRestaurant(adminId)
    .then((restaurant) =>
      Branch.findOneAndUpdate(
        { _id: branchId, restaurantId: restaurant._id, isActive: true },
        { $set: updateFields },
        { returnDocument: "after", runValidators: true },
      ),
    )
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "No se encontró la sucursal o no pertenece a tu restaurante",
        );
      }
      return res.status(200).send({
        status: "success",
        data: branch,
        message: "Los horarios de la sucursal se actualizaron correctamente.",
      });
    })
    .catch(next);
};

module.exports.updateBranchFiscalData = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { branchId } = req.params;
  const {
    useCustomFiscalData,
    expeditionPostalCode,
    invoiceSeries,
    rfc,
    businessName,
    taxRegime,
    fiscalPostalCode,
  } = req.body;

  const updateFields = {
    "fiscalOverride.useCustomFiscalData": useCustomFiscalData,
  };

  if (expeditionPostalCode !== undefined) {
    updateFields["fiscalOverride.expeditionPostalCode"] = expeditionPostalCode
      ? expeditionPostalCode.trim()
      : null;
  }
  if (invoiceSeries !== undefined) {
    updateFields["fiscalOverride.invoiceSeries"] = invoiceSeries
      ? invoiceSeries.trim().toUpperCase()
      : null;
  }
  if (rfc !== undefined) {
    updateFields["fiscalOverride.rfc"] = rfc ? rfc.trim().toUpperCase() : null;
  }
  if (businessName !== undefined) {
    updateFields["fiscalOverride.businessName"] = businessName
      ? businessName.trim().toUpperCase()
      : null;
  }
  if (taxRegime !== undefined) {
    updateFields["fiscalOverride.taxRegime"] = taxRegime
      ? taxRegime.trim()
      : null;
  }
  if (fiscalPostalCode !== undefined) {
    updateFields["fiscalOverride.fiscalPostalCode"] = fiscalPostalCode
      ? fiscalPostalCode.trim()
      : null;
  }

  findAdminRestaurant(adminId)
    .then((restaurant) =>
      Branch.findOneAndUpdate(
        { _id: branchId, restaurantId: restaurant._id, isActive: true },
        { $set: updateFields },
        { returnDocument: "after", runValidators: true },
      ),
    )
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "No se encontró la sucursal o no pertenece a tu restaurante",
        );
      }
      return res.status(200).send({
        status: "success",
        data: branch,
        message:
          "La configuración fiscal de la sucursal se actualizó correctamente.",
      });
    })
    .catch(next);
};

module.exports.updateBranchPaymentConfig = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { branchId } = req.params;
  const {
    useCustomPaymentConfig,
    cash,
    cardInBranch,
    cardOnDelivery,
    onlinePayment,
    bankTransfer,
  } = req.body;

  const updateFields = {
    "paymentOverride.useCustomPaymentConfig": useCustomPaymentConfig,
  };

  if (cash !== undefined) {
    updateFields["paymentOverride.cash.isEnabled"] = cash.isEnabled;
  }
  if (cardInBranch !== undefined) {
    updateFields["paymentOverride.cardInBranch.isEnabled"] =
      cardInBranch.isEnabled;
  }
  if (cardOnDelivery !== undefined) {
    updateFields["paymentOverride.cardOnDelivery.isEnabled"] =
      cardOnDelivery.isEnabled;
  }
  if (onlinePayment !== undefined) {
    updateFields["paymentOverride.onlinePayment.isEnabled"] =
      onlinePayment.isEnabled;
  }
  if (bankTransfer !== undefined) {
    updateFields["paymentOverride.bankTransfer.isEnabled"] =
      bankTransfer.isEnabled;
    if (bankTransfer.bankName !== undefined) {
      updateFields["paymentOverride.bankTransfer.bankName"] =
        bankTransfer.bankName ? bankTransfer.bankName.trim() : "";
    }
    if (bankTransfer.accountHolder !== undefined) {
      updateFields["paymentOverride.bankTransfer.accountHolder"] =
        bankTransfer.accountHolder ? bankTransfer.accountHolder.trim() : "";
    }
    if (bankTransfer.clabe !== undefined) {
      updateFields["paymentOverride.bankTransfer.clabe"] = bankTransfer.clabe
        ? bankTransfer.clabe.trim()
        : null;
    }
    if (bankTransfer.instructions !== undefined) {
      updateFields["paymentOverride.bankTransfer.instructions"] =
        bankTransfer.instructions ? bankTransfer.instructions.trim() : "";
    }
  }

  findAdminRestaurant(adminId)
    .then((restaurant) =>
      Branch.findOneAndUpdate(
        { _id: branchId, restaurantId: restaurant._id, isActive: true },
        { $set: updateFields },
        { returnDocument: "after", runValidators: true },
      ),
    )
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "No se encontró la sucursal o no pertenece a tu restaurante",
        );
      }
      return res.status(200).send({
        status: "success",
        data: branch,
        message: useCustomPaymentConfig
          ? "La sucursal ahora utiliza su propia configuración de métodos de pago."
          : "La sucursal volvió a heredar los métodos de pago del restaurante.",
      });
    })
    .catch(next);
};

module.exports.disableBranch = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { branchId } = req.params;

  findAdminRestaurant(adminId)
    .then((restaurant) =>
      Branch.findOneAndUpdate(
        { _id: branchId, restaurantId: restaurant._id, isActive: true },
        { $set: { isActive: false, isOpenNow: false } },
        { returnDocument: "after" },
      ),
    )
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "No se encontró la sucursal o ya estaba deshabilitada",
        );
      }
      return res.status(200).send({
        status: "success",
        data: { id: branch._id, isActive: branch.isActive },
        message: `La sucursal "${branch.name}" ha sido deshabilitada correctamente.`,
      });
    })
    .catch(next);
};

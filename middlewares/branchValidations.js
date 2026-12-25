const { celebrate, Joi } = require("celebrate");

// --- Sub-esquemas reutilizables ---

const objectIdSchema = Joi.string().hex().length(24).messages({
  "string.hex": "El ID debe ser un identificador hexadecimal válido",
  "string.length": "El ID debe contener exactamente 24 caracteres",
});

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

const scheduleItemSchema = Joi.object().keys({
  dayOfWeek: Joi.number().integer().min(0).max(6).required().messages({
    "any.required": "El día de la semana (dayOfWeek) es obligatorio",
    "number.min": "dayOfWeek debe estar entre 0 (Domingo) y 6 (Sábado)",
    "number.max": "dayOfWeek debe estar entre 0 (Domingo) y 6 (Sábado)",
  }),
  openTime: Joi.string().pattern(timePattern).required().messages({
    "any.required": "La hora de apertura (openTime) es obligatoria",
    "string.pattern.base": "La hora de apertura debe tener formato HH:mm",
  }),
  closeTime: Joi.string().pattern(timePattern).required().messages({
    "any.required": "La hora de cierre (closeTime) es obligatoria",
    "string.pattern.base": "La hora de cierre debe tener formato HH:mm",
  }),
  isClosed: Joi.boolean().default(false),
});

const specialScheduleItemSchema = Joi.object().keys({
  date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .messages({
      "any.required": "La fecha especial es obligatoria",
      "string.pattern.base": "La fecha debe tener formato YYYY-MM-DD",
    }),
  reason: Joi.string()
    .trim()
    .max(100)
    .allow("", null)
    .default("Horario especial"),
  isClosed: Joi.boolean().default(false),
  openTime: Joi.string()
    .pattern(timePattern)
    .when("isClosed", {
      is: false,
      then: Joi.required(),
      otherwise: Joi.optional().allow("", null),
    })
    .messages({
      "any.required":
        "La hora de apertura es obligatoria cuando la sucursal no está cerrada",
      "string.pattern.base": "La hora de apertura debe tener formato HH:mm",
    }),
  closeTime: Joi.string()
    .pattern(timePattern)
    .when("isClosed", {
      is: false,
      then: Joi.required(),
      otherwise: Joi.optional().allow("", null),
    })
    .messages({
      "any.required":
        "La hora de cierre es obligatoria cuando la sucursal no está cerrada",
      "string.pattern.base": "La hora de cierre debe tener formato HH:mm",
    }),
});

const addressSchema = Joi.object().keys({
  street: Joi.string().trim().min(2).max(100).required().messages({
    "any.required": "La calle es obligatoria",
  }),
  exteriorNumber: Joi.string().trim().max(20).required().messages({
    "any.required": "El número exterior es obligatorio",
  }),
  interiorNumber: Joi.string().trim().max(20).allow("", null).default(""),
  crossStreets: Joi.string().trim().min(2).max(150).required().messages({
    "any.required": "Las entrecalles son obligatorias",
  }),
  neighborhood: Joi.string().trim().min(2).max(100).required().messages({
    "any.required": "La colonia es obligatoria",
  }),
  postalCode: Joi.string()
    .trim()
    .pattern(/^\d{5}$/)
    .required()
    .messages({
      "any.required": "El código postal es obligatorio",
      "string.pattern.base":
        "El código postal debe tener exactamente 5 dígitos",
    }),
  references: Joi.string().trim().max(250).allow("", null).default(""),
  coordinates: Joi.object().keys({
    lat: Joi.number().min(-90).max(90),
    lng: Joi.number().min(-180).max(180),
  }),
});

const polygonSchema = Joi.object().keys({
  type: Joi.string().valid("Polygon").required(),
  coordinates: Joi.array()
    .items(
      Joi.array().items(Joi.array().items(Joi.number()).length(2)).min(4), // Un polígono GeoJSON cerrado requiere mínimo 4 puntos
    )
    .min(1)
    .required()
    .messages({
      "array.min":
        "El polígono debe contener al menos 4 coordenadas [lng, lat] cerrando el anillo",
    }),
});

const deliverySettingsSchema = Joi.object().keys({
  isDeliveryAvailable: Joi.boolean(),
  isPickupAvailable: Joi.boolean(),
  isDeliveryPausedNow: Joi.boolean(),
  deliveryHours: Joi.array().items(scheduleItemSchema),
  specialDeliveryHours: Joi.array().items(specialScheduleItemSchema),
  deliveryProvider: Joi.string().valid("in_house", "external_independent"),
  deliveryFee: Joi.number().min(0),
  externalDeliveryNote: Joi.string().trim().max(200).allow("", null),
  minOrderAmount: Joi.number().min(0),
  coverageType: Joi.string().valid("radius", "polygon"),
  deliveryRadiusKm: Joi.number().min(0),
  deliveryZone: polygonSchema.when("coverageType", {
    is: "polygon",
    then: Joi.required(),
    otherwise: Joi.optional().allow(null),
  }),
});

// --- Validadores exportados ---

const branchIdValidator = celebrate({
  params: Joi.object().keys({
    branchId: objectIdSchema.required().messages({
      "any.required": "El ID de la sucursal es obligatorio",
    }),
  }),
});

const createBranchValidator = celebrate({
  body: Joi.object()
    .required()
    .keys({
      name: Joi.string().trim().min(2).max(60).required().messages({
        "any.required": "El nombre de la sucursal es obligatorio",
        "string.min": "El nombre debe tener al menos 2 caracteres",
        "string.max": "El nombre no puede exceder los 60 caracteres",
      }),
      phone: Joi.string().trim().min(7).max(20).required().messages({
        "any.required": "El teléfono de la sucursal es obligatorio",
      }),
      address: addressSchema.required().messages({
        "any.required": "La dirección de la sucursal es obligatoria",
      }),
      openingHours: Joi.array().items(scheduleItemSchema).default([]),
      specialHours: Joi.array().items(specialScheduleItemSchema).default([]),
      deliverySettings: deliverySettingsSchema.optional(),
    }),
});

const updateBranchValidator = celebrate({
  params: Joi.object().keys({
    branchId: objectIdSchema.required(),
  }),
  body: Joi.object()
    .keys({
      name: Joi.string().trim().min(2).max(60),
      phone: Joi.string().trim().min(7).max(20),
      address: addressSchema,
      deliverySettings: deliverySettingsSchema,
    })
    .min(1)
    .required()
    .messages({
      "object.min":
        "La petición debe contener al menos un campo para actualizar",
    }),
});

const updateBranchStatusValidator = celebrate({
  params: Joi.object().keys({
    branchId: objectIdSchema.required(),
  }),
  body: Joi.object()
    .keys({
      isOpenNow: Joi.boolean(),
      isDeliveryPausedNow: Joi.boolean(),
    })
    .min(1)
    .required()
    .messages({
      "object.min":
        "Debes enviar al menos isOpenNow o isDeliveryPausedNow para actualizar el estado",
    }),
});

const updateBranchScheduleValidator = celebrate({
  params: Joi.object().keys({
    branchId: objectIdSchema.required(),
  }),
  body: Joi.object()
    .keys({
      openingHours: Joi.array().items(scheduleItemSchema),
      specialHours: Joi.array().items(specialScheduleItemSchema),
      deliveryHours: Joi.array().items(scheduleItemSchema),
      specialDeliveryHours: Joi.array().items(specialScheduleItemSchema),
    })
    .min(1)
    .required()
    .messages({
      "object.min":
        "Debes enviar al menos un arreglo de horarios para actualizar",
    }),
});

const updateBranchFiscalValidator = celebrate({
  params: Joi.object().keys({
    branchId: objectIdSchema.required(),
  }),
  body: Joi.object()
    .required()
    .keys({
      useCustomFiscalData: Joi.boolean().required().messages({
        "any.required":
          "Debes indicar si la sucursal usará datos fiscales propios (useCustomFiscalData)",
      }),
      expeditionPostalCode: Joi.string()
        .trim()
        .pattern(/^\d{5}$/)
        .optional()
        .allow("", null)
        .messages({
          "string.pattern.base":
            "El código postal de expedición debe tener 5 dígitos",
        }),
      invoiceSeries: Joi.string().trim().uppercase().max(10).allow("", null),
      rfc: Joi.string()
        .trim()
        .uppercase()
        .pattern(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/)
        .when("useCustomFiscalData", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow("", null),
        })
        .messages({
          "any.required":
            "El RFC es obligatorio cuando useCustomFiscalData es true",
          "string.pattern.base": "El formato del RFC no es válido",
        }),
      businessName: Joi.string()
        .trim()
        .uppercase()
        .min(2)
        .max(150)
        .when("useCustomFiscalData", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow("", null),
        }),
      taxRegime: Joi.string()
        .trim()
        .pattern(/^\d{3}$/)
        .when("useCustomFiscalData", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow("", null),
        }),
      fiscalPostalCode: Joi.string()
        .trim()
        .pattern(/^\d{5}$/)
        .when("useCustomFiscalData", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow("", null),
        }),
    }),
});

const updateBranchPaymentsValidator = celebrate({
  params: Joi.object().keys({
    branchId: objectIdSchema.required(),
  }),
  body: Joi.object()
    .required()
    .keys({
      useCustomPaymentConfig: Joi.boolean().required().messages({
        "any.required":
          "Debes indicar si la sucursal usará métodos de pago propios (useCustomPaymentConfig)",
      }),
      cash: Joi.object().keys({
        isEnabled: Joi.boolean().required(),
      }),
      cardInBranch: Joi.object().keys({
        isEnabled: Joi.boolean().required(),
      }),
      cardOnDelivery: Joi.object().keys({
        isEnabled: Joi.boolean().required(),
      }),
      onlinePayment: Joi.object().keys({
        isEnabled: Joi.boolean().required(),
      }),
      bankTransfer: Joi.object().keys({
        isEnabled: Joi.boolean().required(),
        bankName: Joi.string()
          .trim()
          .min(2)
          .max(60)
          .when("isEnabled", {
            is: true,
            then: Joi.required(),
            otherwise: Joi.optional().allow("", null),
          }),
        accountHolder: Joi.string()
          .trim()
          .min(2)
          .max(100)
          .when("isEnabled", {
            is: true,
            then: Joi.required(),
            otherwise: Joi.optional().allow("", null),
          }),
        clabe: Joi.string()
          .trim()
          .pattern(/^\d{18}$/)
          .when("isEnabled", {
            is: true,
            then: Joi.required(),
            otherwise: Joi.optional().allow("", null),
          })
          .messages({
            "string.pattern.base":
              "La cuenta CLABE debe contener exactamente 18 dígitos numéricos",
          }),
        instructions: Joi.string().trim().max(250).allow("", null),
      }),
    }),
});

module.exports = {
  branchIdValidator,
  createBranchValidator,
  updateBranchValidator,
  updateBranchStatusValidator,
  updateBranchScheduleValidator,
  updateBranchFiscalValidator,
  updateBranchPaymentsValidator,
};

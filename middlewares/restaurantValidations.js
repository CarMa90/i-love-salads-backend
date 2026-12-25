const { celebrate, Joi } = require("celebrate");

const createRestaurantValidator = celebrate({
  body: Joi.object()
    .required()
    .keys({
      name: Joi.string().required().min(2).max(50).messages({
        "any.required": "El nombre del restaurante es obligatorio",
        "string.empty": "El nombre del restaurante no puede estar vacío",
        "string.min":
          "El nombre del restaurante debe contener al menos 2 caracteres",
        "string.max":
          "El nombre del restaurante no puede exceder los 50 caracteres",
      }),
      logoUrl: Joi.string().uri().allow(null, "").messages({
        "string.uri":
          "El logotipo debe ser una URL válida de imagen (ej. https://...)",
      }),
      description: Joi.string().max(250).allow(null, "").messages({
        "string.max":
          "La descripción del concepto no puede exceder los 250 caracteres",
      }),
      foodTypes: Joi.array()
        .items(Joi.string().min(2).max(30).trim())
        .required()
        .min(1)
        .messages({
          "any.required":
            "Debes seleccionar al menos una categoría de comida para tu restaurante",
          "array.base":
            "Las categorías de comida deben enviarse en formato de lista (arreglo)",
          "array.min":
            "Debes seleccionar al menos una categoría de comida (ej. Ensaladas, Sopas)",
          "string.min": "Cada categoría debe contener al menos 2 caracteres",
        }),
    })
    .messages({
      "object.base":
        "El cuerpo de la petición debe ser un objeto JSON válido, no un arreglo u otro tipo de dato",
      "any.required": "La petición debe de contener la información requerida",
      "object.empty": "La petición debe de contener la información requerida",
    }),
});

const updateBasicInfoValidator = celebrate({
  body: Joi.object()
    .required()
    .keys({
      name: Joi.string().min(2).max(50).messages({
        "string.min":
          "El nombre del restaurante debe contener al menos 2 caracteres",
        "string.max":
          "El nombre del restaurante no puede exceder los 50 caracteres",
      }),
      logoUrl: Joi.string().uri().allow(null, "").messages({
        "string.uri":
          "El logotipo debe ser una URL válida de imagen (ej. https://...)",
      }),
      description: Joi.string().max(250).allow(null, "").messages({
        "string.max":
          "La descripción del concepto no puede exceder los 250 caracteres",
      }),
      foodTypes: Joi.array()
        .items(Joi.string().min(2).max(30).trim())
        .min(1)
        .messages({
          "array.base":
            "Las categorías de comida deben enviarse en formato de lista (arreglo)",
          "array.min":
            "Debes seleccionar al menos una categoría de comida (ej. Ensaladas, Sopas)",
          "string.min": "Cada categoría debe contener al menos 2 caracteres",
        }),
    })
    .min(1) // Obliga a enviar al menos un campo de texto si se invoca la ruta
    .messages({
      "object.min":
        "La petición debe contener al menos un campo básico (name, logoUrl, description o foodTypes) para actualizar",
      "object.base": "El cuerpo de la petición debe ser un objeto JSON válido",
    }),
});

const updateLoyaltyValidator = celebrate({
  body: Joi.object()
    .required()
    .keys({
      programType: Joi.string()
        .required()
        .valid("disabled", "wallet", "points")
        .messages({
          "any.required":
            "El tipo de programa de lealtad (programType) es obligatorio",
          "any.only":
            "El tipo de programa seleccionado no es válido (opciones: disabled, wallet, points)",
        }),

      walletSettings: Joi.object()
        .keys({
          cashbackPercentage: Joi.number().min(0).max(100).required().messages({
            "any.required":
              "El porcentaje de cashback es obligatorio en el esquema de monedero",
            "number.min": "El porcentaje de cashback no puede ser negativo",
            "number.max": "El porcentaje de cashback no puede exceder el 100%",
          }),
        })
        .when("programType", {
          is: "wallet",
          then: Joi.required(),
          otherwise: Joi.optional().allow(null),
        })
        .messages({
          "any.required":
            "La configuración del monedero (walletSettings) es obligatoria cuando el programa es tipo wallet",
        }),

      pointsSettings: Joi.object()
        .keys({
          pesosPerPoint: Joi.number().min(1).required().messages({
            "any.required":
              "La equivalencia en pesos por cada punto es obligatoria",
            "number.min":
              "El valor mínimo de pesos por punto debe ser de al menos $1 peso",
          }),
          pointsThreshold: Joi.number().min(1).required().messages({
            "any.required":
              "La meta límite de puntos para el canje es obligatoria",
            "number.min":
              "La meta límite de puntos debe ser de al menos 1 punto",
          }),
          rewardCouponAmount: Joi.number().min(0).required().messages({
            "any.required": "El valor del cupón de recompensa es obligatorio",
            "number.min": "El valor del cupón no puede ser negativo",
          }),
        })
        .when("programType", {
          is: "points",
          then: Joi.required(),
          otherwise: Joi.optional().allow(null),
        })
        .messages({
          "any.required":
            "La configuración de puntos (pointsSettings) es obligatoria cuando el programa es tipo points",
        }),
    })
    .messages({
      "object.base": "El cuerpo de la petición debe ser un objeto JSON válido",
    }),
});

const updatePromoValidator = celebrate({
  body: Joi.object()
    .required()
    .keys({
      isFirstPurchaseDiscountActive: Joi.boolean().required().messages({
        "any.required":
          "El estado de activación de la campaña (isFirstPurchaseDiscountActive) es obligatorio",
        "boolean.base":
          "El estado de activación debe ser un valor booleano (true o false)",
      }),
      firstPurchaseDiscount: Joi.number()
        .min(0)
        .max(100)
        .when("isFirstPurchaseDiscountActive", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow(0),
        })
        .messages({
          "any.required":
            "El valor del descuento es obligatorio cuando la campaña se encuentra activa",
          "number.min": "El descuento de cortesía no puede ser menor al 0%",
          "number.max": "El descuento de cortesía no puede exceder el 100%",
        }),
    })
    .messages({
      "object.base": "El cuerpo de la petición debe ser un objeto JSON válido",
    }),
});

const updateFiscalValidator = celebrate({
  body: Joi.object()
    .required()
    .keys({
      isInvoicingEnabled: Joi.boolean().required().messages({
        "any.required":
          "Debes indicar si la autofacturación en línea estará activa o inactiva (isInvoicingEnabled)",
        "boolean.base":
          "El campo isInvoicingEnabled debe ser un valor booleano (true o false)",
      }),
      rfc: Joi.string()
        .trim()
        .uppercase()
        .pattern(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/)
        .when("isInvoicingEnabled", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow(null, ""),
        })
        .messages({
          "any.required":
            "El RFC es obligatorio cuando la facturación está activa",
          "string.pattern.base":
            "El formato del RFC no es válido (debe ser de 12 o 13 caracteres)",
        }),
      businessName: Joi.string()
        .trim()
        .uppercase()
        .min(2)
        .max(150)
        .when("isInvoicingEnabled", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow(null, ""),
        })
        .messages({
          "any.required":
            "La razón social es obligatoria cuando la facturación está activa",
          "string.min": "La razón social debe contener al menos 2 caracteres",
          "string.max": "La razón social no puede exceder los 150 caracteres",
        }),
      taxRegime: Joi.string()
        .trim()
        .pattern(/^\d{3}$/)
        .when("isInvoicingEnabled", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow(null, ""),
        })
        .messages({
          "any.required":
            "El régimen fiscal es obligatorio cuando la facturación está activa",
          "string.pattern.base":
            "El régimen fiscal debe ser una clave SAT de 3 dígitos (ej. 601, 612, 626)",
        }),
      fiscalPostalCode: Joi.string()
        .trim()
        .pattern(/^\d{5}$/)
        .when("isInvoicingEnabled", {
          is: true,
          then: Joi.required(),
          otherwise: Joi.optional().allow(null, ""),
        })
        .messages({
          "any.required":
            "El código postal fiscal es obligatorio cuando la facturación está activa",
          "string.pattern.base":
            "El código postal fiscal debe contener exactamente 5 dígitos",
        }),
      invoiceSeries: Joi.string()
        .trim()
        .uppercase()
        .max(10)
        .optional()
        .allow(null, "")
        .messages({
          "string.max":
            "La serie de factura no puede exceder los 10 caracteres",
        }),
      ticketHeaderMessage: Joi.string()
        .trim()
        .max(200)
        .optional()
        .allow(null, "")
        .messages({
          "string.max":
            "El mensaje del ticket no puede exceder los 200 caracteres",
        }),
    })
    .messages({
      "object.base": "El cuerpo de la petición debe ser un objeto JSON válido",
    }),
});

const updatePaymentsValidator = celebrate({
  body: Joi.object()
    .keys({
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
        provider: Joi.string()
          .valid("none", "stripe", "mercadopago", "conekta", "openpay")
          .when("isEnabled", {
            is: true,
            then: Joi.valid(
              "stripe",
              "mercadopago",
              "conekta",
              "openpay",
            ).required(),
            otherwise: Joi.optional(),
          })
          .messages({
            "any.only":
              "Cuando el pago en línea está activo, debes elegir un proveedor válido (stripe, mercadopago, conekta u openpay)",
          }),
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
          })
          .messages({
            "any.required":
              "El nombre del banco es obligatorio cuando la transferencia está activa",
          }),
        accountHolder: Joi.string()
          .trim()
          .min(2)
          .max(100)
          .when("isEnabled", {
            is: true,
            then: Joi.required(),
            otherwise: Joi.optional().allow("", null),
          })
          .messages({
            "any.required":
              "El nombre del titular es obligatorio cuando la transferencia está activa",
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
            "any.required":
              "La cuenta CLABE es obligatoria cuando la transferencia está activa",
            "string.pattern.base":
              "La cuenta CLABE debe contener exactamente 18 dígitos numéricos",
          }),
        instructions: Joi.string().trim().max(250).allow("", null),
      }),
    })
    .min(1)
    .required()
    .messages({
      "object.min":
        "Debes enviar al menos un método de pago para actualizar la configuración",
      "object.base": "El cuerpo de la petición debe ser un objeto JSON válido",
    }),
});

module.exports = {
  createRestaurantValidator,
  updateBasicInfoValidator,
  updateLoyaltyValidator,
  updatePromoValidator,
  updateFiscalValidator,
  updatePaymentsValidator,
};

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

module.exports = {
  createRestaurantValidator,
  updateBasicInfoValidator,
  updateLoyaltyValidator,
  updatePromoValidator,
};

const mongoose = require("mongoose");

const scheduleSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0, // 0 = Domingo
      max: 6, // 6 = Sábado
    },
    openTime: {
      type: String,
      required: true,
      match: [
        /^([01]\d|2[0-3]):([0-5]\d)$/,
        "Formato de hora inválido (HH:mm)",
      ],
    },
    closeTime: {
      type: String,
      required: true,
      match: [
        /^([01]\d|2[0-3]):([0-5]\d)$/,
        "Formato de hora inválido (HH:mm)",
      ],
    },
    isClosed: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false },
);

const specialScheduleSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha inválido (YYYY-MM-DD)"],
    },
    reason: {
      type: String,
      trim: true,
      default: "Horario especial",
    },
    isClosed: {
      type: Boolean,
      default: false,
    },
    openTime: {
      type: String,
      match: [
        /^([01]\d|2[0-3]):([0-5]\d)$/,
        "Formato de hora inválido (HH:mm)",
      ],
      required: function isOpenTimeRequired() {
        return !this.isClosed;
      },
    },
    closeTime: {
      type: String,
      match: [
        /^([01]\d|2[0-3]):([0-5]\d)$/,
        "Formato de hora inválido (HH:mm)",
      ],
      required: function isCloseTimeRequired() {
        return !this.isClosed;
      },
    },
  },
  { _id: false },
);

const branchSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: [true, "El restaurante asociado es obligatorio"],
    },
    name: {
      type: String,
      required: [true, "El nombre de la sucursal es obligatorio"],
      trim: true,
      minlength: [2, "El nombre debe tener al menos 2 caracteres"],
      maxlength: [60, "El nombre no puede exceder los 60 caracteres"],
    },
    phone: {
      type: String,
      trim: true,
      required: [true, "El teléfono de la sucursal es obligatorio"],
    },
    address: {
      street: { type: String, required: [true, "La calle es obligatoria"] },
      exteriorNumber: {
        type: String,
        required: [true, "El número exterior es obligatorio"],
      },
      interiorNumber: { type: String, default: "" },
      crossStreets: {
        type: String,
        required: [true, "Las entrecalles son obligatorias"],
      },
      neighborhood: {
        type: String,
        required: [true, "La colonia es obligatoria"],
      },
      postalCode: {
        type: String,
        required: [true, "El código postal es obligatorio"],
      },
      references: { type: String, default: "" },
      coordinates: {
        lat: { type: Number },
        lng: { type: Number },
      },
    },
    openingHours: {
      type: [scheduleSchema],
      default: [],
    },
    specialHours: {
      type: [specialScheduleSchema],
      default: [],
    },
    deliverySettings: {
      isDeliveryAvailable: { type: Boolean, default: true },
      isPickupAvailable: { type: Boolean, default: true },
      isDeliveryPausedNow: { type: Boolean, default: false },
      deliveryHours: {
        type: [scheduleSchema],
        default: [], // Si está vacío, hereda openingHours
      },
      specialDeliveryHours: {
        type: [specialScheduleSchema],
        default: [],
      },
      deliveryProvider: {
        type: String,
        enum: ["in_house", "external_independent"],
        default: "in_house",
      },
      deliveryFee: { type: Number, default: 0, min: 0 },
      externalDeliveryNote: {
        type: String,
        trim: true,
        maxlength: [200, "La nota no puede exceder los 200 caracteres"],
        default: "",
      },
      minOrderAmount: { type: Number, default: 0, min: 0 },
      coverageType: {
        type: String,
        enum: ["radius", "polygon"],
        default: "radius",
      },
      deliveryRadiusKm: { type: Number, default: 5, min: 0 },
      deliveryZone: {
        type: {
          type: String,
          enum: ["Polygon"],
        },
        coordinates: {
          type: [[[Number]]], // GeoJSON: [ [ [lng, lat], ... ] ]
        },
      },
    },

    // SOBREESCRITURA OPCIONAL DE MÉTODOS DE PAGO POR SUCURSAL
    paymentOverride: {
      useCustomPaymentConfig: {
        type: Boolean,
        default: false,
      },
      cash: {
        isEnabled: { type: Boolean, default: true },
      },
      cardInBranch: {
        isEnabled: { type: Boolean, default: true },
      },
      cardOnDelivery: {
        isEnabled: { type: Boolean, default: false },
      },
      onlinePayment: {
        isEnabled: { type: Boolean, default: false },
      },
      bankTransfer: {
        isEnabled: { type: Boolean, default: false },
        bankName: { type: String, trim: true, default: "" },
        accountHolder: { type: String, trim: true, default: "" },
        clabe: {
          type: String,
          trim: true,
          match: [
            /^\d{18}$/,
            "La cuenta CLABE debe contener exactamente 18 dígitos",
          ],
        },
        instructions: { type: String, trim: true, maxlength: 250, default: "" },
      },
    },

    // SOBREESCRITURA FISCAL OPCIONAL (Para franquicias o series distintas por sucursal)
    fiscalOverride: {
      useCustomFiscalData: {
        type: Boolean,
        default: false, // Si es false, hereda fiscalData de Restaurant
      },
      expeditionPostalCode: {
        type: String, // LugarExpedicion en CFDI 4.0 (si difiere del CP de address)
        trim: true,
        match: [
          /^\d{5}$/,
          "El código postal de expedición debe tener 5 dígitos",
        ],
      },
      invoiceSeries: {
        type: String, // Ej: "CEN", "SUR"
        trim: true,
        uppercase: true,
      },
      rfc: {
        type: String,
        trim: true,
        uppercase: true,
        match: [
          /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/,
          "El formato del RFC no es válido",
        ],
      },
      businessName: {
        type: String,
        trim: true,
        uppercase: true,
      },
      taxRegime: {
        type: String,
        trim: true,
        match: [/^\d{3}$/, "El régimen fiscal debe ser una clave de 3 dígitos"],
      },
      fiscalPostalCode: {
        type: String,
        trim: true,
        match: [/^\d{5}$/, "El código postal fiscal debe tener 5 dígitos"],
      },
    },

    isOpenNow: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

// Evitar dos sucursales con el mismo nombre dentro del mismo restaurante
branchSchema.index({ restaurantId: 1, name: 1 }, { unique: true });

// Índice geoespacial para consultas de cobertura con $geoIntersects
branchSchema.index({ "deliverySettings.deliveryZone": "2dsphere" });

module.exports = mongoose.model("Branch", branchSchema);

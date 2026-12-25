const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const validator = require("validator");
const User = require("../models/user");
const BadRequestError = require("../errors/bad-request-err");
const ConflictError = require("../errors/conflict-err");
const UnauthorizedError = require("../errors/unauthorized-err");
const NotFoundError = require("../errors/not-found-err");
require("dotenv").config();
const { sendVerificationSms } = require("../services/smsService");
const { sendVerificationEmail } = require("../services/emailService");
const Branch = require("../models/branch");
const Restaurant = require("../models/restaurant");

const { NODE_ENV, JWT_SECRET } = process.env;

module.exports.getUsers = (req, res, next) => {
  User.find({})
    .then((users) => res.send({ data: users }))
    .catch((err) => next(err));
};

module.exports.getUserInfo = (req, res, next) => {
  const { _id } = req.user;

  User.findById(_id)
    .then((user) => res.send({ data: user }))
    .catch(() => {
      return next(
        new NotFoundError("No se encontró ningún usuario con ese ID"),
      );
    });
};

module.exports.createUser = (req, res, next) => {
  const { email, password, name, userType = "client", mobile } = req.body;

  if (userType === "restaurant") {
    return next(
      new BadRequestError(
        "Los usuarios de sucursal deben ser creados por un administrador",
      ),
    );
  }

  if (!password) {
    return next(new BadRequestError("El password es obligatorio"));
  }

  if (password.length < 8) {
    return next(
      new BadRequestError("El password debe tener al menos 8 caracteres"),
    );
  }

  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

  if (!passwordRegex.test(password)) {
    return next(
      new BadRequestError(
        "El password debe contener al menos una mayúscula, una minúscula, un número y un caracter especial",
      ),
    );
  }

  if (!mobile || !mobile.phone || !mobile.countryCode) {
    return next(
      new BadRequestError(
        "El número de celular y el código de país son obligatorios",
      ),
    );
  }

  const phoneOtp = crypto.randomInt(100000, 999999).toString();
  const tokenExpires = new Date(Date.now() + 10 * 60 * 1000);

  let emailOtp = null;

  if (userType === "admin") {
    if (!email) {
      return next(
        new BadRequestError(
          "El email es obligatorio para registrar un restaurante",
        ),
      );
    }
    emailOtp = crypto.randomInt(100000, 999999).toString();
  }

  bcrypt
    .hash(password, 10)
    .then((hash) => {
      const userPayload = {
        name,
        password: hash,
        userType,
        mobile: {
          countryCode: mobile.countryCode,
          phone: mobile.phone,
        },
        phoneVerificationToken: phoneOtp,
        phoneTokenExpires: tokenExpires,
        isPhoneVerified: false,
      };

      if (userType === "admin") {
        userPayload.email = email;
        userPayload.emailVerificationToken = emailOtp;
        userPayload.emailTokenExpires = tokenExpires;
        userPayload.isEmailVerified = false;
      }

      return User.create(userPayload);
    })
    .then((user) => {
      // Creamos un arreglo de promesas para disparar los envíos en paralelo
      const trackingPromises = [];

      // 1. Siempre disparamos el SMS (para cliente y admin)
      trackingPromises.push(
        sendVerificationSms(
          user.mobile.countryCode,
          user.mobile.phone,
          phoneOtp,
        ),
      );

      // 2. Si es admin, disparamos también el correo electrónico

      if (user.userType === "admin") {
        trackingPromises.push(sendVerificationEmail(user.email, emailOtp));
      }

      // Esperamos a que los servicios procesen (ya sea simulación o real)
      return Promise.all(trackingPromises).then(() => user);
    })
    .then((user) => {
      if (NODE_ENV !== "production") {
        return res.status(201).send({
          data: {
            email: user.email || null,
            name: user.name,
            userType: user.userType,
            mobile: user.mobile,
            phoneVerificationToken: user.phoneVerificationToken,
            emailVerificationToken: user.emailVerificationToken,
          },
          message:
            user.userType === "admin"
              ? "Registro inicial correcto. Revisa tu SMS y tu Correo para validar tu cuenta."
              : "Registro inicial correcto. Revisa tu SMS para validar tu cuenta.",
        });
      }

      return res.status(201).send({
        data: {
          email: user.email || null,
          name: user.name,
          userType: user.userType,
          mobile: user.mobile,
        },
        message:
          user.userType === "admin"
            ? "Registro inicial correcto. Revisa tu SMS y tu Correo para validar tu cuenta."
            : "Registro inicial correcto. Revisa tu SMS para validar tu cuenta.",
      });
    })
    .catch((err) => {
      if (err.name === "ValidationError") {
        const message = Object.values(err.errors)
          .map((error) => error.message)
          .join(", ");

        return next(new BadRequestError(message));
      }
      if (err.code === 11000 || err.cause?.code === 11000) {
        const conflictString = JSON.stringify(err.keyValue || "");
        let customMessage = "Este registro ya existe en el sistema.";

        if (conflictString.includes("phone")) {
          customMessage =
            "Este número de teléfono ya está registrado con otra cuenta.";
        } else if (conflictString.includes("email")) {
          customMessage =
            "Este correo electrónico ya está siendo usado por otro administrador.";
        }

        return next(new ConflictError(customMessage));
      }
      return next(err);
    });
};

module.exports.createCashier = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { name, username, password, branchId } = req.body;

  if (!name || !username || !password || !branchId) {
    return next(
      new BadRequestError(
        "Todos los campos (name, username, password, branchId) son obligatorios",
      ),
    );
  }

  if (password.length < 8) {
    return next(
      new BadRequestError(
        "El password del cajero debe tener al menos 8 caracteres",
      ),
    );
  }

  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

  if (!passwordRegex.test(password)) {
    return next(
      new BadRequestError(
        "El password debe contener al menos una mayúscula, una minúscula, un número y un caracter especial",
      ),
    );
  }

  let validatedBranchId;

  // 1. Buscar el restaurante activo del administrador autenticado
  Restaurant.findOne({ ownerId: adminId, isActive: true })
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }

      // 2. Validar que la sucursal exista, esté activa y pertenezca a SU restaurante
      return Branch.findOne({
        _id: branchId,
        restaurantId: restaurant._id,
        isActive: true,
      });
    })
    .then((branch) => {
      if (!branch) {
        throw new NotFoundError(
          "La sucursal indicada no existe, está inactiva o no pertenece a tu restaurante",
        );
      }

      validatedBranchId = branch._id;

      // 3. Verificar que el username no esté en uso
      return User.findOne({ username: username.trim().toLowerCase() });
    })
    .then((existingUser) => {
      if (existingUser) {
        throw new ConflictError(
          "Este nombre de usuario ya está asignado a otro cajero",
        );
      }
      return bcrypt.hash(password, 10);
    })
    .then((hashedPassword) => {
      const cashierPayload = {
        name: name.trim(),
        username: username.trim().toLowerCase(),
        password: hashedPassword,
        userType: "restaurant",
        branchId: validatedBranchId,
        isPhoneVerified: true,
        isEmailVerified: true,
      };

      return User.create(cashierPayload);
    })
    .then((newCashier) => {
      return res.status(201).send({
        status: "success",
        data: {
          id: newCashier._id,
          name: newCashier.name,
          username: newCashier.username,
          userType: newCashier.userType,
          branchId: newCashier.branchId,
        },
        message: `El cajero "${newCashier.name}" ha sido creado con éxito para la sucursal.`,
      });
    })
    .catch((err) => {
      if (err.code === 11000 || err.cause?.code === 11000) {
        return next(
          new ConflictError(
            "El nombre de usuario o credenciales ya se encuentran en uso.",
          ),
        );
      }
      return next(err);
    });
};

module.exports.verifyAcount = (req, res, next) => {
  const { loginIdentifier, otpCode } = req.body;

  if (!loginIdentifier || !otpCode) {
    return next(
      new BadRequestError("El identificador y el código OTP son obligatorios"),
    );
  }

  const query = {};
  const isNumeric = /^\d+$/.test(loginIdentifier);

  if (isNumeric) {
    query["mobile.phone"] = loginIdentifier;
  } else {
    query.email = loginIdentifier.toLowerCase();
  }

  User.findOne(query)
    .select(
      "+phoneVerificationToken +phoneTokenExpires +emailVerificationToken +emailTokenExpires",
    )
    .then((user) => {
      if (!user) {
        return next(new NotFoundError("Usuario no encontrado"));
      }

      const now = new Date();
      const updateFields = {};

      if (isNumeric) {
        if (user.isPhoneVerified) {
          return next(
            new BadRequestError(
              "Este número de teléfono ya ha sido verificado",
            ),
          );
        }
        if (user.phoneVerificationToken !== otpCode) {
          return next(new BadRequestError("El código SMS es incorrecto"));
        }
        if (now > user.phoneTokenExpires) {
          return next(
            new BadRequestError(
              "El código SMS ha expirado, solicita uno nuevo",
            ),
          );
        }

        updateFields.isPhoneVerified = true;
        updateFields.phoneVerificationToken = null;
      } else {
        if (user.isEmailVerified) {
          return next(
            new BadRequestError(
              "Este correo electrónico ya ha sido verificado",
            ),
          );
        }
        if (user.emailVerificationToken !== otpCode) {
          return next(new BadRequestError("El código de correo es incorrecto"));
        }
        if (now > user.emailTokenExpires) {
          return next(
            new BadRequestError(
              "El código de correo ha expirado, solicita uno nuevo",
            ),
          );
        }

        updateFields.isEmailVerified = true;
        updateFields.emailVerificationToken = null;
      }

      const willPhoneBeVerified = isNumeric ? true : user.isPhoneVerified;
      const willEmailBeVerified = !isNumeric ? true : user.isEmailVerified;

      let shouldSavePermanently = false;

      if (user.userType === "client" && willPhoneBeVerified) {
        shouldSavePermanently = true;
      } else if (
        user.userType === "admin" &&
        willPhoneBeVerified &&
        willEmailBeVerified
      ) {
        shouldSavePermanently = true;
      }

      const mongoUpdate = { $set: updateFields };

      if (!user.isActive && shouldSavePermanently) {
        updateFields.isActive = true;
      }

      if (shouldSavePermanently) {
        mongoUpdate.$unset = { expireAt: 1 };
      }

      return User.findByIdAndUpdate(user._id, mongoUpdate, {
        returnDocument: "after",
      }).then((updatedUser) => {
        let message = "Verificación parcial correcta.";
        let isFullyActive = false;

        if (updatedUser.userType === "client" && updatedUser.isPhoneVerified) {
          message =
            "¡Cuenta verificada con éxito! Tu registro ahora es permanente.";
          isFullyActive = true;
        } else if (updatedUser.userType === "admin") {
          if (updatedUser.isPhoneVerified && updatedUser.isEmailVerified) {
            message =
              "¡Cuenta verificada con éxito! Tu registro ahora es permanente.";
            isFullyActive = true;
          } else {
            message = isNumeric
              ? "Teléfono verificado. Aún falta verificar tu correo electrónico."
              : "Correo verificado. Aún falta verificar tu número de teléfono.";
          }
        }

        return res.status(200).send({
          data: {
            name: updatedUser.name,
            userType: updatedUser.userType,
            isPhoneVerified: updatedUser.isPhoneVerified,
            isEmailVerified: updatedUser.isEmailVerified,
            isFullyActive,
          },
          message,
        });
      });
    })
    .catch(next);
};

module.exports.login = (req, res, next) => {
  const { loginIdentifier, password } = req.body;

  if (!loginIdentifier || !password) {
    return next(
      new BadRequestError("El identificador y el password son obligatorios"),
    );
  }

  return User.findUserByCredentials(loginIdentifier, password)
    .then((user) => {
      if (!user.isActive) {
        const reactivatePhoneOtp = crypto.randomInt(100000, 999999).toString();
        const reactivateEmailOtp = crypto.randomInt(100000, 999999).toString();
        const tokenExpires = new Date(Date.now() + 10 * 60 * 1000); // Vence en 10 minutos

        // Inyectamos los tokens de verificación para abrir el candado
        let updateFields = {};

        if (user.userType === "client") {
          updateFields = {
            phoneVerificationToken: reactivatePhoneOtp,
            phoneTokenExpires: tokenExpires,
          };
        }

        if (user.userType === "admin") {
          updateFields = {
            phoneVerificationToken: reactivatePhoneOtp,
            phoneTokenExpires: tokenExpires,
            emailVerificationToken: reactivateEmailOtp,
            emailTokenExpires: tokenExpires,
          };
        }

        // Guardamos los tokens efímeros en el documento
        return User.findByIdAndUpdate(user._id, { $set: updateFields }).then(
          () => {
            const trackingPromises = [];

            // Despachamos por celular a clientes y administradores
            if (user.mobile && user.mobile.phone) {
              trackingPromises.push(
                sendVerificationSms(
                  user.mobile.countryCode,
                  user.mobile.phone,
                  reactivatePhoneOtp,
                ),
              );
            }

            // Despachamos por correo adicionalmente si es administrador
            if (user.userType === "admin" && user.email) {
              trackingPromises.push(
                sendVerificationEmail(user.email, reactivateEmailOtp),
              );
            }

            // Esperamos a que los servicios envíen las alertas (simulación o producción)
            return Promise.all(trackingPromises).then(() => {
              return res.status(200).send({
                status: "reactivation_pending",
                message:
                  user.userType === "admin"
                    ? "Tu cuenta está inhabilitada. Hemos enviado un código a tu celular y correo para reactivarla."
                    : "Tu cuenta está inhabilitada. Hemos enviado un código SMS a tu celular para reactivarla.",
              });
            });
          },
        );
      }
      if (user.userType === "client" && !user.isPhoneVerified) {
        return next(
          new UnauthorizedError(
            "Por favor, verifica tu número de teléfono celular para poder ingresar",
          ),
        );
      }
      if (user.userType === "admin") {
        if (!user.isPhoneVerified && !user.isEmailVerified) {
          return next(
            new UnauthorizedError(
              "Tu cuenta de administrador requiere verificar tu celular y tu correo electrónico",
            ),
          );
        }
        if (!user.isPhoneVerified) {
          return next(
            new UnauthorizedError(
              "Aún no has verificado tu número de teléfono celular",
            ),
          );
        }
        if (!user.isEmailVerified) {
          return next(
            new UnauthorizedError(
              "Aún no has verificado tu correo electrónico corporativo",
            ),
          );
        }
      }

      const token = jwt.sign(
        {
          _id: user._id.toString(),
          userType: user.userType,
          branchId: user.branchId || null,
        },
        NODE_ENV === "production" ? JWT_SECRET : "dev-secret",
        { expiresIn: "7d" },
      );
      return res.status(200).send({
        data: {
          name: user.name,
          userType: user.userType,
          email: user.email || null,
          mobile: user.mobile || null,
          username: user.username || null,
        },
        token,
        message: "Inicio de sesión exitoso. ¡Bienvenido!",
      });
    })
    .catch((err) => {
      if (err.message === "Verifique credenciales o contraseña") {
        return next(
          new UnauthorizedError(
            "El identificador o la contraseña son incorrectos",
          ),
        );
      }
      return next(err);
    });
};

module.exports.updateMyProfile = (req, res, next) => {
  const { _id: requesterId } = req.user;
  const { name } = req.body;

  if (!name || name.trim().length < 2) {
    return next(
      new BadRequestError("El nombre debe contener al menos dos caracteres"),
    );
  }

  User.findByIdAndUpdate(
    requesterId,
    { $set: { name: name.trim() } },
    { returnDocument: "after", runValidators: true },
  )
    .then((user) => {
      if (!user) {
        return next(
          new NotFoundError("No se encontró ningún usuario con ese ID"),
        );
      }

      return res.status(200).send({
        status: "success",
        data: {
          name: user.name,
          userType: user.userType,
          email: user.email || null,
          mobile: user.mobile || null,
          username: user.username || null,
        },
        message: "Perfil actualizado con éxito.",
      });
    })
    .catch((err) => {
      if (err.name === "ValidationError") {
        const message = Object.values(err.errors)
          .map((error) => error.message)
          .join(", ");
        return next(new BadRequestError(message));
      }
      return next(err);
    });
};

module.exports.disableUser = (req, res, next) => {
  const { _id: requesterId, userType: requesterRole } = req.user;
  const { userId: targetUserId } = req.params;

  const finalUserId = targetUserId || requesterId;

  User.findById(finalUserId)
    .then((user) => {
      if (!user) {
        return next(
          new NotFoundError("No se encontró ningún usuario con ese ID"),
        );
      }

      if (user.userType === "restaurant" && requesterRole !== "admin") {
        return next(
          new BadRequestError(
            "Acceso denegado: Solo un administrador puede inhabilitar al personal de sucursal",
          ),
        );
      }

      if (!targetUserId && user._id.toString() !== requesterId.toString()) {
        return next(
          new BadRequestError(
            "Acceso denegado: No puedes inhabilitar una cuenta ajena",
          ),
        );
      }

      const disableFields = { isActive: false, isPhoneVerified: false };

      if (user.userType === "admin") {
        disableFields.isEmailVerified = false;
      }

      return User.findByIdAndUpdate(
        user._id,
        { $set: disableFields },
        { returnDocument: "after" },
      );
    })
    .then((updatedUser) => {
      const isSelfDisable =
        updatedUser._id.toString() === requesterId.toString();

      return res.status(200).send({
        status: "success",
        message: isSelfDisable
          ? "Tu cuenta ha sido inhabilitada correctamente. Lamentamos que te vayas."
          : `El usuario operativo "${updatedUser.name}" ha sido inhabilitado por el administrador.`,
      });
    })
    .catch(next);
};

module.exports.forgotPassword = (req, res, next) => {
  const { loginIdentifier } = req.body;

  if (!loginIdentifier) {
    return next(
      new BadRequestError("El celular o correo electrónico es obligatorio"),
    );
  }

  const query = { isActive: true };
  const isNumeric = /^\d+$/.test(loginIdentifier);

  if (isNumeric) {
    query["mobile.phone"] = loginIdentifier;
  } else if (validator.isEmail(loginIdentifier)) {
    query.email = loginIdentifier.toLowerCase().trim();
  } else {
    return next(
      new BadRequestError(
        "Los usuarios de sucursal deben solicitar el restablecimiento directamente a su administrador",
      ),
    );
  }

  User.findOne(query).then((user) => {
    if (!user) {
      return next(
        new NotFoundError("No existe ninguna cuenta activa con esos datos"),
      );
    }

    const resetOtp = crypto.randomInt(100000, 999999).toString();
    const expires = new Date(Date.now() + 10 * 60 * 1000);

    let updateFields = {};

    if (user.userType === "client") {
      updateFields = {
        phoneVerificationToken: resetOtp,
        phoneTokenExpires: expires,
      };
    }

    if (user.userType === "admin") {
      updateFields = {
        phoneVerificationToken: resetOtp,
        phoneTokenExpires: expires,
        emailVerificationToken: resetOtp,
        emailTokenExpires: expires,
      };
    }

    return User.findByIdAndUpdate(user._id, { $set: updateFields })
      .then(() => {
        const trackingPromises = [];

        if (user.userType === "client" && user.mobile && user.mobile.phone) {
          trackingPromises.push(
            sendVerificationSms(
              user.mobile.countryCode,
              user.mobile.phone,
              resetOtp,
            ),
          );
        }

        if (user.userType === "admin" && user.email) {
          trackingPromises.push(sendVerificationEmail(user.email, resetOtp));
        }

        return Promise.all(trackingPromises);
      })
      .then(() => {
        return res.status(200).send({
          status: "success",
          message:
            user.userType === "admin"
              ? "Se ha enviado un email con un código de verificación de 6 dígitos para restablecer tu contraseña."
              : "Se ha enviado un menseaje con un código de verificación de 6 dígitos para restablecer tu contraseña.",
        });
      })
      .catch(next);
  });
};

module.exports.resetPassword = (req, res, next) => {
  const { loginIdentifier, otpCode, newPassword } = req.body;

  if (!loginIdentifier || !otpCode || !newPassword) {
    return next(
      new BadRequestError(
        "Todos los campos (loginIdentifier, otpCode, newPassword) son obligatorios",
      ),
    );
  }

  if (newPassword.length < 8) {
    return next(
      new BadRequestError("El password debe tener al menos 8 caracteres"),
    );
  }

  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
  if (!passwordRegex.test(newPassword)) {
    return next(
      new BadRequestError(
        "El password debe contener al menos una mayúscula, una minúscula, un número y un caracter especial",
      ),
    );
  }

  const query = { isActive: true };
  const isNumeric = /^\d+$/.test(loginIdentifier);

  if (isNumeric) {
    query["mobile.phone"] = loginIdentifier;
  } else {
    query.email = loginIdentifier.toLowerCase().trim();
  }

  User.findOne(query)
    .select(
      "+phoneVerificationToken +phoneTokenExpires +emailVerificationToken +emailTokenExpires",
    )
    .then((user) => {
      if (!user) {
        return next(new NotFoundError("Usuario no encontrado"));
      }

      const activeToken = isNumeric
        ? user.phoneVerificationToken
        : user.emailVerificationToken;
      const activeExpires = isNumeric
        ? user.phoneTokenExpires
        : user.emailTokenExpires;

      if (!activeToken || activeToken !== otpCode) {
        return next(
          new BadRequestError("El código de verificación es incorrecto"),
        );
      }

      if (new Date() > activeExpires) {
        return next(
          new BadRequestError(
            "El código de verificación ha expirado, solicita uno nuevo",
          ),
        );
      }

      return bcrypt.hash(newPassword, 10).then((hashedPassword) => {
        let updateFields = {};

        if (user.userType === "client") {
          updateFields = {
            password: hashedPassword,
            phoneVerificationToken: null,
            phoneTokenExpires: null,
          };
        }

        if (user.userType === "admin") {
          updateFields = {
            password: hashedPassword,
            emailVerificationToken: null,
            emailTokenExpires: null,
            phoneVerificationToken: null,
            phoneTokenExpires: null,
          };
        }

        return User.findByIdAndUpdate(user._id, { $set: updateFields });
      });
    })
    .then(() => {
      return res.status(200).send({
        status: "success",
        message:
          "Tu contraseña ha sido restablecida con éxito. Ya puedes iniciar sesión con tus nuevas credenciales.",
      });
    })
    .catch(next);
};

module.exports.resetCashierPassword = (req, res, next) => {
  const { _id: requesterId } = req.user; // Admin logueado
  const { userId: targetUserId } = req.params; // ID del cajero en la URL
  const { newPassword } = req.body;

  if (!newPassword || newPassword.length < 8) {
    return next(
      new BadRequestError(
        "La nueva contraseña es obligatoria y debe tener al menos 8 caracteres",
      ),
    );
  }

  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}\$/;
  if (!passwordRegex.test(newPassword)) {
    return next(
      new BadRequestError(
        "La contraseña no cumple con el formato de caracteres especiales requerido",
      ),
    );
  }

  User.findById(targetUserId)
    .then((cashier) => {
      if (!cashier) {
        return next(
          new NotFoundError("No se encontró ningún usuario con ese ID"),
        );
      }

      if (cashier.userType !== "restaurant") {
        return next(
          new BadRequestError(
            "Acceso denegado: Este endpoint es exclusivo para modificar personal de sucursal",
          ),
        );
      }

      return cashier
        .populate({
          path: "branchId",
          populate: { path: "restaurantId" },
        })
        .then((populatedCashier) => {
          const restaurantOwnerId =
            populatedCashier.branchId?.restaurantId?.ownerId;

          if (
            !restaurantOwnerId ||
            restaurantOwnerId.toString() !== requesterId.toString()
          ) {
            return next(
              new BadRequestError(
                "Acceso denegado: No tienes permisos sobre el personal de esta sucursal",
              ),
            );
          }

          return bcrypt.hash(newPassword, 10).then((hashedPassword) => {
            const updateFields = {
              password: hashedPassword,
            };

            return User.findByIdAndUpdate(cashier._id, { $set: updateFields });
          });
        });
    })
    .then((savedCashier) => {
      if (!savedCashier) return;
      return res.status(200).send({
        status: "success",
        message: `La contraseña del cajero "${savedCashier.name}" ha sido actualizada con éxito por el administrador.`,
      });
    })
    .catch(next);
};

module.exports.getMyCashiers = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { branchId } = req.query;

  Restaurant.findOne({ ownerId: adminId, isActive: true })
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }
      return Branch.find({
        restaurantId: restaurant._id,
        isActive: true,
      }).select("_id");
    })
    .then((branches) => {
      const branchIds = branches.map((b) => b._id);

      const filter = {
        userType: "restaurant",
        isActive: true,
        branchId: { $in: branchIds },
      };

      // Si mandan ?branchId=..., validamos que pertenezca a su restaurante
      if (
        branchId &&
        !branchIds.some((id) => String(id) === String(branchId))
      ) {
        throw new NotFoundError(
          "La sucursal solicitada no existe o no pertenece a tu restaurante",
        );
      }

      return User.find(filter)
        .select("name username branchId isActive createdAt")
        .populate("branchId", "name"); // Devuelve también el nombre de la sucursal
    })
    .then((cashiers) =>
      res.status(200).send({
        status: "success",
        data: cashiers,
      }),
    )
    .catch(next);
};

// PATCH /users/cashier/:userId
module.exports.updateCashier = (req, res, next) => {
  const { _id: adminId } = req.user;
  const { userId } = req.params;
  const { name, username, branchId } = req.body;

  let adminBranchIds = [];

  Restaurant.findOne({ ownerId: adminId, isActive: true })
    .then((restaurant) => {
      if (!restaurant) {
        throw new NotFoundError(
          "No se encontró ningún restaurante activo asociado a tu cuenta",
        );
      }
      return Branch.find({
        restaurantId: restaurant._id,
        isActive: true,
      }).select("_id");
    })
    .then((branches) => {
      adminBranchIds = branches.map((b) => String(b._id));

      // Si quieren mover al cajero de sucursal, validar que la nueva sucursal sea suya
      if (branchId && !adminBranchIds.includes(String(branchId))) {
        throw new NotFoundError(
          "La sucursal destino no existe o no pertenece a tu restaurante",
        );
      }

      const updateFields = {};
      if (name !== undefined) updateFields.name = name.trim();
      if (username !== undefined)
        updateFields.username = username.trim().toLowerCase();
      if (branchId !== undefined) updateFields.branchId = branchId;

      // Solo actualiza si el cajero pertenece actualmente a una sucursal de este admin
      return User.findOneAndUpdate(
        {
          _id: userId,
          userType: "restaurant",
          branchId: { $in: adminBranchIds },
          isActive: true,
        },
        { $set: updateFields },
        { returnDocument: "after", runValidators: true },
      ).select("name username branchId isActive");
    })
    .then((cashier) => {
      if (!cashier) {
        throw new NotFoundError(
          "No se encontró el cajero o no pertenece a tu restaurante",
        );
      }
      return res.status(200).send({
        status: "success",
        data: cashier,
        message: "La información del cajero se actualizó correctamente.",
      });
    })
    .catch((err) => {
      if (err.code === 11000 || err.cause?.code === 11000) {
        return next(
          new ConflictError("Ese nombre de usuario (username) ya está en uso."),
        );
      }
      return next(err);
    });
};

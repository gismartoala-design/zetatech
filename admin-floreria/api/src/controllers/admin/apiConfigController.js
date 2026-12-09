const crypto = require("crypto");
const { db: prisma } = require("../../lib/prisma");
const {configuredPaymentMethods,validateEnabledMethods}=require('../../utils/paymentMethods');

async function getCompanyForAdmin(adminId) {
  if (!adminId) return null;

  return prisma.company.findFirst({
    where: {
      users: {
        some: {
          id: adminId,
          role: "ADMIN",
          isActive: true,
        },
      },
    },
  });
}

function sanitizePaymentSettings(input) {
  const source = input && typeof input === "object" ? input : {};
  const parseAmount = (value) => {
    if (typeof value === "number") {
      return Number.isFinite(value) ? value : NaN;
    }

    if (typeof value !== "string") return NaN;

    const normalized = value
      .trim()
      .replace(/\$/g, "")
      .replace(/\s+/g, "")
      .replace(",", ".");

    if (!normalized) return NaN;

    const numericValue = Number(normalized);
    return Number.isFinite(numericValue) ? numericValue : NaN;
  };
  const getString = (key) => {
    const value = source[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const getSectorRates = (key) => {
    const value = source[key];
    if (!Array.isArray(value)) return [];

    return value
      .map((item) => {
        if (!item || typeof item !== "object") return null;

        const sector = typeof item.sector === "string" ? item.sector.trim() : "";
        const numericCost = parseAmount(item.cost);
        const cost = Number.isFinite(numericCost) ? numericCost : NaN;

        if (!sector || !Number.isFinite(cost) || cost < 0) return null;

        return {
          sector,
          cost: Number(cost.toFixed(2)),
        };
      })
      .filter(Boolean);
  };
  const getEnvironment = (key, fallback = "sandbox") => {
    const value = getString(key).toLowerCase();
    return value === "live" ? "live" : fallback;
  };

  return {
    enabledMethods: configuredPaymentMethods(source),
    assistedCheckoutEnabled: source.assistedCheckoutEnabled !== false,
    zelleInstructions: getString('zelleInstructions'),
    datafastEnvironment: getEnvironment("datafastEnvironment"),
    ...Object.fromEntries(["datafastEntityId", "datafastToken", "datafastMid", "datafastTid", "datafastPserv", "datafastRisk", "datafastVatRate", "datafastCertified"].map(key => [key, getString(key)])),
    paypalEnvironment: getEnvironment("paypalEnvironment"),
    paypalSandboxClientId: getString("paypalSandboxClientId"),
    paypalSandboxClientSecret: getString("paypalSandboxClientSecret"),
    paypalSandboxMerchantId: getString("paypalSandboxMerchantId"),
    paypalSandboxWebhookId: getString("paypalSandboxWebhookId"),
    paypalLiveClientId: getString("paypalLiveClientId"),
    paypalLiveClientSecret: getString("paypalLiveClientSecret"),
    paypalLiveMerchantId: getString("paypalLiveMerchantId"),
    paypalLiveWebhookId: getString("paypalLiveWebhookId"),
    payphoneEnvironment: getEnvironment("payphoneEnvironment"),
    payphoneSandboxStoreId: getString("payphoneSandboxStoreId"),
    payphoneSandboxToken: getString("payphoneSandboxToken"),
    payphoneSandboxWebhookToken: getString("payphoneSandboxWebhookToken"),
    payphoneLiveStoreId: getString("payphoneLiveStoreId"),
    payphoneLiveToken: getString("payphoneLiveToken"),
    payphoneLiveWebhookToken: getString("payphoneLiveWebhookToken"),
    transferInstructions: getString("transferInstructions"),
    shippingSectorRates: getSectorRates("shippingSectorRates"),
    ownerNotificationEmail: getString("ownerNotificationEmail"),
    ownerNotificationName: getString("ownerNotificationName"),
  };
}

function getActivePaypalCredentials(paymentSettings = {}) {
  const environment = paymentSettings.paypalEnvironment === "live" ? "live" : "sandbox";
  const prefix = environment === "live" ? "paypalLive" : "paypalSandbox";

  return {
    environment,
    clientId: paymentSettings[`${prefix}ClientId`] || "",
    clientSecret: paymentSettings[`${prefix}ClientSecret`] || "",
    merchantId: paymentSettings[`${prefix}MerchantId`] || "",
    webhookId: paymentSettings[`${prefix}WebhookId`] || "",
  };
}

async function requestPaypalAccessToken({ environment, clientId, clientSecret }) {
  const baseUrl = environment === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

  const response = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  const rawBody = await response.text();
  let data = {};
  try {
    data = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    data = { rawBody };
  }

  if (!response.ok || !data.access_token) {
    const message = data.error_description || data.message || data.error || "PayPal no aceptó las credenciales.";
    const error = new Error(message);
    error.statusCode = response.status;
    throw error;
  }

  return data;
}

/**
 * Generar nueva API Key para la empresa
 * POST /api/admin/company/api-key
 */
const generateApiKey = async (req, res) => {
  try {
    const { companyId } = req.body;
    
    // Verificar que la empresa existe y el usuario tiene acceso
    const company = await prisma.company.findFirst({
      where: {
        id: companyId,
        users: {
          some: {
            id: req.user.adminId // Del authMiddleware
          }
        }
      }
    });

    if (!company) {
      return res.status(404).json({
        error: "Empresa no encontrada",
        message: "No se encontró la empresa o no tienes acceso"
      });
    }

    // Generar nueva API Key
    const apiKey = 'ak_' + crypto.randomBytes(32).toString('hex');
    
    // Actualizar la empresa
    const updatedCompany = await prisma.company.update({
      where: { id: companyId },
      data: { 
        apiKey,
        updatedAt: new Date()
      },
      select: {
        id: true,
        name: true,
        apiKey: true,
        webhookSecret: true,
        allowedDomains: true
      }
    });

    res.json({
      success: true,
      message: "API Key generada exitosamente",
      data: updatedCompany
    });

  } catch (error) {
    console.error("Error generando API Key:", error);
    res.status(500).json({
      error: "Error interno del servidor",
      message: "Error al generar API Key"
    });
  }
};

/**
 * Generar nuevo Webhook Secret
 * POST /api/admin/company/webhook-secret
 */
const generateWebhookSecret = async (req, res) => {
  try {
    const { companyId } = req.body;
    
    const company = await prisma.company.findFirst({
      where: {
        id: companyId,
        users: {
          some: {
            id: req.user.adminId
          }
        }
      }
    });

    if (!company) {
      return res.status(404).json({
        error: "Empresa no encontrada",
        message: "No se encontró la empresa o no tienes acceso"
      });
    }

    // Generar nuevo webhook secret
    const webhookSecret = 'ws_' + crypto.randomBytes(32).toString('hex');
    
    const updatedCompany = await prisma.company.update({
      where: { id: companyId },
      data: { 
        webhookSecret,
        updatedAt: new Date()
      },
      select: {
        id: true,
        name: true,
        apiKey: true,
        webhookSecret: true,
        allowedDomains: true
      }
    });

    res.json({
      success: true,
      message: "Webhook Secret generado exitosamente",
      data: updatedCompany
    });

  } catch (error) {
    console.error("Error generando Webhook Secret:", error);
    res.status(500).json({
      error: "Error interno del servidor",
      message: "Error al generar Webhook Secret"
    });
  }
};

/**
 * Actualizar dominios permitidos
 * PUT /api/admin/company/allowed-domains
 */
const updateAllowedDomains = async (req, res) => {
  try {
    const { companyId, domains } = req.body;
    
    // Validar que domains sea un array
    if (!Array.isArray(domains)) {
      return res.status(400).json({
        error: "Formato inválido",
        message: "Los dominios deben ser un array de strings"
      });
    }

    const company = await prisma.company.findFirst({
      where: {
        id: companyId,
        users: {
          some: {
            id: req.user.adminId
          }
        }
      }
    });

    if (!company) {
      return res.status(404).json({
        error: "Empresa no encontrada",
        message: "No se encontró la empresa o no tienes acceso"
      });
    }

    const updatedCompany = await prisma.company.update({
      where: { id: companyId },
      data: { 
        allowedDomains: domains,
        updatedAt: new Date()
      },
      select: {
        id: true,
        name: true,
        apiKey: true,
        webhookSecret: true,
        allowedDomains: true
      }
    });

    res.json({
      success: true,
      message: "Dominios permitidos actualizados exitosamente",
      data: updatedCompany
    });

  } catch (error) {
    console.error("Error actualizando dominios:", error);
    res.status(500).json({
      error: "Error interno del servidor",
      message: "Error al actualizar dominios permitidos"
    });
  }
};

/**
 * Obtener configuración de API actual
 * GET /api/admin/company/:companyId/api-config
 */
const getApiConfig = async (req, res) => {
  try {
    const { companyId } = req.params;
    
    const company = await prisma.company.findFirst({
      where: {
        id: companyId,
        users: {
          some: {
            id: req.user.adminId
          }
        }
      },
      select: {
        id: true,
        name: true,
        apiKey: true,
        webhookSecret: true,
        allowedDomains: true,
        updatedAt: true
      }
    });

    if (!company) {
      return res.status(404).json({
        error: "Empresa no encontrada",
        message: "No se encontró la empresa o no tienes acceso"
      });
    }

    res.json({
      success: true,
      data: company
    });

  } catch (error) {
    console.error("Error obteniendo configuración de API:", error);
    res.status(500).json({
      error: "Error interno del servidor",
      message: "Error al obtener configuración de API"
    });
  }
};

/**
 * Obtener logs de API requests
 * GET /api/admin/company/:companyId/api-logs
 */
const getApiLogs = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { page = 1, limit = 50, days = 7 } = req.query;
    
    const company = await prisma.company.findFirst({
      where: {
        id: companyId,
        users: {
          some: {
            id: req.user.adminId
          }
        }
      }
    });

    if (!company) {
      return res.status(404).json({
        error: "Empresa no encontrada",
        message: "No se encontró la empresa o no tienes acceso"
      });
    }

    const skip = (page - 1) * limit;
    const daysAgo = new Date(Date.now() - (days * 24 * 60 * 60 * 1000));

    const [logs, total] = await Promise.all([
      prisma.apiRequest.findMany({
        where: {
          companyId: companyId,
          createdAt: {
            gte: daysAgo
          }
        },
        orderBy: {
          createdAt: 'desc'
        },
        skip: skip,
        take: parseInt(limit)
      }),
      prisma.apiRequest.count({
        where: {
          companyId: companyId,
          createdAt: {
            gte: daysAgo
          }
        }
      })
    ]);

    // Estadísticas rápidas
    const stats = await prisma.apiRequest.groupBy({
      by: ['statusCode'],
      where: {
        companyId: companyId,
        createdAt: {
          gte: daysAgo
        }
      },
      _count: true
    });

    res.json({
      success: true,
      data: {
        logs,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(total / limit)
        },
        stats: stats.reduce((acc, stat) => {
          acc[stat.statusCode] = stat._count;
          return acc;
        }, {})
      }
    });

  } catch (error) {
    console.error("Error obteniendo logs de API:", error);
    res.status(500).json({
      error: "Error interno del servidor",
      message: "Error al obtener logs de API"
    });
  }
};

const getPaymentSettings = async (req, res) => {
  try {
    const company = await getCompanyForAdmin(req.user?.adminId);

    if (!company) {
      return res.status(404).json({
        status: "error",
        message: "Empresa no encontrada para este usuario.",
      });
    }

    return res.json({
      status: "success",
      data: {
        companyId: company.id,
        companyName: company.name,
        settings: company.settings || {},
      },
    });
  } catch (error) {
    console.error("Error getting payment settings:", error);
    return res.status(500).json({
      status: "error",
      message: "Error al obtener la configuración de pagos.",
    });
  }
};

const updatePaymentSettings = async (req, res) => {
  try {
    const company = await getCompanyForAdmin(req.user?.adminId);

    if (!company) {
      return res.status(404).json({
        status: "error",
        message: "Empresa no encontrada para este usuario.",
      });
    }

    const currentSettings = company.settings && typeof company.settings === "object"
      ? company.settings
      : {};

    const { acceptOrders, ...paymentSettingsPayload } = req.body;
    if (paymentSettingsPayload.enabledMethods !== undefined) {
      validateEnabledMethods(paymentSettingsPayload.enabledMethods);
      paymentSettingsPayload.assistedCheckoutEnabled = paymentSettingsPayload.enabledMethods.includes('Coordinar con ventas');
    }
    const paymentSettings = sanitizePaymentSettings({...currentSettings.paymentSettings,...paymentSettingsPayload});
    const mergedSettings = {
      ...currentSettings,
      paymentSettings,
      acceptOrders:
        typeof acceptOrders === "boolean"
          ? acceptOrders
          : currentSettings.acceptOrders ?? true,
    };

    const saved = await prisma.company.updateMany({where:{id:company.id,updatedAt:company.updatedAt},data:{settings:mergedSettings}});
    if(!saved.count)return res.status(409).json({status:'error',message:'La configuración cambió en otra ventana. Recarga antes de guardar para conservar esos cambios.'});
    const updatedCompany=await prisma.company.findUnique({where:{id:company.id},select:{id:true,name:true,settings:true}});

    return res.json({
      status: "success",
      message: "Configuración de pagos actualizada.",
      data: {
        companyId: updatedCompany.id,
        companyName: updatedCompany.name,
        settings: updatedCompany.settings || {},
      },
    });
  } catch (error) {
    console.error("Error updating payment settings:", error);
    return res.status(error.statusCode || 500).json({
      status: "error",
      message: error.statusCode ? error.message : "Error al guardar la configuración de pagos.",
    });
  }
};

// El "precio antes/ahora" que se le muestra a quien no tiene una oferta real
// configurada depende de este %: se deja en manos del admin porque solo la
// tienda sabe cuánto margen aguanta el mercado en cada momento, no puede
// quedar fijo en el código.
const getDisplayDiscount = async (req, res) => {
  try {
    const company = await getCompanyForAdmin(req.user?.adminId);

    if (!company) {
      return res.status(404).json({
        status: "error",
        message: "Empresa no encontrada para este usuario.",
      });
    }

    const { FALLBACK_DISPLAY_DISCOUNT_PERCENT } = require("../../utils/productPricing");
    const stored = Number(company.settings?.storeDisplayDiscountPercent);

    return res.json({
      status: "success",
      data: {
        percent: Number.isFinite(stored) && stored > 0 && stored < 100 ? stored : FALLBACK_DISPLAY_DISCOUNT_PERCENT,
      },
    });
  } catch (error) {
    console.error("Error getting display discount:", error);
    return res.status(500).json({
      status: "error",
      message: "Error al obtener el % de descuento mostrado.",
    });
  }
};

const updateDisplayDiscount = async (req, res) => {
  try {
    const company = await getCompanyForAdmin(req.user?.adminId);

    if (!company) {
      return res.status(404).json({
        status: "error",
        message: "Empresa no encontrada para este usuario.",
      });
    }

    const percent = Number(req.body?.percent);
    if (!Number.isFinite(percent) || percent <= 0 || percent >= 100) {
      return res.status(400).json({
        status: "error",
        message: "El porcentaje debe ser un número entre 1 y 99.",
      });
    }

    const currentSettings = company.settings && typeof company.settings === "object" ? company.settings : {};
    const mergedSettings = { ...currentSettings, storeDisplayDiscountPercent: percent };

    await prisma.company.update({ where: { id: company.id }, data: { settings: mergedSettings } });

    return res.json({ status: "success", message: "Porcentaje actualizado.", data: { percent } });
  } catch (error) {
    console.error("Error updating display discount:", error);
    return res.status(500).json({
      status: "error",
      message: "Error al guardar el % de descuento mostrado.",
    });
  }
};

const testPaypalSettings = async (req, res) => {
  try {
    const company = await getCompanyForAdmin(req.user?.adminId);

    if (!company) {
      return res.status(404).json({
        status: "error",
        message: "Empresa no encontrada para este usuario.",
      });
    }

    const currentSettings = company.settings && typeof company.settings === "object"
      ? company.settings
      : {};
    const paymentSettings = currentSettings.paymentSettings || {};
    const credentials = getActivePaypalCredentials(paymentSettings);

    if (!credentials.clientId || !credentials.clientSecret) {
      return res.status(400).json({
        status: "error",
        message: `Completa Client ID y Client Secret de PayPal (${credentials.environment}).`,
      });
    }

    const tokenData = await requestPaypalAccessToken(credentials);

    return res.json({
      status: "success",
      message: `Credenciales PayPal ${credentials.environment} válidas.`,
      data: {
        environment: credentials.environment,
        merchantId: credentials.merchantId || null,
        webhookId: credentials.webhookId || null,
        tokenType: tokenData.token_type,
        expiresIn: tokenData.expires_in,
      },
    });
  } catch (error) {
    console.error("Error testing PayPal settings:", error);
    return res.status(error.statusCode || 500).json({
      status: "error",
      message: error.message || "No se pudieron validar las credenciales de PayPal.",
    });
  }
};

module.exports = {
  generateApiKey,
  generateWebhookSecret,
  updateAllowedDomains,
  getApiConfig,
  getApiLogs,
  getPaymentSettings,
  updatePaymentSettings,
  getDisplayDiscount,
  updateDisplayDiscount,
  testPaypalSettings,
};

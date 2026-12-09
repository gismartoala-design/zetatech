const express = require('express');
const {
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
} = require('../../controllers/admin/apiConfigController');

const router = express.Router();

// Generar nueva API Key
router.post('/api-key', generateApiKey);

// Generar nuevo Webhook Secret
router.post('/webhook-secret', generateWebhookSecret);

// Actualizar dominios permitidos
router.put('/allowed-domains', updateAllowedDomains);

// Configuración de pagos del admin autenticado
router.get('/payment-settings', getPaymentSettings);
router.put('/payment-settings', updatePaymentSettings);
router.post('/payment-settings/test-paypal', testPaypalSettings);

// % de descuento mostrado (precio "antes/ahora") cuando un producto no tiene
// una oferta real configurada.
router.get('/display-discount', getDisplayDiscount);
router.put('/display-discount', updateDisplayDiscount);

// Obtener configuración actual
router.get('/:companyId/api-config', getApiConfig);

// Obtener logs de API requests
router.get('/:companyId/api-logs', getApiLogs);

module.exports = router;

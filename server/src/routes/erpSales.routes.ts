import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireWorkspace } from '../middleware/rbac';
import { requireErpPermission } from '../services/erpPermission.service';
import {
  cancelSalesOrder,
  confirmSalesOrder,
  convertLeadToCustomer,
  convertQuotationToOrder,
  createAndProcessCustomerReturn,
  createLead,
  createSalesOrder,
  createSalesQuotation,
  dispatchSalesOrder,
  getCrmData,
  getCustomerReturns,
  getSalesDashboard,
  getSalesOrders,
  getSalesQuotations,
  invoiceSalesOrder,
} from '../controllers/erpSales.controller';

const router = Router();
router.use(authenticate, requireWorkspace('ERP'));

router.get('/dashboard', requireErpPermission('SALES', 'VIEW'), getSalesDashboard);
router.get('/crm', requireErpPermission('CRM', 'VIEW'), getCrmData);
router.post('/leads', requireErpPermission('CRM', 'CREATE'), createLead);
router.post('/leads/:id/convert', requireErpPermission('CRM', 'EDIT'), convertLeadToCustomer);

router.get('/quotations', requireErpPermission('SALES', 'VIEW'), getSalesQuotations);
router.post('/quotations', requireErpPermission('SALES', 'CREATE'), createSalesQuotation);
router.post('/quotations/:id/convert', requireErpPermission('SALES', 'CREATE'), convertQuotationToOrder);

router.get('/orders', requireErpPermission('SALES', 'VIEW'), getSalesOrders);
router.post('/orders', requireErpPermission('SALES', 'CREATE'), createSalesOrder);
router.post('/orders/:id/confirm', requireErpPermission('SALES', 'APPROVE'), confirmSalesOrder);
router.post('/orders/:id/cancel', requireErpPermission('SALES', 'EDIT'), cancelSalesOrder);
router.post('/orders/:id/dispatch', requireErpPermission('SALES', 'POST'), dispatchSalesOrder);
router.post('/orders/:id/invoice', requireErpPermission('SALES', 'POST'), invoiceSalesOrder);

router.get('/returns', requireErpPermission('SALES', 'VIEW'), getCustomerReturns);
router.post('/returns', requireErpPermission('SALES', 'CREATE'), createAndProcessCustomerReturn);

export default router;

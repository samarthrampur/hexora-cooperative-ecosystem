import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireWorkspace } from '../middleware/rbac';
import { requireErpPermission } from '../services/erpPermission.service';
import {
  completeQualityInspection,
  createGoodsReceipt,
  createPurchaseOrder,
  createRequisition,
  createRfq,
  createSupplierProduct,
  createSupplierReturn,
  getGoodsReceipts,
  getInvoiceMatches,
  getProcurementDashboard,
  getPurchaseOrders,
  getRequisitions,
  getRfqs,
  getSupplierCatalogue,
  getSupplierReturns,
  issuePurchaseOrder,
  matchAndPostSupplierInvoice,
  recordSupplierQuotation,
  reviewRequisition,
  selectSupplierQuotation,
} from '../controllers/erpProcurement.controller';

const router = Router();
router.use(authenticate, requireWorkspace('ERP'));

router.get('/dashboard', requireErpPermission('PROCUREMENT', 'VIEW'), getProcurementDashboard);
router.get('/suppliers', requireErpPermission('PROCUREMENT', 'VIEW'), getSupplierCatalogue);
router.post('/supplier-products', requireErpPermission('PROCUREMENT', 'CREATE'), createSupplierProduct);

router.get('/requisitions', requireErpPermission('PROCUREMENT', 'VIEW'), getRequisitions);
router.post('/requisitions', requireErpPermission('PROCUREMENT', 'CREATE'), createRequisition);
router.post('/requisitions/:id/review', requireErpPermission('PROCUREMENT', 'APPROVE'), reviewRequisition);

router.get('/rfqs', requireErpPermission('PROCUREMENT', 'VIEW'), getRfqs);
router.post('/rfqs', requireErpPermission('PROCUREMENT', 'CREATE'), createRfq);
router.post('/rfqs/:rfqId/quotations', requireErpPermission('PROCUREMENT', 'CREATE'), recordSupplierQuotation);
router.post('/quotations/:id/select', requireErpPermission('PROCUREMENT', 'APPROVE'), selectSupplierQuotation);

router.get('/purchase-orders', requireErpPermission('PROCUREMENT', 'VIEW'), getPurchaseOrders);
router.post('/purchase-orders', requireErpPermission('PROCUREMENT', 'CREATE'), createPurchaseOrder);
router.post('/purchase-orders/:id/issue', requireErpPermission('PROCUREMENT', 'APPROVE'), issuePurchaseOrder);

router.get('/goods-receipts', requireErpPermission('PROCUREMENT', 'VIEW'), getGoodsReceipts);
router.post('/goods-receipts', requireErpPermission('PROCUREMENT', 'CREATE'), createGoodsReceipt);
router.post('/inspections/:id/complete', requireErpPermission('PROCUREMENT', 'APPROVE'), completeQualityInspection);

router.get('/invoice-matches', requireErpPermission('PROCUREMENT', 'VIEW'), getInvoiceMatches);
router.post('/invoice-matches', requireErpPermission('PROCUREMENT', 'POST'), matchAndPostSupplierInvoice);

router.get('/returns', requireErpPermission('PROCUREMENT', 'VIEW'), getSupplierReturns);
router.post('/returns', requireErpPermission('PROCUREMENT', 'CREATE'), createSupplierReturn);

export default router;

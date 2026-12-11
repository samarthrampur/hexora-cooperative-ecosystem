import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireWorkspace } from '../middleware/rbac';
import { requireErpPermission } from '../services/erpPermission.service';
import {
  advanceTransfer,
  createCategory,
  createProduct,
  createReservation,
  createStockCount,
  createTransfer,
  createUom,
  createWarehouse,
  getBatches,
  getCategories,
  getInventoryBalances,
  getInventoryDashboard,
  getInventoryMovements,
  getProducts,
  getReservations,
  getStockCounts,
  getTransfers,
  getUoms,
  getWarehouses,
  initializeDefaultUoms,
  recordStockMovement,
  releaseReservation,
  reviewStockCount,
  updateBatchStatus,
} from '../controllers/erpInventory.controller';

const router = Router();
router.use(authenticate, requireWorkspace('ERP'));

// Dashboard
router.get('/dashboard', requireErpPermission('INVENTORY', 'VIEW'), getInventoryDashboard);

// Categories & Units of Measure
router.get('/categories', requireErpPermission('INVENTORY', 'VIEW'), getCategories);
router.post('/categories', requireErpPermission('INVENTORY', 'CREATE'), createCategory);
router.get('/uoms', requireErpPermission('INVENTORY', 'VIEW'), getUoms);
router.post('/uoms/initialize', requireErpPermission('INVENTORY', 'CONFIGURE'), initializeDefaultUoms);
router.post('/uoms', requireErpPermission('INVENTORY', 'CREATE'), createUom);

// Products & Warehouses
router.get('/products', requireErpPermission('INVENTORY', 'VIEW'), getProducts);
router.post('/products', requireErpPermission('INVENTORY', 'CREATE'), createProduct);
router.get('/warehouses', requireErpPermission('INVENTORY', 'VIEW'), getWarehouses);
router.post('/warehouses', requireErpPermission('INVENTORY', 'CREATE'), createWarehouse);

// Balances & Movements
router.get('/balances', requireErpPermission('INVENTORY', 'VIEW'), getInventoryBalances);
router.get('/movements', requireErpPermission('INVENTORY', 'VIEW'), getInventoryMovements);
router.post('/movements', requireErpPermission('INVENTORY', 'POST'), recordStockMovement);

// Reservations
router.get('/reservations', requireErpPermission('INVENTORY', 'VIEW'), getReservations);
router.post('/reservations', requireErpPermission('INVENTORY', 'CREATE'), createReservation);
router.post('/reservations/:id/release', requireErpPermission('INVENTORY', 'EDIT'), releaseReservation);

// Transfers
router.get('/transfers', requireErpPermission('INVENTORY', 'VIEW'), getTransfers);
router.post('/transfers', requireErpPermission('INVENTORY', 'CREATE'), createTransfer);
router.post('/transfers/:id/advance', requireErpPermission('INVENTORY', 'APPROVE'), advanceTransfer);

// Stock Count & Reconciliation
router.get('/counts', requireErpPermission('INVENTORY', 'VIEW'), getStockCounts);
router.post('/counts', requireErpPermission('INVENTORY', 'CREATE'), createStockCount);
router.post('/counts/:id/review', requireErpPermission('INVENTORY', 'APPROVE'), reviewStockCount);

// Batches & Quarantine
router.get('/batches', requireErpPermission('INVENTORY', 'VIEW'), getBatches);
router.patch('/batches/:id/status', requireErpPermission('INVENTORY', 'EDIT'), updateBatchStatus);

export default router;

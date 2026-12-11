import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireWorkspace } from '../middleware/rbac';
import { requireErpPermission } from '../services/erpPermission.service';
import {
  addShipmentTrackingOrPod,
  convertReplenishmentToPr,
  createShipment,
  createStorageLocation,
  createTransporter,
  generateDemandForecast,
  getControlTower,
  getLogisticsData,
  getPlanningData,
  getStorageLocations,
  runReplenishmentPlanning,
} from '../controllers/erpSupplyChain.controller';

const router = Router();
router.use(authenticate, requireWorkspace('ERP'));

router.get('/control-tower', requireErpPermission('SUPPLY_CHAIN', 'VIEW'), getControlTower);
router.get('/planning', requireErpPermission('SUPPLY_CHAIN', 'VIEW'), getPlanningData);
router.post('/forecasts', requireErpPermission('SUPPLY_CHAIN', 'CREATE'), generateDemandForecast);
router.post('/replenishment/run', requireErpPermission('SUPPLY_CHAIN', 'CREATE'), runReplenishmentPlanning);
router.post('/replenishment/:id/convert-pr', requireErpPermission('PROCUREMENT', 'CREATE'), convertReplenishmentToPr);

router.get('/warehouse-locations', requireErpPermission('WAREHOUSE', 'VIEW'), getStorageLocations);
router.post('/warehouse-locations', requireErpPermission('WAREHOUSE', 'CREATE'), createStorageLocation);

router.get('/logistics', requireErpPermission('LOGISTICS', 'VIEW'), getLogisticsData);
router.post('/transporters', requireErpPermission('LOGISTICS', 'CREATE'), createTransporter);
router.post('/shipments', requireErpPermission('LOGISTICS', 'CREATE'), createShipment);
router.post('/shipments/:id/events', requireErpPermission('LOGISTICS', 'EDIT'), addShipmentTrackingOrPod);

export default router;

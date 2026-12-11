import React from 'react';
import { useTranslation } from 'react-i18next';
import { ModulePlaceholder } from '../../components/erp/ModulePlaceholder';
import {
  Truck,
  ShoppingCart,
  Boxes,
  DollarSign,
  Users,
  Factory,
  Wrench,
  BarChart3,
  Briefcase,
} from 'lucide-react';

type PlannedModuleKey =
  | 'supply-chain'
  | 'procurement'
  | 'inventory'
  | 'logistics'
  | 'finance-gl'
  | 'hr-payroll'
  | 'sales-crm'
  | 'manufacturing'
  | 'assets-projects'
  | 'bi-reports';

export const PlannedModulePage: React.FC<{ moduleKey: PlannedModuleKey }> = ({ moduleKey }) => {
  const { t } = useTranslation('erp');

  const config: Record<
    PlannedModuleKey,
    { title: string; wave: string; dependencies: string[]; icon: any }
  > = {
    'supply-chain': {
      title: t('nav.supplyChainHub'),
      wave: 'Wave 3',
      dependencies: ['Demand Planning', 'Procurement', 'Inventory', 'Warehouses', 'Logistics'],
      icon: Truck,
    },
    procurement: {
      title: t('nav.procurement'),
      wave: 'Wave 3',
      dependencies: ['Supplier Master', 'Requisitions & RFQ', 'Purchase Orders', 'GRN & 3-Way Match'],
      icon: ShoppingCart,
    },
    inventory: {
      title: t('nav.inventory'),
      wave: 'Wave 2',
      dependencies: ['Product Master', 'Multi-Warehouse & Bins', 'Stock Reservations', 'FIFO / Weighted Valuation'],
      icon: Boxes,
    },
    logistics: {
      title: t('nav.logistics'),
      wave: 'Wave 3',
      dependencies: ['Transporters & Vehicles', 'Shipments & POD', 'Returns & Reverse Logistics'],
      icon: Truck,
    },
    'finance-gl': {
      title: t('nav.financeGl'),
      wave: 'Wave 2',
      dependencies: ['Chart of Accounts', 'Double-Entry GL', 'AP / AR', 'Fiscal Periods & Financial Statements'],
      icon: DollarSign,
    },
    'hr-payroll': {
      title: t('nav.hrPayroll'),
      wave: 'Wave 4',
      dependencies: ['Employee Master', 'Leave & Shifts', 'Payroll Posting', 'LMS Training Sync'],
      icon: Users,
    },
    'sales-crm': {
      title: t('nav.salesCrm'),
      wave: 'Wave 3',
      dependencies: ['Customer Master', 'Quotations & Sales Orders', 'Invoicing & Support Tickets'],
      icon: Briefcase,
    },
    manufacturing: {
      title: t('nav.manufacturing'),
      wave: 'Wave 4',
      dependencies: ['Bills of Materials', 'MRP Explosion', 'Production Orders', 'Quality & NCR'],
      icon: Factory,
    },
    'assets-projects': {
      title: t('nav.assetsProjects'),
      wave: 'Wave 5',
      dependencies: ['Asset Register & Depreciation', 'Preventive Maintenance', 'Projects & Budgets'],
      icon: Wrench,
    },
    'bi-reports': {
      title: t('nav.biReports'),
      wave: 'Wave 5',
      dependencies: ['Finance & SCM KPIs', 'Custom Date/Branch Filters', 'CSV / Printable Exports'],
      icon: BarChart3,
    },
  };

  const current = config[moduleKey];
  return (
    <ModulePlaceholder
      title={current.title}
      wave={current.wave}
      dependencies={current.dependencies}
      icon={current.icon}
    />
  );
};

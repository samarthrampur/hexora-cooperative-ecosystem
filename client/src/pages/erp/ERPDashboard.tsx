import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { AdminERPView } from './AdminERPView';
import { MemberERPView } from './MemberERPView';

export const ERPDashboard: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('COOPERATIVE_ADMIN') || hasRole('SUPER_ADMIN');

  return isAdmin ? <AdminERPView /> : <MemberERPView />;
};

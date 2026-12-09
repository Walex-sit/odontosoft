import { UserRole } from '../components/RequireAuth';

export function hasPermission(userRole: string | undefined | null, allowedRoles: UserRole[]): boolean {
  if (!userRole) return false;
  const isUserAdmin = userRole === 'admin' || userRole === 'admin_clinica';
  const allowsAdmin = allowedRoles.includes('admin') || allowedRoles.includes('admin_clinica');
  if (isUserAdmin && allowsAdmin) return true;
  return allowedRoles.includes(userRole as UserRole);
}

export function isAdminRole(userRole: string | undefined | null): boolean {
  return userRole === 'admin' || userRole === 'admin_clinica';
}

export interface ToolsVisibility {
  canSeeTools: boolean;
  canSeeMedicalDocs: boolean;
  canSeeProntuarios: boolean;
  canSeeFinancialGroup: boolean;
}

const ROLES_WITH_TOOLS: UserRole[] = ['admin', 'admin_clinica', 'dentista', 'recepcao', 'financeiro'];
const ROLES_MEDICAL_DOCS: UserRole[] = ['admin', 'admin_clinica', 'dentista'];
const ROLES_PRONTUARIOS: UserRole[] = ['super_admin', 'admin', 'admin_clinica', 'dentista'];
const ROLES_FINANCIAL_MODULES: UserRole[] = ['super_admin', 'admin', 'admin_clinica', 'financeiro'];

/**
 * Centraliza a visibilidade do menu Ferramentas e seus grupos (desktop e mobile),
 * garantindo que super_admin em contexto de clínica ativa tenha acesso às ferramentas da clínica.
 */
export function getToolsVisibility(
  userRole: string | undefined | null,
  isSuperAdminContext: boolean
): ToolsVisibility {
  const isSuperInClinic = userRole === 'super_admin' && isSuperAdminContext;
  return {
    canSeeTools: isSuperInClinic || hasPermission(userRole, ROLES_WITH_TOOLS),
    canSeeMedicalDocs: isSuperInClinic || hasPermission(userRole, ROLES_MEDICAL_DOCS),
    canSeeProntuarios: isSuperInClinic || hasPermission(userRole, ROLES_PRONTUARIOS),
    canSeeFinancialGroup: isSuperInClinic || hasPermission(userRole, ROLES_FINANCIAL_MODULES),
  };
}
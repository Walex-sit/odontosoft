import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ROUTE_PERMISSIONS } from '@/app/lib/rbac-client';
import { resolveClinicPlan } from '@/app/lib/plans';

// Mocks para BottomNav
const mockUseAuth = vi.fn();
const mockUseClinica = vi.fn();
const mockUsePathname = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
}));

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) =>
    React.createElement('a', { href, ...props }, children),
}));

vi.mock('@/app/components/RequireAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/app/contexts/ClinicaContext', () => ({
  useClinica: () => mockUseClinica(),
}));

import { BottomNav } from '@/app/(dashboard)/BottomNav';

describe('Auditoria — Regressões RBAC, Planos e BottomNav', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUsePathname.mockReturnValue('/overview');
  });

  describe('Permissão /performance em rbac-client.ts', () => {
    it('admin tem acesso à rota /performance', () => {
      expect(ROUTE_PERMISSIONS.admin).toContain('/performance');
    });

    it('admin_clinica tem acesso à rota /performance', () => {
      expect(ROUTE_PERMISSIONS.admin_clinica).toContain('/performance');
    });

    it('dentista e recepcao não têm acesso à rota /performance', () => {
      expect(ROUTE_PERMISSIONS.dentista).not.toContain('/performance');
      expect(ROUTE_PERMISSIONS.recepcao).not.toContain('/performance');
    });
  });

  describe('resolveClinicPlan — limitePacientes', () => {
    it('retorna limitePacientes = 100 para trial', () => {
      const plan = resolveClinicPlan('trial');
      expect(plan.id).toBe('trial');
      expect(plan.limitePacientes).toBe(100);
    });

    it('retorna limitePacientes = 500 para basico / essencial', () => {
      expect(resolveClinicPlan('basico').limitePacientes).toBe(500);
      expect(resolveClinicPlan('essencial').limitePacientes).toBe(500);
    });

    it('retorna limitePacientes = null (ilimitado) para premium', () => {
      const plan = resolveClinicPlan('premium');
      expect(plan.id).toBe('premium');
      expect(plan.limitePacientes).toBeNull();
    });
  });

  describe('BottomNav — visibilidade por perfil e contexto', () => {
    it('super_admin fora do contexto de clínica vê navegação global', () => {
      mockUseAuth.mockReturnValue({ profile: { role: 'super_admin' } });
      mockUseClinica.mockReturnValue({ isSuperAdminContext: false });
      mockUsePathname.mockReturnValue('/admin');

      const html = renderToStaticMarkup(React.createElement(BottomNav));

      expect(html).toContain('Geral');
      expect(html).toContain('Clínicas');
      expect(html).toContain('Usuários');
      expect(html).toContain('Assinaturas');
      expect(html).not.toContain('Agenda');
    });

    it('super_admin dentro de uma clínica selecionada vê Dashboard, Agenda, Pacientes, Finanças e Global', () => {
      mockUseAuth.mockReturnValue({ profile: { role: 'super_admin' } });
      mockUseClinica.mockReturnValue({ isSuperAdminContext: true });

      const html = renderToStaticMarkup(React.createElement(BottomNav));

      expect(html).toContain('Dashboard');
      expect(html).toContain('Agenda');
      expect(html).toContain('Pacientes');
      expect(html).toContain('Finanças');
      expect(html).toContain('Global');
    });

    it('admin_clinica vê Início, Agenda, Pacientes e Finanças', () => {
      mockUseAuth.mockReturnValue({ profile: { role: 'admin_clinica' } });
      mockUseClinica.mockReturnValue({ isSuperAdminContext: false });

      const html = renderToStaticMarkup(React.createElement(BottomNav));

      expect(html).toContain('Início');
      expect(html).toContain('Agenda');
      expect(html).toContain('Pacientes');
      expect(html).toContain('Finanças');
    });

    it('dentista e recepcao vêem Início, Agenda e Pacientes, mas não Finanças', () => {
      mockUseClinica.mockReturnValue({ isSuperAdminContext: false });

      for (const role of ['dentista', 'recepcao'] as const) {
        mockUseAuth.mockReturnValue({ profile: { role } });
        const html = renderToStaticMarkup(React.createElement(BottomNav));
        expect(html).toContain('Início');
        expect(html).toContain('Agenda');
        expect(html).toContain('Pacientes');
        expect(html).not.toContain('Finanças');
      }
    });

    it('financeiro vê Início e Finanças, mas não Agenda nem Pacientes', () => {
      mockUseAuth.mockReturnValue({ profile: { role: 'financeiro' } });
      mockUseClinica.mockReturnValue({ isSuperAdminContext: false });

      const html = renderToStaticMarkup(React.createElement(BottomNav));

      expect(html).toContain('Início');
      expect(html).toContain('Finanças');
      expect(html).not.toContain('Agenda');
      expect(html).not.toContain('Pacientes');
    });
  });
});

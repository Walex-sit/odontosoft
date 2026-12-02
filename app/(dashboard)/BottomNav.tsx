'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  CalendarDays,
  Users,
  CircleDollarSign,
  Building2,
  CreditCard,
  ShieldCheck,
} from 'lucide-react';
import { useAuth, UserRole } from '../components/RequireAuth';
import { hasPermission } from '../lib/permissions';

interface BottomNavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  allowedRoles?: UserRole[];
}

export function BottomNav() {
  const pathname = usePathname();
  const { profile } = useAuth();

  const isSuper = profile?.role === 'super_admin';
  const isInGlobalAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  let visibleItems: BottomNavItem[] = [];

  if (isSuper) {
    if (isInGlobalAdminRoute) {
      visibleItems = [
        { name: 'Geral',       href: '/admin',             icon: ShieldCheck },
        { name: 'Clínicas',    href: '/admin/clinicas',    icon: Building2 },
        { name: 'Usuários',    href: '/admin/usuarios',    icon: Users },
        { name: 'Assinaturas', href: '/admin/assinaturas', icon: CreditCard },
      ];
    } else {
      visibleItems = [
        { name: 'Dashboard', href: '/overview',   icon: Home },
        { name: 'Agenda',    href: '/agenda',     icon: CalendarDays },
        { name: 'Pacientes', href: '/pacientes',  icon: Users },
        { name: 'Global',    href: '/admin',      icon: ShieldCheck },
      ];
    }
  } else {
    const navItems: BottomNavItem[] = [
      { name: 'Início',    href: '/overview',   icon: Home },
      { name: 'Agenda',    href: '/agenda',     icon: CalendarDays,     allowedRoles: ['admin', 'admin_clinica', 'dentista', 'recepcao'] },
      { name: 'Pacientes', href: '/pacientes',  icon: Users,            allowedRoles: ['admin', 'admin_clinica', 'dentista', 'recepcao'] },
      { name: 'Finanças',  href: '/financeiro', icon: CircleDollarSign, allowedRoles: ['admin', 'admin_clinica', 'financeiro'] },
    ];

    visibleItems = navItems.filter(
      (item) => !item.allowedRoles || hasPermission(profile?.role, item.allowedRoles)
    );
  }

  return (
    <nav
      aria-label="Navegação inferior"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="flex justify-around items-center h-16 px-2">
        {visibleItems.map((item) => {
          const isActive =
            item.href === '/admin'
              ? pathname === '/admin'
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors ${
                isActive
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5px]' : 'stroke-2'}`} />
              <span className="text-[10px] font-medium">{item.name}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

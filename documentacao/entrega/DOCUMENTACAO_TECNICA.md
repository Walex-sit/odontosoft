# Documentação Técnica — OdontoSoft

Este documento descreve a arquitetura, tecnologias, modelo de segurança e estrutura verificados no código-fonte e nos relatórios técnicos do projeto **OdontoSoft**.

---

## 1. Arquitetura Geral do Projeto

O OdontoSoft é uma aplicação web **SaaS Multi-Tenant** para gestão odontológica, construída com **Next.js (App Router)**, **React**, **TypeScript** e **Tailwind CSS**, utilizando **Supabase** (Auth, PostgreSQL, Row Level Security e Storage) como backend.

- **Isolamento Multi-Tenant:** Cada clínica possui um identificador único (`clinica_id`), utilizado em todas as tabelas operacionais e políticas de RLS para isolar os dados entre clínicas.
- **Guarda de Rotas e Trial (`proxy.ts`):** Intercepta requisições às rotas do dashboard para validar sessão e status de assinatura/trial, redirecionando tenants expirados para `/trial-expirado` e mantendo rotas isentas (como `/establishment/subscription` e `/trial-expirado`) acessíveis sem loops.

---

## 2. Stack Tecnológica

Conforme `package.json`:
- **Framework:** `next` `16.2.4` (App Router)
- **Biblioteca UI:** `react` `19.2.4` e `react-dom` `19.2.4`
- **Linguagem:** `typescript` `^5`
- **Estilização:** `tailwindcss` `^4` e `@tailwindcss/postcss` `^4`
- **Backend / Banco / Auth:** `@supabase/supabase-js` `^2.105.1` e `@supabase/ssr` `^0.12.4`
- **Validação e Formulários:** `zod` `^4.6.7`, `react-hook-form` `^7.85.0`
- **Agenda e Gráficos:** `@fullcalendar/*` (`^6.1.20` / `^6.1.21`), `recharts` `^3.10.1`
- **PDF e Notificações:** `jspdf` `^4.2.1`, `jspdf-autotable` `^5.0.8`, `sonner` `^2.0.7`
- **Pagamentos e E-mail:** `stripe` `^23.2.0`, `resend` `^6.41.0`
- **Testes:** `vitest` `^3.2.7`

---

## 3. Supabase Auth, PostgreSQL e RLS

- **Autenticação:** Gerenciada pelo Supabase Auth (`@supabase/ssr`), com suporte a login por senha, convites via `generateLink`/`inviteUserByEmail` e verificação por código OTP no cadastro de clínicas.
- **PostgreSQL e Migrations:** O diretório `supabase/migrations/` contém as migrations versionadas do esquema, incluindo tabelas de clínicas, perfis (`user_profiles`), pacientes, agendamentos, prontuários, odontograma, financeiro, estoque, logs de auditoria (`system_logs`) e códigos de verificação.
- **Row Level Security (RLS):** Conforme verificado no relatório `ETAPA_6_5_ADDENDUM.md`, 28 tabelas com RLS foram testadas sob `SET ROLE authenticated` para os papéis aplicáveis sem erros de recursão (`42P17`).
- **Storage:** Políticas de acesso em `storage.objects` isolam arquivos por clínica (ex.: logos de clínicas e evidências de consentimento) e registram exclusões em `public.system_logs`.

---

## 4. Estrutura de Pastas

Principais diretórios na raiz do projeto:
- `app/`: Rotas do App Router:
  - `app/(dashboard)/`: Módulos autenticados (`overview`, `agenda`, `pacientes`, `patients`, `prontuarios`, `planos-tratamento`, `financeiro`, `fluxo-caixa`, `despesas`, `comissoes`, `notas-fiscais`, `regua-cobranca`, `estoque`, `compras`, `fornecedores`, `controle-de-protese`, `usuarios`, `configuracoes`, `establishment`, `logs`, `messages`, `performance`, `minha-conta`, `admin`).
  - `app/actions/`: Server Actions (`agenda.ts`, `audit.ts`, `billing.ts`, `clinica.ts`, `commissions.ts`, `dashboard*.ts`, `financeiro.ts`, `odontograma.ts`, `pacientes.ts`, `patients.ts`, `performance.ts`, `permissions.ts`, `prontuarios.ts`, `register.ts`, `reminders.ts`, `users.ts`, `validation-code.ts`, `admin-global.ts`).
  - `app/api/`: Route Handlers (`checkout/`, `webhooks/`).
  - `app/lib/`: Utilitários, clientes Supabase (`supabaseClient.ts`, `supabaseAdmin.ts`), RBAC (`rbac.ts`, `rbac-client.ts`, `permissions.ts`, `auth-guards.ts`), validações, geração de PDF e helpers.
  - `app/components/`, `app/contexts/`, `app/hooks/`: Componentes reutilizáveis, contextos e hooks React.
- `supabase/`: Migrations e configurações do Supabase.
- `tests/`: Suíte de testes unitários e de segurança com Vitest.

---

## 5. Server Actions

As operações de leitura e mutação do sistema são concentradas em `app/actions/`, executadas no servidor Next.js com validação de sessão, verificação de papel (RBAC) e checagem de pertencimento à clínica antes de persistir dados no PostgreSQL.

---

## 6. Controle de Acesso por Papéis (RBAC)

- Os papéis são verificados tanto na camada de aplicação (`app/lib/rbac.ts`, `app/actions/permissions.ts`, `app/lib/auth-guards.ts`) quanto no banco de dados via funções auxiliares (`is_super_admin()`, `is_admin()`, `get_my_clinica_id()`).
- O trigger `protect_user_profiles_privileges()` no PostgreSQL impede que usuários comuns alterem `role`, `is_lifetime` ou `clinica_id` (incluindo transições `NULL -> UUID`), bloqueando escalonamento de privilégios.

---

## 7. Segurança e Isolamento entre Clínicas

- **Anti-Recursão Global:** Políticas de RLS reestruturadas para evitar subselects recursivos entre tabelas.
- **OTP com Reserva Atômica:** A validação de códigos OTP executa reserva atômica no banco (`reservar_tentativa_otp` com limite de 5 tentativas) antes da comparação de hash (`safeCompare`), mitigando ataques de força bruta e concorrência.
- **Provisionamento de Tenant:** `provisionar_novo_tenant` é acionado apenas após validação de assinatura e confirmação de pagamento no webhook Stripe (`app/api/webhooks/payment/route.ts`).

---

## 8. Testes Automatizados

A suíte automatizada em `tests/` utiliza **Vitest** (`npx vitest run`) e cobre 7 arquivos de teste (57 casos de teste):
1. `tests/invite-team-member.test.ts` (13 testes)
2. `tests/dashboard-utils.test.ts` (8 testes)
3. `tests/register-privilege-escalation.test.ts` (7 testes)
4. `tests/create-user-account.test.ts` (4 testes)
5. `tests/users-rbac.test.ts` (18 testes)
6. `tests/vw-conformidade-consentimentos.test.ts` (3 testes)
7. `tests/handle-new-user.test.ts` (4 testes)

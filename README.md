# OdontoSoft — Gestão Odontológica Premium

Plataforma SaaS multi-clínica (multi-tenant) para gestão clínica, administrativa e financeira de consultórios e clínicas odontológicas, desenvolvida com Next.js (App Router), React, TypeScript e Supabase (PostgreSQL, Auth, Storage e RLS).

---

## 1. Visão Geral e Posicionamento

O **OdontoSoft** foi projetado para centralizar a rotina operacional de clínicas odontológicas em uma única aplicação web responsiva, combinando módulos clínicos, agendamento, controle financeiro, gestão de equipe e trilha de auditoria com isolamento de dados por clínica (`clinica_id`).

---

## 2. Principais Funcionalidades

### Gestão Clínica e Atendimento
- **Agenda e Disponibilidade**: calendário interativo com FullCalendar (`@fullcalendar/react`, `daygrid`, `timegrid`, `list`, `interaction`), configuração de disponibilidade e bloqueios de profissionais (`app/actions/disponibilidade.ts`), prevenção de sobreposição de horários no banco (constraint GiST em `20261207000004_agendamentos_no_overlap_gist.sql`) e lembretes de agendamento (`app/actions/reminders.ts`, `app/api/cron/reminders/route.ts`).
- **Pacientes**: cadastro e edição de pacientes (`app/(dashboard)/pacientes/`), validação e proteção de CPF via criptografia/HMAC/máscara no banco e consulta controlada.
- **Prontuários, Evoluções e Odontograma**: registro de prontuários, evoluções clínicas, anexos em Storage (`app/actions/prontuarios-anexos.ts`), odontograma interativo (`app/components/OdontogramaInterativo.tsx`, `app/actions/odontograma.ts`), receituário rápido e atestado médico.
- **Planos de Tratamento e Prótese**: acompanhamento de planos de tratamento/orçamentos (`app/(dashboard)/planos-tratamento/`) e controle de próteses (`app/(dashboard)/controle-de-protese/`).

### Gestão Financeira e Operacional
- **Financeiro, Fluxo de Caixa e Despesas**: lançamentos financeiros, fluxo de caixa, despesas, régua de cobrança e notas fiscais (`app/(dashboard)/financeiro/`, `fluxo-caixa/`, `despesas/`, `regua-cobranca/`, `notas-fiscais/`).
- **Comissões e Performance**: cálculo e extrato de comissões (`app/actions/commissions.ts`, `app/(dashboard)/comissoes/`) e indicadores de desempenho (`app/actions/performance.ts`, `app/(dashboard)/performance/`).
- **Estoque, Compras e Fornecedores**: controle de insumos, compras e fornecedores (`app/(dashboard)/estoque/`, `compras/`, `fornecedores/`).
- **Relatórios e Exportação**: geração de relatórios em PDF (`jspdf`, `jspdf-autotable`) e CSV (`app/actions/relatorios.ts`).

### SaaS, Assinaturas e Administração
- **Onboarding e Planos**: fluxo de registro de clínica (`app/actions/register.ts`), período de avaliação gratuita (`trial` de 7 dias) e planos pagos (`Essencial` e `Premium`) definidos em `app/lib/plans.ts`.
- **Pagamentos com Stripe**: checkout (`app/api/checkout/route.ts`) e webhook idempotente com RPCs transacionais (`app/api/webhooks/payment/route.ts`).
- **Painel Global (`super_admin`)**: gestão cross-tenant de clínicas, usuários e assinaturas em `app/(dashboard)/admin/` e `app/actions/admin-global.ts`, com seleção e saída explícita de contexto administrativo de clínica.

---

## 3. Tecnologias Utilizadas

| Camada | Tecnologias e Versões (`package.json`) |
| :--- | :--- |
| **Framework Web** | Next.js `16.2.4` (App Router), React `19.2.4`, TypeScript `^5` |
| **Estilização e UI** | Tailwind CSS `^4` (`@tailwindcss/postcss`), `lucide-react`, `next-themes`, `sonner`, `cmdk`, `gsap`, `lenis` |
| **Formulários e Validação** | `react-hook-form` `^7.85.0`, `zod` `^4.6.7` |
| **Gráficos e Agenda** | `recharts` `^3.10.1`, FullCalendar `^6.1.20` / `^6.1.21` |
| **Documentos** | `jspdf` `^4.2.1`, `jspdf-autotable` `^5.0.8` |
| **Backend / BaaS** | Supabase (`@supabase/supabase-js` `^2.105.1`, `@supabase/ssr` `^0.12.4`) — PostgreSQL, Auth, Storage e RLS |
| **Pagamentos e E-mail** | `stripe` `^23.2.0`, `resend` `^6.41.0` |
| **Testes e Lint** | `vitest` `^3.2.7`, `eslint` `^9` (`eslint-config-next` `16.2.4`) |

---

## 4. Arquitetura Geral

A aplicação segue o modelo **Next.js App Router** com separação estrita entre cliente, servidor autenticado por sessão e operações administrativas privilegiadas:

1. **Barreira de Rota (`proxy.ts`)**: no Next.js 16, `proxy.ts` substitui o antigo `middleware.ts`. Ele renova cookies de sessão via `@supabase/ssr`, valida o usuário com `supabase.auth.getUser()` e aplica o **Trial Guard** (redirecionando clínicas com trial expirado ou assinatura bloqueada para `/trial-expirado`, com exceção para `super_admin` e contas `is_lifetime`). Como barreira otimista, não substitui a autorização no servidor e no banco.
2. **Camada de Clientes Supabase**:
   - **Browser (`app/lib/supabase/client.ts`)**: usa `NEXT_PUBLIC_SUPABASE_ANON_KEY` via `createBrowserClient` (`@supabase/ssr`). Nunca acessa `SUPABASE_SERVICE_ROLE_KEY`. (`app/lib/supabaseClient.ts` é apenas um re-export legado marcado como deprecado).
   - **Server (`app/lib/supabase/server.ts`)**: protegido por `import 'server-only'`. Cria cliente autenticado via cookies de sessão (`createServerClient`), preservando o JWT do usuário e submetendo todas as consultas às políticas **RLS** do PostgreSQL. Exporta `requireAuth()` e `requireRole(allowedRoles)`.
   - **Admin (`app/lib/supabase/admin.ts` e `app/lib/supabaseAdmin.ts`)**: protegido por `import 'server-only'`. Instancia `supabaseAdmin` com `SUPABASE_SERVICE_ROLE_KEY` (sem sessão persistida), fazendo bypass de RLS.
3. **Uso Efetivo da Service Role (`supabaseAdmin`)**:
   - Operações de infraestrutura de autenticação e onboarding (`app/actions/users.ts`, `app/actions/register.ts`, `app/actions/validation-code.ts`).
   - Processamento de webhooks do Stripe (`app/api/webhooks/payment/route.ts`) e job cron de lembretes (`app/lib/reminders-db.ts`).
   - Escrita de logs de auditoria (`app/lib/logger.ts`) e chamada à RPC `cpf_to_hash` (`app/actions/pacientes.ts`).
   - Operações cross-tenant do painel global em `app/actions/admin-global.ts` (após verificação explícita do papel `super_admin`).
   - Consultas agregadas no servidor para widgets/alertas do dashboard (`app/lib/dashboard-server-helpers.ts` e `app/actions/dashboard-alerts.ts`), sempre após `requireActiveClinic()` e com filtro explícito por `clinica_id`.
4. **Server Actions e Route Handlers**: a lógica de negócio protegida reside em `app/actions/*` e `app/api/*`, utilizando `requireActiveClinic()`, `resolveAuthorizedClinicId()` (`app/lib/auth-guards.ts`) e `requireRole()` (`app/lib/supabase/server.ts`).

---

## 5. Autenticação, Autorização e Perfis de Acesso (RBAC)

- **Autenticação**: realizada via Supabase Auth (`@supabase/ssr`), com verificação de sessão no servidor por `supabase.auth.getUser()`.
- **Gestão de Sessão e Logout**: o encerramento de sessão é centralizado em `performUnifiedLogout()` (`app/lib/logout.ts`), que limpa eventual contexto administrativo de `super_admin`, registra evento de logout na auditoria (best-effort), executa `supabase.auth.signOut({ scope: 'local' })` (preservando sessões em outros dispositivos) e confirma a remoção da sessão local.
- **Perfis (`UserRole` em `app/lib/database.types.ts`)**:
  - `super_admin`: operador global da plataforma SaaS; pode atuar no painel global (`/admin`) ou selecionar um contexto específico de clínica validado no banco (`get_super_admin_context`).
  - `admin_clinica` e `admin`: administradores da clínica com acesso aos módulos clínicos, agenda, financeiro e configurações da própria clínica.
  - `dentista`: acesso à agenda e módulos clínicos/pacientes/prontuários da própria clínica; bloqueado em operações exclusivamente financeiras.
  - `recepcao`: acesso à agenda e cadastro/gestão de pacientes da clínica; bloqueado em prontuários clínicos e financeiro.
  - `financeiro`: acesso aos módulos financeiros da clínica; bloqueado em prontuários e dados clínicos.
- **Aplicação do RBAC**:
  - **Camada de Aplicação**: Server Actions utilizam `requireRole(...)`, `requireActiveClinic()` e `resolveAuthorizedClinicId()` (que ignora `targetClinicaId` arbitrário para usuários comuns e exige correspondência com o contexto ativo no banco para `super_admin`). Em `app/actions/permissions.ts`, `updateRolePermissions()` encontra-se temporariamente desabilitada para manter a matriz padrão de segurança.
  - **Camada de Banco (PostgreSQL)**: políticas RLS `AS RESTRICTIVE` definidas nas migrations complementam o isolamento de tenant com restrições por papel (ex.: `20261206000002_rls_rbac_hardening_prontuarios_financeiro.sql` para prontuários e registros financeiros, além de trigger `trg_enforce_procedimentos_realizados_update_rbac`). A aplicação efetiva depende do histórico de migrations no ambiente alvo.

---

## 6. Isolamento Multi-Clínica e Segurança de Dados

O isolamento entre clínicas (multi-tenancy) combina controles na aplicação e no PostgreSQL:

- **RLS `AS RESTRICTIVE` (`20261109000001_tenant_isolation_guard.sql`)**: aplica políticas `tenant_guard_*` combinadas via `AND` às políticas permissivas existentes em tabelas com `clinica_id` (além de regras específicas para `clinicas` e `user_profiles`), impedindo que políticas antigas mais permissivas vazem dados entre clínicas para o papel `authenticated`.
- **Triggers de Proteção no Banco**:
  - `trg_set_clinica_id`: preenchimento automático de `clinica_id` no `INSERT`.
  - `tr_protect_user_profiles_privileges` e `trg_guard_super_admin_profile`: bloqueio contra escalonamento de privilégios (`role`, `clinica_id`, `is_lifetime`).
  - `tr_protect_clinica_billing_fields` e `trg_guard_clinica_billing_integrity`: proteção dos campos de faturamento e status de assinatura da clínica.
  - `trg_billing_lock_*`: bloqueio de operações em tabelas críticas quando a clínica está bloqueada por cobrança/trial.
  - `trg_bloquear_delete_prontuario`, `trg_bloquear_update_prontuario` e `trg_bloquear_delete_evolucao`: preservação de integridade/imutabilidade de registros clínicos finalizados.
  - `trg_encrypt_cpf`: criptografia/HMAC e mascaramento de CPF (`20260923000007_cpf_encryption.sql` e `20261109000003_cpf_hmac_e_mascara.sql`).
- **Fail-Closed no Billing Guard**: `requireActiveClinic()` (`app/lib/auth-guards.ts`) bloqueia o acesso caso falhe a consulta de perfil ou status da clínica.

---

## 7. Estrutura de Pastas e Principais Módulos

```text
.
├── app/
│   ├── (dashboard)/             # Rotas autenticadas da clínica e painel global (/admin)
│   │   ├── admin/               # Painel Global super_admin (clínicas, usuários, assinaturas)
│   │   ├── agenda/              # Agenda clínica (FullCalendar)
│   │   ├── comissoes/           # Cálculo e extrato de comissões
│   │   ├── compras/             # Gestão de compras
│   │   ├── configuracoes/       # Configurações da clínica
│   │   ├── controle-de-protese/ # Controle de próteses
│   │   ├── despesas/            # Controle de despesas
│   │   ├── establishment/       # Dados do estabelecimento e assinatura
│   │   ├── estoque/             # Controle de estoque
│   │   ├── financeiro/          # Lançamentos financeiros
│   │   ├── fluxo-caixa/         # Fluxo de caixa
│   │   ├── fornecedores/        # Cadastro de fornecedores
│   │   ├── logs/                # Visualização de logs de auditoria
│   │   ├── messages/            # Mensagens e lembretes
│   │   ├── minha-conta/         # Preferências e conta do usuário
│   │   ├── notas-fiscais/       # Gestão de notas fiscais
│   │   ├── overview/            # Dashboard principal com KPIs e gráficos
│   │   ├── pacientes/           # Listagem, detalhes e edição de pacientes
│   │   ├── performance/         # Desempenho e produção clínica
│   │   ├── planos-tratamento/   # Planos de tratamento e orçamentos
│   │   ├── prontuarios/         # Prontuários, evoluções, anexos e odontograma
│   │   ├── regua-cobranca/      # Régua de cobrança
│   │   └── usuarios/            # Equipe e perfis da clínica
│   ├── actions/                 # Server Actions ('use server') por domínio
│   ├── api/                     # Route Handlers (checkout, webhooks/payment, cron/reminders)
│   ├── components/              # Componentes de UI, modais e widgets do dashboard
│   ├── contexts/                # Contextos React (ex.: ClinicaContext)
│   ├── hooks/                   # Hooks customizados
│   ├── lib/                     # Clientes Supabase, guards, logger, Stripe, Resend, helpers
│   ├── login/, register/, onboarding/, planos/, trial-expirado/, acesso-negado/
│   └── politica-de-privacidade/, privacidade/, termos/, termos-de-uso/
├── supabase/
│   ├── migrations/              # 51 migrations SQL versionadas em ordem cronológica
│   └── migrations_deferred/     # 1 migration adiada aguardando janela de deploy
├── tests/                       # Suíte de testes Vitest (.test.ts) e scripts SQL (tests/sql/)
├── proxy.ts                     # Guarda de sessão e Trial Guard (Next.js 16)
├── next.config.ts               # Configuração do Next.js
├── vitest.config.ts             # Configuração do Vitest (alias @)
└── vercel.json                  # Cron diário (/api/cron/reminders às 11:00 UTC)
```

---

## 8. Banco de Dados e Migrations

- **`supabase/migrations/`**: contém **51 arquivos `.sql`** sequenciais (`20260824000001_initial_schema.sql` até `20261207000006_agendamento_lembretes.sql`), cobrindo schema inicial, multi-tenancy, RLS, criptografia/HMAC de CPF, billing/Stripe, painel de `super_admin`, disponibilidade de profissionais, constraint GiST de agendamentos, anexos em Storage e lembretes.
- **`supabase/migrations_deferred/`**: contém **1 migration adiada** (`20261207000007_rls_rbac_hardening_pacientes_agendamentos.sql`), documentada como não aplicada e dependente do deploy prévio da aplicação que consome as novas RPCs de resumo (`20261207000001_rpc_resumo_financeiro_pacientes_agendamentos.sql`).
- **Arquivos `.sql` na raiz do repositório**: scripts legados anteriores à consolidação em `supabase/migrations/` (não representam a estrutura atual versionada).

> **Observação:** o estado de aplicação dessas migrations em ambientes remotos depende do histórico de execução do Supabase CLI/projeto e não foi alterado nesta revisão.

---

## 9. Configuração e Instalação Local

### Pré-requisitos
- Node.js (compatível com `@types/node` `^20` e Next.js `16.2.4`) e `npm`.
- Projeto Supabase configurado (URL, Anon Key e Service Role Key).
- Conta Stripe e Resend (quando utilizar cobrança e envio de e-mails/OTP).

### Passo a passo

```bash
# 1. Instalar dependências
npm install

# 2. Configurar variáveis de ambiente
# Crie um arquivo .env.local na raiz do projeto com as variáveis listadas na seção 10.

# 3. Iniciar o servidor de desenvolvimento
npm run dev
```

A aplicação ficará disponível em `http://localhost:3000`.

---

## 10. Variáveis de Ambiente Necessárias

Configure as variáveis abaixo em `.env.local` (nunca versione valores reais ou segredos):

### Obrigatórias (Supabase e App)
- `NEXT_PUBLIC_SUPABASE_URL` — URL do projeto Supabase.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Chave pública `anon` do Supabase (usada no browser e em `server.ts` com RLS).
- `SUPABASE_SERVICE_ROLE_KEY` — Chave `service_role` do Supabase (uso exclusivo no servidor via `supabaseAdmin`).
- `NEXT_PUBLIC_APP_URL` — URL base da aplicação (ex.: `http://localhost:3000` em desenvolvimento).

### Pagamentos (Stripe)
- `STRIPE_SECRET_KEY` — Chave secreta da API Stripe.
- `STRIPE_WEBHOOK_SECRET` — Segredo de assinatura do webhook (`/api/webhooks/payment`).
- `STRIPE_PRICE_ID_ESSENCIAL` — ID do preço do plano Essencial no Stripe.
- `STRIPE_PRICE_ID_PREMIUM` — ID do preço do plano Premium no Stripe.
- `STRIPE_PAYMENTS_DISABLED` — Flag opcional (`true`/`false`) para desabilitar checkout.
- `STRIPE_WEBHOOK_DISABLED` — Flag opcional (`true`/`false`) para desabilitar processamento de webhook.

### E-mail, OTP, Cron e Operação
- `RESEND_API_KEY` — Chave da API Resend para envio de e-mails.
- `RESEND_FROM_EMAIL` — Remetente configurado no Resend.
- `OTP_SECRET` — Segredo para geração/validação de códigos de verificação.
- `CRON_SECRET` — Token de autorização para o endpoint `/api/cron/reminders`.
- `APPOINTMENT_REMINDERS_ENABLED` — Flag para habilitar/desabilitar disparo de lembretes.
- `OWNER_EMAIL` / `SUPERADMIN_EMAIL` — E-mail administrativo de referência para bootstrap/isenções.

### Metadados Públicos e Ambiente (Opcionais)
- `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_VERCEL_ENV`, `VERCEL_ENV`
- `NEXT_PUBLIC_COMPANY_LEGAL_NAME`, `NEXT_PUBLIC_COMPANY_CNPJ`
- `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_DPO_EMAIL`
- `NEXT_PUBLIC_SHOW_CANCELLATION_POLICY`
- `NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL`, `NEXT_PUBLIC_SOCIAL_LINKEDIN_URL`, `NEXT_PUBLIC_SOCIAL_YOUTUBE_URL`

### Testes E2E (Apenas fora de produção)
- `E2E_TEST_MODE` (`true` somente em ambiente de teste local/CI) e `E2E_AUTH_SECRET` (mínimo 32 caracteres; ignorado incondicionalmente quando `NODE_ENV === 'production'`).

---

## 11. Comandos de Desenvolvimento, Testes e Build

Scripts definidos em `package.json`:

```bash
npm run dev     # Inicia o servidor de desenvolvimento (next dev)
npm run build   # Gera o build de produção (next build)
npm run start   # Inicia a aplicação em modo produção (next start)
npm run lint    # Executa o ESLint (eslint)
```

Verificações adicionais disponíveis no projeto:

```bash
npx vitest run       # Executa os testes unitários/contrato em tests/*.test.ts
npx tsc --noEmit     # Executa a checagem de tipos TypeScript
```

### Resultado da Última Auditoria (branch `hotfix/privacidade-instrutor`)
- `npx vitest run`: **19 arquivos de teste aprovados, 169 testes aprovados** (com mocks/contratos em memória; não executam contra instância remota do Supabase).
- `npx tsc --noEmit`: concluído sem erros (`exit code 0`).
- `npm run lint`: falhou com **427 apontamentos** (**317 erros** e **110 avisos**), concentrados principalmente em regras `@typescript-eslint/no-explicit-any`, variáveis não utilizadas e `require()` em scripts auxiliares da pasta `scratch/`.
- `npm run build` e os scripts SQL em `tests/sql/` (`test_handle_new_user.sql` e `test_vw_conformidade_consentimentos.sql`) **não foram executados** nesta auditoria.

---

## 12. Segurança e Privacidade

O projeto implementa controles técnicos voltados à proteção de dados clínicos e pessoais, sem que isso constitua por si só certificação jurídica ou conformidade integral automática com a LGPD:

- **Consentimentos e Termos**: tabelas e fluxos para termos de privacidade, consentimento de pacientes (`ModalConsentimentoLGPD.tsx`), visão `vw_conformidade_consentimentos` (ajustada com `security_invoker` em `20261205000001_fix_vw_conformidade_consentimentos_security_invoker.sql`), páginas públicas de privacidade e termos (`/politica-de-privacidade`, `/termos-de-uso`) e banner de cookies (`CookieConsentBanner.tsx`).
- **Proteção de Dados Sensíveis**: armazenamento protegido de CPF com criptografia/HMAC e máscara, além de buckets e políticas específicas para anexos de prontuário e evidências de consentimento.
- **Auditoria**: registro de ações críticas e eventos de autenticação em `system_logs` (`app/actions/audit.ts` e `app/lib/logger.ts`), com triggers de auditoria em tabelas clínicas e sanitização de dados pessoais em logs (`20261109000006_auditoria_sem_dados_pessoais.sql`).
- **Segurança de Sessão e Acesso**: validação server-side via `getUser()`, `import 'server-only'` nos módulos privilegiados (`server.ts`, `admin.ts`, `auth-guards.ts`), logout local unificado (`performUnifiedLogout`) e bloqueio incondicional de bypass E2E em produção (`proxy.ts`).

---

## 13. Status Atual do Projeto

- **Versão (`package.json`)**: `0.1.0` (privado).
- **Estado Funcional**: módulos principais de agenda, pacientes, prontuários, odontograma, financeiro, comissões, estoque, assinaturas Stripe, lembretes e painel global implementados no código-fonte. O funcionamento integrado end-to-end contra serviços externos (Supabase remoto, Stripe e Resend) não foi testado em execução nesta revisão.
- **Pendências Conhecidas Observadas na Auditoria**:
  - Pendências de ESLint (`npm run lint`) no código-fonte e em scripts da pasta `scratch/`.
  - Migration `supabase/migrations_deferred/20261207000007_rls_rbac_hardening_pacientes_agendamentos.sql` aguardando janela coordenada de deploy.
  - Verificações SQL em `tests/sql/` e build de produção (`npm run build`) pendentes de execução no ambiente alvo antes de publicação.

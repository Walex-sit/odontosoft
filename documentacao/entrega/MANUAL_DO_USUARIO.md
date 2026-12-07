# Manual do Usuário — OdontoSoft

Este manual descreve o funcionamento das telas e fluxos implementados no sistema **OdontoSoft**, com base exclusiva nas rotas, componentes e regras de permissão presentes no código-fonte atual.

---

## 1. Acesso e Autenticação

- **Login (`/login`):** Acesso ao sistema mediante e-mail e senha autenticados via Supabase Auth.
- **Cadastro de Nova Clínica (`/register`):** Permite o registro de uma nova clínica com verificação por código OTP enviado por e-mail (via Resend, quando configurado) e criação do usuário administrador inicial da clínica (`admin_clinica`).
- **Definição de Senha por Convite (`/definir-senha`):** Utilizada por novos membros da equipe convidados por um administrador para definir sua senha inicial de acesso.
- **Onboarding (`/onboarding`):** Fluxo inicial para configuração básica após o registro.
- **Acesso Negado (`/acesso-negado`):** Página exibida quando o usuário autenticado tenta acessar uma rota ou recurso para o qual seu papel não possui permissão.
- **Trial Expirado (`/trial-expirado`):** Página exibida pelo guarda de assinatura (`proxy.ts`) quando o período de avaliação ou assinatura da clínica não está ativo, permitindo redirecionamento para regularização em `/establishment/subscription` ou `/planos`.

---

## 2. Navegação Principal

Após a autenticação, o usuário acessa a área protegida (`app/(dashboard)`), composta por barra lateral/navegação principal e navegação inferior em dispositivos móveis (`BottomNav.tsx`).

Os módulos disponíveis na navegação variam conforme o papel do usuário (`super_admin`, `admin_clinica`, `dentista`, `recepcionista`, `financeiro`), podendo incluir:
- **Visão Geral / Dashboard (`/overview`)**
- **Agenda (`/agenda`)**
- **Pacientes (`/pacientes` e `/patients`)**
- **Prontuários (`/prontuarios`)** e **Planos de Tratamento (`/planos-tratamento`)**
- **Financeiro (`/financeiro`)**, **Fluxo de Caixa (`/fluxo-caixa`)**, **Despesas (`/despesas`)**, **Comissões (`/comissoes`)**, **Notas Fiscais (`/notas-fiscais`)** e **Régua de Cobrança (`/regua-cobranca`)**
- **Estoque (`/estoque`)**, **Compras (`/compras`)**, **Fornecedores (`/fornecedores`)** e **Controle de Prótese (`/controle-de-protese`)**
- **Usuários (`/usuarios`)**, **Configurações (`/configuracoes`)**, **Estabelecimento (`/establishment`)**, **Logs (`/logs`)**, **Mensagens (`/messages`)**, **Desempenho (`/performance`)**, **Minha Conta (`/minha-conta`)** e **Administração Global (`/admin`, restrito a `super_admin`)**.

---

## 3. Dashboard (`/overview`)

O painel principal apresenta indicadores operacionais e financeiros da clínica, carregados por Server Actions dedicadas (`dashboard.ts`, `dashboard-kpis.ts`, `dashboard-agenda.ts`, `dashboard-alerts.ts`, `dashboard-analytics.ts`, `dashboard-receita-despesa.ts`):
- **KPIs:** Resumo de indicadores da clínica.
- **Agenda do Dia:** Visualização rápida dos atendimentos programados.
- **Receita x Despesa:** Gráfico comparativo financeiro (renderizado com `recharts`).
- **Alertas:** Notificações operacionais relevantes da clínica.

Quando não há registros cadastrados na clínica, os painéis exibem estados vazios informativos sem dados fictícios.

---

## 4. Pacientes (`/pacientes` e `/patients`)

- **Listagem e Busca:** Visualização dos pacientes vinculados exclusivamente à clínica do usuário autenticado (isolamento por `clinica_id` via RLS).
- **Cadastro e Edição:** Formulários para registro de dados cadastrais e acompanhamento do paciente.
- **Documentos e LGPD:** Suporte à geração de documentos em PDF (`gerarPdfTermoLGPD.ts`) e registro de consentimentos.

---

## 5. Agenda (`/agenda`)

- **Calendário Interativo:** Implementado com `@fullcalendar/react` (`daygrid`, `timegrid`, `list`, `interaction`), permitindo visualização por dia, semana, mês ou lista.
- **Gestão de Agendamentos:** Criação, edição e atualização de status de consultas por meio das Server Actions em `app/actions/agenda.ts`.

---

## 6. Prontuários (`/prontuarios`)

- **Registros Clínicos:** Acompanhamento de evoluções, anamnese e histórico clínico dos pacientes (`app/actions/prontuarios.ts`).
- **Odontograma Interativo:** Registro visual de procedimentos e condições dentárias (`app/actions/odontograma.ts`).
- **Receitas e Atestados:** Emissão e impressão de receitas/atestados em PDF (`gerarPdfReceita.ts` e rota `/imprimir`).

---

## 7. Financeiro (`/financeiro`, `/fluxo-caixa`, `/despesas`, `/comissoes`)

- **Lançamentos Financeiros:** Controle de receitas, despesas e fluxo de caixa da clínica (`app/actions/financeiro.ts`).
- **Comissões:** Acompanhamento de comissões (`app/actions/commissions.ts`).
- **Módulos Complementares:** Rotas dedicadas para `/notas-fiscais` e `/regua-cobranca` presentes na estrutura do dashboard.

---

## 8. Estoque (`/estoque`)

- **Controle de Insumos:** Gerenciamento de itens de estoque da clínica, complementado pelas rotas de `/compras`, `/fornecedores` e `/controle-de-protese`.

---

## 9. Gerenciamento de Usuários (`/usuarios`)

- **Equipe da Clínica:** Administradores (`admin_clinica`) podem visualizar os membros da própria clínica, convidar novos usuários (`inviteTeamMember` em `app/actions/users.ts`) e gerenciar papéis permitidos.
- **Restrições de Segurança:** Usuários comuns não têm acesso à gestão de equipe. A alteração de `role`, `is_lifetime` ou `clinica_id` é protegida no banco de dados contra autopromoção ou troca indevida de clínica.

---

## 10. Orientações sobre Estados Vazios e Permissões

- **Estados Vazios:** Em clínicas recém-criadas, listas de pacientes, agendamentos, lançamentos financeiros e gráficos iniciam vazios. Utilize os botões de criação de cada módulo para inserir os primeiros registros reais.
- **Permissões:** Caso uma opção de menu não apareça ou uma rota redirecione para `/acesso-negado`, verifique com o administrador da clínica (`admin_clinica`) qual papel está atribuído ao seu perfil.
- **Assinatura/Trial:** Caso o acesso redirecione para `/trial-expirado`, apenas a regularização do plano em `/establishment/subscription` ou `/planos` libera novamente as rotas operacionais.

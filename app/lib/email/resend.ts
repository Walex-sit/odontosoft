/**
 * app/lib/email/resend.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Cliente singleton do Resend e serviço de e-mail transacional do OdontoSoft.
 *
 * Segurança (Etapa 6.2 - Pre-Go-Live Hardening):
 *  ✅ USO RESTRITO — Executado exclusivamente no servidor.
 *  ✅ Guard import 'server-only' bloqueia qualquer importação client-side.
 *  ✅ Falha segura em produção se RESEND_API_KEY não estiver configurada.
 *  ✅ Tratamento defensivo de exceções e timeout.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import 'server-only'
import { Resend } from 'resend'
import { renderBrandLogoEmailHtml } from '@/app/lib/brand'

const apiKey = process.env.RESEND_API_KEY

/**
 * Instância singleton do cliente Resend.
 * Permanece null se nenhuma chave foi informada no ambiente.
 */
export const resendClient = apiKey ? new Resend(apiKey) : null

/**
 * Endereço remetente padrão para e-mails transacionais.
 * Em produção, deve ser explicitamente configurado via RESEND_FROM_EMAIL (domínio verificado).
 * Nunca utiliza fallback de teste (`onboarding@resend.dev`) em produção.
 */
export const EMAIL_FROM =
  process.env.RESEND_FROM_EMAIL?.trim() ||
  (process.env.NODE_ENV === 'production' ? '' : 'OdontoSoft <onboarding@resend.dev>')

export interface SendOtpEmailResult {
  success: boolean
  error?: string
}

/**
 * Envia o código OTP de 6 dígitos para o e-mail do usuário.
 * Falha de forma segura caso a API do Resend falhe ou não esteja configurada.
 */
export async function sendOtpEmail(
  email: string,
  codigoOtp: string
): Promise<SendOtpEmailResult> {
  const cleanEmail = email.trim().toLowerCase()

  // 1. Verificação em ambiente de produção
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    (process.env.NODE_ENV === 'production' ? '' : 'OdontoSoft <onboarding@resend.dev>')

  if (process.env.NODE_ENV === 'production') {
    if (!resendClient) {
      console.error(
        '[Email/Resend] ERRO CRÍTICO: RESEND_API_KEY não está configurada em ambiente de produção.'
      )
      return {
        success: false,
        error: 'Serviço de envio de e-mails temporariamente indisponível. Contacte o suporte.',
      }
    }

    if (!fromEmail) {
      console.error(
        '[Email/Resend] ERRO CRÍTICO: RESEND_FROM_EMAIL não está configurada em ambiente de produção.'
      )
      return {
        success: false,
        error: 'Serviço de envio de e-mails com remetente não configurado. Contacte o suporte.',
      }
    }
  }

  // 2. Modo de desenvolvimento sem Resend configurado
  if (!resendClient) {
    console.warn(
      `[Email/Resend DEV] RESEND_API_KEY não configurada. Simulação de envio para ${cleanEmail} (código OTP omitido do log por segurança).`
    )
    return { success: true }
  }

  // 3. Disparo via Resend API
  try {
    const htmlBody = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Código de Confirmação - OdontoSoft</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #EFF1F3; margin: 0; padding: 40px 16px;">
  <table align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width: 560px; margin: 0 auto; background-color: #FAFBFB; border-radius: 12px; border: 1px solid #DDE1E5; overflow: hidden;">
    <tr>
      <td style="padding: 32px 32px 24px; text-align: center; border-bottom: 1px solid #DDE1E5;">
        ${renderBrandLogoEmailHtml()}
        <div style="font-size: 13px; color: #596470; margin-top: 8px;">Agenda, prontuário e financeiro da sua clínica em um só lugar</div>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="font-size: 18px; font-weight: 600; color: #1A2127; margin: 0 0 12px;">Confirmação de Acesso</h2>
        <p style="font-size: 15px; color: #1A2127; line-height: 1.6; margin: 0 0 24px;">
          Você iniciou o registro de uma nova clínica no <strong>OdontoSoft</strong>. Digite o código de 6 dígitos abaixo para confirmar a titularidade do seu e-mail:
        </p>

        <div style="text-align: center; margin: 28px 0;">
          <div style="display: inline-block; background-color: #EFF1F3; border: 2px dashed #0F6E7A; border-radius: 8px; padding: 16px 36px; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0F6E7A; font-family: monospace;">
            ${codigoOtp}
          </div>
        </div>

        <div style="background-color: #EFF1F3; border-radius: 8px; padding: 14px 18px; margin-top: 24px; border-left: 4px solid #0F6E7A;">
          <p style="font-size: 13px; color: #596470; margin: 0; line-height: 1.5;">
            ⏱ <strong>Validade estrita:</strong> 15 minutos.<br/>
            🔒 <strong>Segurança:</strong> Nunca compartilhe este código com ninguém. Se você não solicitou este registro, pode ignorar este e-mail com segurança.
          </p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding: 24px 32px; background-color: #EFF1F3; border-top: 1px solid #DDE1E5; text-align: center;">
        <p style="font-size: 12px; color: #596470; margin: 0;">
          © ${new Date().getFullYear()} OdontoSoft. Todos os direitos reservados.<br/>
          Dados da sua clínica isolados e protegidos.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim()

    const textBody = `
OdontoSoft - Confirmação de Acesso
────────────────────────────────────────
Seu código de confirmação para registro de clínica:

  ${codigoOtp}

• Validade: 15 minutos (uso único)
• Se você não solicitou este cadastro, desconsidere esta mensagem.
────────────────────────────────────────
© ${new Date().getFullYear()} OdontoSoft SaaS
    `.trim()

    const { error } = await resendClient.emails.send({
      from: fromEmail,
      to: [cleanEmail],
      subject: `Seu código de acesso OdontoSoft: ${codigoOtp}`,
      html: htmlBody,
      text: textBody,
    })

    if (error) {
      console.error('[Email/Resend] Erro retornado pela API:', error.message)
      return {
        success: false,
        error: 'Falha no envio do e-mail com o código. Verifique o endereço e tente novamente.',
      }
    }

    return { success: true }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao disparar e-mail'
    console.error('[Email/Resend] Exceção durante envio:', msg)
    return {
      success: false,
      error: 'Não foi possível enviar o e-mail de validação. Tente novamente mais tarde.',
    }
  }
}

export interface SendAppointmentReminderParams {
  to: string
  dataFormatada: string
  horaFormatada: string
  clinicaNome: string
  clinicaTelefone?: string | null
  clinicaEmail?: string | null
  idempotencyKey?: string
}

export type ReminderSendOutcome = 'enviado' | 'falhou' | 'indeterminado'

export interface SendAppointmentReminderResult {
  success: boolean
  outcome: ReminderSendOutcome
  resendId?: string
  errorCode?: string
  error?: string
}

const DEFINITIVE_RESEND_ERROR_NAMES = new Set([
  'validation_error',
  'missing_required_field',
  'invalid_api_key',
  'restricted_api_key',
  'not_found',
  'method_not_allowed',
  'rate_limit_exceeded',
  'daily_quota_exceeded',
  'invalid_from_address',
  'invalid_to_address',
  'invalid_idempotency_key',
  'invalid_idempotent_request',
  'invalid_attachment',
])

function classifyResendApiError(error: {
  name?: string
  message?: string
  statusCode?: number | null
}): ReminderSendOutcome {
  const statusCode = typeof error.statusCode === 'number' ? error.statusCode : null
  if (statusCode !== null) {
    if (statusCode >= 500) {
      return 'indeterminado'
    }
    if (statusCode >= 400 && statusCode < 500 && statusCode !== 408 && statusCode !== 409) {
      return 'falhou'
    }
  }

  const name = (error.name || '').trim().toLowerCase()
  if (DEFINITIVE_RESEND_ERROR_NAMES.has(name)) {
    return 'falhou'
  }

  // Sem evidência clara de rejeição definitiva (ex: 5xx, 408, 409, erro genérico de servidor)
  return 'indeterminado'
}

function classifyResendException(err: unknown): {
  outcome: ReminderSendOutcome
  errorCode: string
  error: string
} {
  const rawMessage = err instanceof Error ? err.message : 'EXCECAO_ENVIO'
  const lowerMsg = rawMessage.toLowerCase()
  const errName = err instanceof Error ? err.name : ''
  const errCode =
    typeof (err as { code?: unknown })?.code === 'string'
      ? (err as { code: string }).code
      : ''

  const isTimeout =
    errName === 'AbortError' ||
    errName === 'TimeoutError' ||
    errCode === 'ETIMEDOUT' ||
    errCode === 'UND_ERR_HEADERS_TIMEOUT' ||
    errCode === 'UND_ERR_CONNECT_TIMEOUT' ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('timed out')

  if (isTimeout) {
    return {
      outcome: 'indeterminado',
      errorCode: 'RESEND_TIMEOUT',
      error: rawMessage.slice(0, 120),
    }
  }

  const isNetworkError =
    errCode === 'ECONNRESET' ||
    errCode === 'ECONNREFUSED' ||
    errCode === 'ENOTFOUND' ||
    errCode === 'EAI_AGAIN' ||
    errCode === 'EPIPE' ||
    errCode === 'UND_ERR_SOCKET' ||
    lowerMsg.includes('fetch failed') ||
    lowerMsg.includes('network') ||
    lowerMsg.includes('socket hang up') ||
    lowerMsg.includes('econnreset') ||
    lowerMsg.includes('aborted')

  if (isNetworkError) {
    return {
      outcome: 'indeterminado',
      errorCode: 'RESEND_NETWORK_ERROR',
      error: rawMessage.slice(0, 120),
    }
  }

  // Nunca classificar exceção desconhecida como falha recuperável automaticamente
  return {
    outcome: 'indeterminado',
    errorCode: 'RESEND_EXCEPTION_INDETERMINADA',
    error: rawMessage.slice(0, 120),
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Envia e-mail de lembrete de consulta agendada.
 * Não inclui dados clínicos sensíveis (diagnóstico, procedimento, prontuário).
 */
export async function sendAppointmentReminderEmail(
  params: SendAppointmentReminderParams
): Promise<SendAppointmentReminderResult> {
  const cleanEmail = params.to.trim().toLowerCase()
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    (process.env.NODE_ENV === 'production' ? '' : 'OdontoSoft <onboarding@resend.dev>')

  if (process.env.NODE_ENV === 'production') {
    if (!resendClient) {
      return {
        success: false,
        outcome: 'falhou',
        errorCode: 'RESEND_NOT_CONFIGURED',
        error: 'RESEND_API_KEY não configurada em produção.',
      }
    }
    if (!fromEmail) {
      return {
        success: false,
        outcome: 'falhou',
        errorCode: 'RESEND_FROM_NOT_CONFIGURED',
        error: 'RESEND_FROM_EMAIL não configurada em produção.',
      }
    }
  }

  if (!resendClient) {
    return {
      success: true,
      outcome: 'enviado',
      resendId: 'dev-simulated',
    }
  }

  const clinicaNomeSafe = escapeHtml(params.clinicaNome)
  const dataSafe = escapeHtml(params.dataFormatada)
  const horaSafe = escapeHtml(params.horaFormatada)

  const contatoParts: string[] = []
  if (params.clinicaTelefone?.trim()) {
    contatoParts.push(`Telefone: ${params.clinicaTelefone.trim()}`)
  }
  if (params.clinicaEmail?.trim()) {
    contatoParts.push(`E-mail: ${params.clinicaEmail.trim()}`)
  }
  const contatoTexto = contatoParts.join(' | ')
  const contatoHtml = contatoParts.length
    ? `<p style="font-size: 13px; color: #596470; margin: 16px 0 0;">Canal de contato da clínica: ${escapeHtml(contatoTexto)}</p>`
    : ''

  const subject = `Lembrete de consulta — ${params.clinicaNome}`

  const htmlBody = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #EFF1F3; margin: 0; padding: 40px 16px;">
  <table align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width: 560px; margin: 0 auto; background-color: #FAFBFB; border-radius: 12px; border: 1px solid #DDE1E5; overflow: hidden;">
    <tr>
      <td style="padding: 32px 32px 24px; text-align: center; border-bottom: 1px solid #DDE1E5;">
        ${renderBrandLogoEmailHtml()}
        <div style="font-size: 13px; color: #596470; margin-top: 8px;">${clinicaNomeSafe}</div>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="font-size: 18px; font-weight: 600; color: #1A2127; margin: 0 0 12px;">Lembrete de Consulta</h2>
        <p style="font-size: 15px; color: #1A2127; line-height: 1.6; margin: 0 0 20px;">
          Informamos que você possui uma consulta agendada na clínica <strong>${clinicaNomeSafe}</strong>.
        </p>

        <div style="background-color: #EFF1F3; border-radius: 8px; padding: 16px 20px; border-left: 4px solid #0F6E7A;">
          <p style="font-size: 14px; color: #1A2127; margin: 0 0 6px;"><strong>Data:</strong> ${dataSafe}</p>
          <p style="font-size: 14px; color: #1A2127; margin: 0;"><strong>Horário:</strong> ${horaSafe}</p>
        </div>

        ${contatoHtml}
      </td>
    </tr>
    <tr>
      <td style="padding: 24px 32px; background-color: #EFF1F3; border-top: 1px solid #DDE1E5; text-align: center;">
        <p style="font-size: 12px; color: #596470; margin: 0;">
          © ${new Date().getFullYear()} ${clinicaNomeSafe} · Enviado via OdontoSoft
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim()

  const textBody = [
    `${params.clinicaNome} - Lembrete de Consulta`,
    '────────────────────────────────────────',
    `Você possui uma consulta agendada na clínica ${params.clinicaNome}.`,
    `Data: ${params.dataFormatada}`,
    `Horário: ${params.horaFormatada}`,
    contatoTexto ? `Contato da clínica: ${contatoTexto}` : '',
    '────────────────────────────────────────',
    `© ${new Date().getFullYear()} OdontoSoft`,
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const { data, error } = await resendClient.emails.send(
      {
        from: fromEmail,
        to: [cleanEmail],
        subject,
        html: htmlBody,
        text: textBody,
      },
      params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : undefined
    )

    if (error) {
      const outcome = classifyResendApiError(
        error as { name?: string; message?: string; statusCode?: number | null }
      )
      return {
        success: false,
        outcome,
        errorCode: error.name || 'RESEND_API_ERROR',
        error:
          outcome === 'indeterminado'
            ? 'Resposta ambígua ou erro de servidor no provedor; requer reconciliação.'
            : 'Falha no envio do lembrete por e-mail.',
      }
    }

    if (!data?.id) {
      return {
        success: false,
        outcome: 'indeterminado',
        errorCode: 'RESEND_AMBIGUOUS_RESPONSE',
        error: 'Provedor retornou sucesso sem identificador de envio; requer reconciliação.',
      }
    }

    return {
      success: true,
      outcome: 'enviado',
      resendId: data.id,
    }
  } catch (err: unknown) {
    const classified = classifyResendException(err)
    return {
      success: false,
      outcome: classified.outcome,
      errorCode: classified.errorCode,
      error: classified.error,
    }
  }
}

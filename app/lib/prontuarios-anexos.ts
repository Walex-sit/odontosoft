/**
 * app/lib/prontuarios-anexos.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Validação, sanitização e constantes para anexos clínicos de prontuários.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const ANEXOS_BUCKET = 'prontuarios-anexos'
export const ANEXO_MAX_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB
export const ANEXO_SIGNED_URL_EXPIRES_IN = 300 // 5 minutos

export type AnexoCategoria =
  | 'radiografia'
  | 'fotografia'
  | 'exame_pdf'
  | 'documento_clinico'

export const ANEXO_CATEGORIAS: Record<AnexoCategoria, string> = {
  radiografia: 'Radiografia',
  fotografia: 'Fotografia Clínica',
  exame_pdf: 'Exame em PDF',
  documento_clinico: 'Documento Clínico',
}

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number]

const MIME_TO_EXTENSIONS: Record<AllowedMimeType, readonly string[]> = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
}

export interface FileValidationInput {
  name: string
  type: string
  size: number
}

export type FileValidationResult =
  | { valid: true; extension: string; mimeType: AllowedMimeType; safeName: string }
  | { valid: false; error: string }

/**
 * Sanitiza o nome original do arquivo para exibição segura,
 * removendo caminhos de diretório e caracteres de controle.
 */
export function sanitizeOriginalFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() || 'arquivo'
  return base.replace(/[\x00-\x1f\x7f<>:"|?*]/g, '_').trim() || 'arquivo'
}

/**
 * Valida extensão, MIME type, tamanho e integridade do nome do arquivo.
 */
export function validateAnexoFile(file: FileValidationInput): FileValidationResult {
  if (!file || !file.name) {
    return { valid: false, error: 'Nenhum arquivo informado.' }
  }

  if (
    file.name.includes('..') ||
    file.name.includes('/') ||
    file.name.includes('\\') ||
    file.name.includes('\0')
  ) {
    return { valid: false, error: 'Nome de arquivo inválido.' }
  }

  if (typeof file.size !== 'number' || file.size <= 0) {
    return { valid: false, error: 'O arquivo está vazio ou corrompido.' }
  }

  if (file.size > ANEXO_MAX_SIZE_BYTES) {
    return {
      valid: false,
      error: `Arquivo excede o limite máximo de ${ANEXO_MAX_SIZE_BYTES / (1024 * 1024)} MB.`,
    }
  }

  const mime = file.type.toLowerCase().trim() as AllowedMimeType
  if (!ALLOWED_MIME_TYPES.includes(mime)) {
    return {
      valid: false,
      error: 'Formato não permitido. Envie apenas PDF, JPEG, PNG ou WebP.',
    }
  }

  const parts = file.name.toLowerCase().split('.')
  if (parts.length < 2) {
    return { valid: false, error: 'O arquivo deve possuir uma extensão válida.' }
  }

  const ext = parts.pop() || ''
  const allowedExts = MIME_TO_EXTENSIONS[mime]
  if (!allowedExts.includes(ext)) {
    return {
      valid: false,
      error: 'A extensão do arquivo não corresponde ao tipo MIME informado.',
    }
  }

  return {
    valid: true,
    extension: ext,
    mimeType: mime,
    safeName: sanitizeOriginalFilename(file.name),
  }
}

/**
 * Gera caminho privado único no Storage, controlado exclusivamente pelo servidor.
 * Formato: <clinica_id>/<paciente_id>/<prontuario_id>/<uuid>.<ext>
 */
export function buildAnexoStoragePath(params: {
  clinicaId: string
  pacienteId: string
  prontuarioId: string
  extension: string
  uniqueId?: string
}): string {
  const id = params.uniqueId || crypto.randomUUID()
  return `${params.clinicaId}/${params.pacienteId}/${params.prontuarioId}/${id}.${params.extension}`
}

export function isValidCategoria(value: string): value is AnexoCategoria {
  return value in ANEXO_CATEGORIAS
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

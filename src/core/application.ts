import type { Application, ApplicationStage, Draft } from '@/core/types'

export const APPLICATION_STAGES: { label: string; value: ApplicationStage }[] = [
  { value: 'preparing', label: 'Preparing' },
  { value: 'applied', label: 'Applied' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'withdrawn', label: 'Withdrawn' },
]

export function applicationStageLabel(stage: ApplicationStage): string {
  return APPLICATION_STAGES.find(entry => entry.value === stage)?.label ?? 'Preparing'
}

export function isApplication(value: unknown): value is Application {
  if (!value || typeof value !== 'object') return false
  const application = value as Application
  return (
    typeof application.company === 'string' &&
    typeof application.role === 'string' &&
    typeof application.url === 'string' &&
    APPLICATION_STAGES.some(stage => stage.value === application.stage) &&
    typeof application.appliedAt === 'string' &&
    typeof application.notes === 'string'
  )
}

export function targetParts(target?: string): { company: string; role: string } {
  const [company = '', ...roleParts] = (target ?? '').split(/\s+[—–-]\s+/)
  return { company: company.trim(), role: roleParts.join(' — ').trim() }
}

export function applicationFromDraft(draft: Draft): Application | null {
  if (draft.application) return draft.application
  if (!draft.target && !draft.baseId) return null
  const { company, role } = targetParts(draft.target)
  return {
    company,
    role,
    url: '',
    stage: 'preparing',
    appliedAt: '',
    notes: '',
  }
}

export function applicationTarget(application: Application): string {
  return [application.company.trim(), application.role.trim()].filter(Boolean).join(' — ')
}

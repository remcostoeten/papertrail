import { apiRequest, apiUrl } from '@/storage/api'
import type { Share, ShareEvent, Uid } from '@/core/types'

/** Absolute, because this string is meant to be pasted into a mail rather than clicked here. */
export function shareUrl(token: string): string {
    return new URL(apiUrl(`/s/${token}`), window.location.origin).toString()
}

export async function listShares(): Promise<Share[]> {
    const result = await apiRequest<{ shares: Share[] }>('/api/shares')
    return result?.shares ?? []
}

export async function createShare(draftId: Uid): Promise<Share | null> {
    const result = await apiRequest<{ share: Share }>('/api/shares', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ draftId })
    })
    return result?.share ?? null
}

export async function refreshShare(token: string): Promise<boolean> {
    const result = await apiRequest<{ updated: number }>(`/api/shares/${token}/refresh`, {
        method: 'POST'
    })
    return result !== null
}

export async function relabelShare(token: string, note: string): Promise<boolean> {
    const result = await apiRequest<{ note: string }>(`/api/shares/${token}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ note })
    })
    return result !== null
}

/** Null when the log could not be read at all, which the panel reports as such rather than as silence. */
export async function shareActivity(token: string): Promise<ShareEvent[] | null> {
    const result = await apiRequest<{ events: ShareEvent[] }>(`/api/shares/${token}/activity`)
    return result?.events ?? null
}

export async function revokeShare(token: string): Promise<void> {
    await apiRequest(`/api/shares/${token}`, { method: 'DELETE' })
}

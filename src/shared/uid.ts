import type { Uid } from '@/core/types'

let counter = 0

export function uid(): Uid {
    counter += 1
    return `id${counter}-${Math.random().toString(36).slice(2, 8)}`
}

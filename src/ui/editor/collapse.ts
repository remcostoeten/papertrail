const collapsed: Record<string, boolean> = {}

export function isCollapsed(id: string): boolean {
    return !!collapsed[id]
}

export function setCollapsed(id: string, value: boolean): void {
    collapsed[id] = value
}

export function toggleCollapsed(id: string): void {
    collapsed[id] = !collapsed[id]
}

export function allCollapsed(ids: string[]): boolean {
    return ids.length > 0 && ids.every(id => collapsed[id])
}

export function setAllCollapsed(ids: string[], value: boolean): void {
    ids.forEach(id => {
        collapsed[id] = value
    })
}

/** The English dictionary is the source of truth; every other locale must supply each key. */
export type Dictionary = Record<string, string>

export type Translation<T extends Dictionary> = { readonly [K in keyof T]: string }

// crypto.randomUUID exists only in secure contexts (HTTPS/localhost); a LAN http:// URL needs the fallback.
export const newId = (): string =>
  crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)

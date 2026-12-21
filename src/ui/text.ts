/** Encode plain text only at HTML insertion points. Keep labels used by textContent unchanged. */
export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

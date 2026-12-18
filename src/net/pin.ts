/** A short-lived room locator on a trusted LAN. Four digits are not a security boundary. */
export function newPin(): string {
  const sample = new Uint16Array(1);
  do crypto.getRandomValues(sample);
  while (sample[0] >= 60000);
  return String(sample[0] % 10000).padStart(4, "0");
}

/** DNS-SD carries a matching tag, never the digits or anyone's reconnect ticket. */
export async function pinTag(pin: string): Promise<string> {
  const data = new TextEncoder().encode("wtg-room-" + pin);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash, 0, 16), (n) => n.toString(16).padStart(2, "0")).join("");
}

export const PIN_WAIT = "코드를 여러 번 잘못 입력했습니다. 30초 뒤에 다시 시도해 주세요.";

/** Both the joining device and the host (per remote address) limit repeated mistakes. */
export class PinAttempts {
  private failures = new Map<string, number[]>();
  blocked(key = "") {
    const recent = (this.failures.get(key) ?? []).filter((at) => Date.now() - at < 30000);
    if (recent.length) this.failures.set(key, recent);
    else this.clear(key);
    return recent.length >= 5;
  }
  fail(key = "") {
    if (this.blocked(key)) return;
    if (this.failures.size >= 256 && !this.failures.has(key)) this.failures.delete(this.failures.keys().next().value!);
    this.failures.set(key, [...(this.failures.get(key) ?? []), Date.now()]);
  }
  clear(key = "") {
    this.failures.delete(key);
  }
}

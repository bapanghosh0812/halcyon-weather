import { describe, expect, it } from 'vitest';
import { base64UrlDecode, base64UrlEncode, encryptPayload, generateVapidKeys, serverKeysFrom, vapidAuthorization } from './webPush.ts';

// The worked example of RFC 8291, section 5 (and Appendix A).
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

describe('web push', () => {
  it('encrypts exactly as RFC 8291’s worked example', async () => {
    const serverKeys = await serverKeysFrom(RFC.asPrivate, RFC.asPublic);
    const body = await encryptPayload(RFC.plaintext, { keys: { p256dh: RFC.uaPublic, auth: RFC.auth } }, { salt: base64UrlDecode(RFC.salt), serverKeys });
    expect(base64UrlEncode(body)).toBe(RFC.body);
  });

  it('starts every message with a fresh salt and key', async () => {
    const target = { keys: { p256dh: RFC.uaPublic, auth: RFC.auth } };
    const a = await encryptPayload('hello', target);
    const b = await encryptPayload('hello', target);
    expect(base64UrlEncode(a.slice(0, 16))).not.toBe(base64UrlEncode(b.slice(0, 16)));
    expect(a[20]).toBe(65);
  });

  it('signs a VAPID token the push service can check with the public key', async () => {
    const keys = await generateVapidKeys();
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', { ...keys, subject: 'https://halcyonweather.com' }, 1_800_000_000);
    const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, head, claims, signature, k] = match!;
    expect(k).toBe(keys.publicKey);
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(claims!))) as { aud: string; exp: number; sub: string };
    expect(payload).toEqual({ aud: 'https://fcm.googleapis.com', exp: 1_800_000_000 + 43_200, sub: 'https://halcyonweather.com' });
    const publicKey = await crypto.subtle.importKey('raw', base64UrlDecode(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, base64UrlDecode(signature!), new TextEncoder().encode(`${head}.${claims}`));
    expect(ok).toBe(true);
  });
});

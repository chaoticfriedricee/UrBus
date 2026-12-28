// Firma y verificación de JWT solo para los tests: en ejecución, los tokens
// los valida passenger-service. Cada test define su propio JWT_SECRET.
import crypto from 'node:crypto';

const encode = (value) => Buffer.from(value).toString('base64url');
const decode = (value) => Buffer.from(value, 'base64url').toString('utf8');

const createToken = ({ sub, role, issuer, audience, expiresInSeconds = 3600 }) => {
  const now = Math.floor(Date.now() / 1000);
  const header = encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = encode(JSON.stringify({
    sub, role, iss: issuer, aud: audience, iat: now, exp: now + expiresInSeconds,
  }));
  const signature = crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
};

export const verifyToken = (token) => {
  if (typeof token !== 'string') throw new Error('Token requerido.');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Token inválido.');
  const [headerPart, payloadPart, signature] = parts;
  const header = JSON.parse(decode(headerPart));
  if (header.alg !== 'HS256') throw new Error('Algoritmo JWT no permitido.');

  const expected = crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update(`${headerPart}.${payloadPart}`)
    .digest();
  const actual = Buffer.from(signature, 'base64url');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    throw new Error('Token inválido.');
  }

  const payload = JSON.parse(decode(payloadPart));
  if (!payload.sub || (payload.exp && Math.floor(Date.now() / 1000) >= payload.exp)) {
    throw new Error('Token vencido o inválido.');
  }
  if (process.env.JWT_ISSUER && payload.iss !== process.env.JWT_ISSUER) throw new Error('Emisor JWT inválido.');
  if (process.env.JWT_AUDIENCE && payload.aud !== process.env.JWT_AUDIENCE) throw new Error('Audiencia JWT inválida.');
  return payload;
};

export const signToken = (sub, role) => createToken({
  sub,
  role,
  issuer: process.env.JWT_ISSUER || 'UrBus',
  audience: process.env.JWT_AUDIENCE || 'UrBus',
});

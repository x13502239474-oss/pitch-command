import bcrypt from 'bcryptjs';
import type { FastifyRequest, FastifyReply } from 'fastify';

export interface AuthPayload {
  userId: string;
  username: string;
  email: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.status(401).send({ error: '未登录或登录已过期，请重新登录。' });
  }
}

export function getAuthUser(request: FastifyRequest): AuthPayload {
  return request.user as AuthPayload;
}

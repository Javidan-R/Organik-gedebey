// src/app/api/auth/[...nextauth]/route.ts
import NextAuth, { AuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { checkRateLimit } from '@/lib/rate-limit';
import { loginSchema } from '@/lib/auth/schemas';
import { logger } from '@/lib/logger';
import { STAFF_LOGIN_ROLES } from '@/lib/auth/staff-roles';
import { isValidUUID } from '@/lib/validation';
 
const authOptions: AuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Şifrə', type: 'password' },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const forwarded = request.headers?.['x-forwarded-for'];
        const ip = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : 'unknown';
        if (!checkRateLimit('auth:legacy-login', ip, 10, 15 * 60 * 1000).allowed) return null;
        const normalizedEmail = parsed.data.email;

        try {
          const [user] = await db
            .select()
            .from(users)
            .where(eq(users.email, normalizedEmail))
            .limit(1);

          if (!user || !user.passwordHash) {
            await bcrypt.compare(
              parsed.data.password,
              '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewFkWFfKqjBmr.f'
            );
            return null;
          }

          const isValid = await bcrypt.compare(parsed.data.password, user.passwordHash);
          if (!isValid || !user.isActive || user.isBlocked) return null;

          if (!STAFF_LOGIN_ROLES.some(role => role === user.role)) {
            return null;
          }

          return {
            id: user.id,
            email: user.email,
            name: `${user.firstName} ${user.lastName}`,
            role: user.role,
            tokenVersion: user.tokenVersion,
          };
        } catch (error) {
          logger.error('Legacy login failed', error);
          return null;
        }
      },
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 24 * 60 * 60, // 24 saat
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) return { ...token, id: user.id, role: user.role, tokenVersion: user.tokenVersion };
      if (typeof token.id !== 'string' || !isValidUUID(token.id) || !Number.isSafeInteger(token.tokenVersion)) {
        throw new Error('Invalid staff session');
      }
      const [dbUser] = await db
        .select({ tokenVersion: users.tokenVersion, role: users.role, isActive: users.isActive, isBlocked: users.isBlocked })
        .from(users)
        .where(eq(users.id, token.id))
        .limit(1);
      if (!dbUser?.isActive || dbUser.isBlocked || dbUser.tokenVersion !== token.tokenVersion ||
          !STAFF_LOGIN_ROLES.some(role => role === dbUser.role)) {
        throw new Error('Inactive staff session');
      }
      return { ...token, role: dbUser.role };
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
      }
      return session;
    },
  },
  pages: {
    signIn: '/admin/login',
    error: '/admin/login',
  },
  secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
  debug: process.env.NODE_ENV === 'development',
  logger: {
    error(code, metadata) {
      const safeMeta =
        metadata instanceof Error
          ? { message: metadata.message, stack: metadata.stack }
          : metadata !== undefined
          ? { ...metadata }
          : {};
      logger.error(`[nextauth] ${code}`, safeMeta);
    },
    warn(code) {
      logger.warn(`[nextauth] ${code}`);
    },
    debug(code, metadata) {
      if (process.env.NODE_ENV === 'development') {
        logger.debug(`[nextauth] ${code}`, { metadata });
      }
    },
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
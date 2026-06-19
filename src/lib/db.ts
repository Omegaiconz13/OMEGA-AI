import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Prisma query logging — enable with DEBUG=prisma:query for development
const prismaLogOptions = process.env.DEBUG?.includes('prisma:query')
  ? ['query' as const]
  : []

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: prismaLogOptions,
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
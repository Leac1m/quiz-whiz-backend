const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function closeDatabase() {
  await prisma.$disconnect();
}

module.exports = { prisma, closeDatabase };
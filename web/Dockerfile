FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# prisma generate tidak terhubung ke database; URL ini hanya memenuhi prisma.config.ts.
# next build butuh akses internet untuk mengunduh font Public Sans (next/font/google).
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate && npx next build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]

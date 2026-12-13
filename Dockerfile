FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts capacitor.config.ts ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=1606
ENV DB_PATH=/data/habits.sqlite
ENV DIST_DIR=/app/dist

COPY --from=builder /app/dist ./dist
COPY server ./server
RUN mkdir -p /data

EXPOSE 1606
VOLUME ["/data"]
CMD ["node", "server/index.mjs"]

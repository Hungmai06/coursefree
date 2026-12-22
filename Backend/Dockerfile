FROM node:20-alpine

WORKDIR /app

# Cài đặt thư viện hệ thống cần cho sharp & sqlite
RUN apk add --no-cache openssl libc6-compat

COPY package*.json ./
RUN npm ci --omit=dev

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src
RUN npm install -D typescript @types/node && npm run build && npm prune --omit=dev

RUN mkdir -p /app/uploads/courses

ENV NODE_ENV=production
ENV UPLOADS_DIR=/app/uploads

EXPOSE 5000
CMD ["sh", "-c", "npx prisma db push --skip-generate && npm start"]

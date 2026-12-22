FROM node:20-alpine

WORKDIR /app

# Cài đặt thư viện hệ thống cần cho sharp, sqlite và cwebp (fallback cho CPU không hỗ trợ x86-64-v2)
RUN apk add --no-cache openssl libc6-compat libwebp-tools

COPY package*.json ./
RUN npm ci --omit=dev && npm install --no-save prisma@5.22.0

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src
RUN npm install -D --no-save typescript @types/node && npm run build && npm uninstall --no-save typescript @types/node

RUN mkdir -p /app/uploads/courses

ENV NODE_ENV=production
ENV UPLOADS_DIR=/app/uploads

EXPOSE 5000
CMD ["sh", "-c", "npx prisma db push --skip-generate && npm start"]

FROM node:22-alpine

WORKDIR /app

# Cài đặt thư viện hệ thống cần cho sharp, sqlite và cwebp (fallback cho CPU không hỗ trợ x86-64-v2)
RUN apk add --no-cache openssl libc6-compat libwebp-tools

COPY package*.json ./
# Reuse completed downloads if the registry connection drops mid-install.
RUN --mount=type=cache,target=/root/.npm \
    for attempt in 1 2 3; do \
      npm ci --prefer-offline --no-audit --no-fund --maxsockets=5 && break; \
      if [ "$attempt" -eq 3 ]; then exit 1; fi; \
      sleep $((attempt * 5)); \
    done

COPY prisma ./prisma
ARG DB_PROVIDER=sqlite
ENV DB_PROVIDER=$DB_PROVIDER

COPY tsconfig.json ./
COPY src ./src
RUN if [ "$DB_PROVIDER" = "mysql" ]; then npm run build:mysql; else npm run build; fi

RUN mkdir -p /app/uploads/courses

ENV NODE_ENV=production
ENV UPLOADS_DIR=/app/uploads

EXPOSE 5000
CMD ["sh", "-c", "if [ \"$DB_PROVIDER\" = mysql ]; then exec npm start; else npx prisma db push --skip-generate && exec npm start; fi"]

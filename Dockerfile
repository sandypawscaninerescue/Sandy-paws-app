FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ENV NODE_ENV=production
RUN npx prisma generate && npm run build

ENV PORT=43123
ENV HOSTNAME=0.0.0.0
EXPOSE 43123

# DATABASE_URL and DIRECT_URL point at Postgres. Files live in Supabase Storage.
# This image does not keep a database or an upload folder on disk.
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]

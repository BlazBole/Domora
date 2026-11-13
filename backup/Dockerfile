FROM postgres:17-alpine
RUN apk add --no-cache nodejs npm tar && addgroup -g 1000 domora && adduser -D -u 1000 -G domora domora
WORKDIR /backup-app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY run.mjs restore.mjs retention.mjs ./
USER domora
ENTRYPOINT ["node","run.mjs"]

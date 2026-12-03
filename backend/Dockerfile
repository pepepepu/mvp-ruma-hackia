FROM node:24-alpine
WORKDIR /app/backend

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/tsconfig.json ./
COPY backend/src ./src
# O backend lê os CSVs em ../dadosPublicosPocos (DATA_DIR padrão)
COPY dadosPublicosPocos /app/dadosPublicosPocos

ENV NODE_ENV=production PORT=3333
EXPOSE 3333

CMD ["node", "src/server.ts"]

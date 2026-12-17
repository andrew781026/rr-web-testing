# mock-sentry: Express receiver + the built Vue viewer, served from one port.
#   docker build -t mock-sentry . && docker run -p 3001:3001 -v mock-sentry-data:/data mock-sentry
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# 子路徑部署（如 /huarongdao/）：nginx 反向代理會去掉前綴，資源網址則要帶前綴
ARG BASE=/
ENV VITE_BASE=$BASE
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001 \
    MOCK_SENTRY_DATA_DIR=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY --from=build /app/dist ./dist
# events, logs, replays and Web Vitals are kept here across restarts
VOLUME /data
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3001/api/health || exit 1
CMD ["node", "server/index.js"]

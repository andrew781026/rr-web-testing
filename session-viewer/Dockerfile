# session-viewer: the static Claude Code session viewer served by nginx (no runtime config).
#   docker build -t session-viewer . && docker run -p 8082:80 session-viewer
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# 子路徑部署（如 /session-viewer/）：nginx 反向代理會去掉前綴，資源網址則要帶前綴
ARG BASE=/
ENV VITE_BASE=$BASE
RUN npm run build

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

# storefront: the static shop served by nginx.
#   docker build -t storefront . && docker run -p 8080:80 -e SENTRY_DSN=http://public@<host>:3001/2 storefront
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# 子路徑部署（如 /storefront/）：nginx 反向代理會去掉前綴，資源網址則要帶前綴
ARG BASE=/
ENV VITE_BASE=$BASE
RUN npm run build

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/entrypoint.sh /entrypoint.sh
# where the Sentry SDK sends events; set it to the deployed mock-sentry
ENV SENTRY_DSN=""
EXPOSE 80
ENTRYPOINT ["/entrypoint.sh"]

# Build from the repository root: docker build -f src/client/Dockerfile .
# Stage 1 builds the static bundle; stage 2 serves it with nginx as a non-root user.
FROM node:24-alpine AS build

WORKDIR /app

# Dependencies first, so code changes do not reinstall them.
COPY src/client/package.json src/client/package-lock.json ./
RUN npm ci

COPY src/client ./
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine

COPY src/client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

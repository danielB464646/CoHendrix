# Build from the repository root: docker build -f src/client/Dockerfile .
# Stage 1 builds the static bundle; stage 2 serves it with nginx as a non-root user.
FROM node:24-alpine AS build

# Keep the repository layout: the client imports the Score types from src/contracts.
WORKDIR /app/src/client

# Dependencies first, so code changes do not reinstall them.
COPY src/client/package.json src/client/package-lock.json ./
RUN npm ci

COPY src/contracts /app/src/contracts
COPY tests/fixtures/contracts /app/tests/fixtures/contracts
COPY src/client ./
# VITE_* variables are read at build time; pass them with --build-arg.
ARG VITE_API_URL
ARG VITE_ACCESS_KEY
ARG VITE_EXAMPLE_SCORE
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine

COPY src/client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/src/client/dist /usr/share/nginx/html

EXPOSE 8080

# VivaWorkbench web app. Build from this repository's root:
#   docker build --build-arg VITE_API_URL=https://api.vivaworkbench.com -t vivaworkbench-web .
# VITE_* values are baked in at build time, so set them as build variables in Coolify.
FROM node:22-bookworm-slim AS build
ARG VITE_API_URL
ARG VITE_DATA_MODE=api
ENV VITE_API_URL=$VITE_API_URL VITE_DATA_MODE=$VITE_DATA_MODE
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN test -n "$VITE_API_URL" || (echo "VITE_API_URL build variable is required (the API's public address)" && exit 1)
RUN npm run build
# The security headers name this build's inline scripts and the API address (see scripts/nginx-headers.mjs).
RUN node scripts/nginx-headers.mjs dist "$VITE_API_URL" /app/nginx-snippets

FROM nginx:1.27-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/nginx-snippets /etc/nginx/snippets
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1

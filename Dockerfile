FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# The server build bundles its dependencies, so the runtime image is just Node and two folders (ADR-0005).
# Plain HTTP behind Caddy, which terminates TLS; Postgres from the PG* variables.
FROM node:26-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
USER node
EXPOSE 8080
CMD ["node", "dist-server/index.js"]

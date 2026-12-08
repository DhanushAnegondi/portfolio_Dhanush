# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
# Runtime reads: kb/ and content/ are bundled at build time or read from disk by the app.
COPY --from=build /app/kb ./kb
COPY --from=build /app/content ./content
USER node
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]

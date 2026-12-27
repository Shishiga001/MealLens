FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir .data && chown node:node .data
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/planner.js src/photo-cues.js src/labels.js src/portions.json src/common.json src/ideas.js src/packaging.js ./src/
COPY scripts/database.js ./scripts/
USER node
ENV NODE_ENV=production
ENV HOST=0.0.0.0 PORT=4173
EXPOSE 4173
CMD ["node", "server/index.js"]

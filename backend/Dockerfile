FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --chown=node:node src/ ./src/
COPY --chown=node:node migrations/ ./migrations/
COPY --chown=node:node scripts/ ./scripts/
COPY certs/supabase-root-2021.crt /app/certs/supabase-root-2021.crt
ENV NODE_EXTRA_CA_CERTS=/app/certs/supabase-root-2021.crt
USER node
EXPOSE 4000
CMD ["node", "src/server.mjs"]

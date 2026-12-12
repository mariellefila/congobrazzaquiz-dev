FROM node:24-bookworm-slim

WORKDIR /app/supabase/share-server
COPY supabase/share-server/package*.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY supabase/share-server/server.mjs supabase/share-server/score-image.mjs ./
COPY supabase/share-server/graphics/ ./graphics/
COPY images/brand/brazzaville-pont.jpg images/brand/logo-cbq.svg /app/images/brand/
COPY rebuild/asette-catégorie/*.svg /app/rebuild/asette-catégorie/
COPY rebuild/résultat/laurier-*.svg /app/rebuild/résultat/

USER 1000:1000
CMD ["node", "server.mjs"]

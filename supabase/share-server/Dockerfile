FROM node:24-bookworm-slim
WORKDIR /app
COPY server.mjs score-image.mjs ./
USER 1000:1000
CMD ["node", "server.mjs"]

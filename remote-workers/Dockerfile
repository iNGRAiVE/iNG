ARG BASE_IMAGE=node:24-slim
FROM ${BASE_IMAGE}
WORKDIR /app
COPY remote-workers/package.json ./remote-workers/package.json
RUN cd remote-workers && npm install --omit=dev
COPY remote-workers/worker.mjs ./remote-workers/worker.mjs
COPY lib/sovereign.js ./lib/sovereign.js
RUN chown -R node:node /app
USER node
EXPOSE 8080
CMD ["node","remote-workers/worker.mjs"]

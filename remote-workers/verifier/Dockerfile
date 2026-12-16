ARG BASE_IMAGE=node:24-slim
FROM ${BASE_IMAGE}
WORKDIR /app
COPY remote-workers/verifier/package.json ./remote-workers/verifier/package.json
RUN cd remote-workers/verifier && npm install --omit=dev
COPY remote-workers/verifier/measurement.mjs remote-workers/verifier/server.mjs ./remote-workers/verifier/
COPY lib/sovereign.js ./lib/sovereign.js
RUN chown -R node:node /app
USER node
EXPOSE 8080
CMD ["node","remote-workers/verifier/server.mjs"]

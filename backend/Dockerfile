FROM node:22-alpine
WORKDIR /app

# Copy the package files first: Docker caches this layer, so rebuilds
# are fast when only server.js changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js ./

# Run as a normal user instead of root
USER node
EXPOSE 3000
CMD ["node", "server.js"]

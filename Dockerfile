FROM node:26-slim

# Chromium and fonts for Puppeteer rendering; curl for Coolify's health check
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    curl \
    fonts-liberation \
    fonts-noto-color-emoji \
    && rm -rf /var/lib/apt/lists/*

# Use system Chromium instead of Puppeteer's bundled one
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

# Node 25+ no longer bundles Corepack; it provides Yarn 4.4.1
RUN npm install -g corepack && corepack enable

# Copy package manifests first for better layer caching
COPY package.json yarn.lock .yarnrc.yml ./

# Install dependencies (skip husky prepare and Puppeteer download)
RUN YARN_ENABLE_SCRIPTS=false yarn install --immutable

# Copy full source
COPY . .

# Build
RUN yarn build

# exec makes node the main process, so it receives SIGTERM and shuts down cleanly
CMD ["sh", "-c", "node --run migrate && exec node ./src/index.ts"]

FROM node:20-alpine

WORKDIR /app

# Install dependencies first (layer caching)
COPY package*.json ./
RUN npm ci --omit=dev

# Copy source
COPY src/ ./src/
COPY .env.example .env 2>/dev/null || true

# Create temp directories
RUN mkdir -p src/uploads src/generated

EXPOSE 5000

CMD ["node", "src/app.js"]

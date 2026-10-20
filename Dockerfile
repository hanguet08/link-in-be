# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build NestJS
RUN npm run build


# Stage 2: Run
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./

RUN npm ci --omit=dev

# Copy build từ stage builder
COPY --from=builder /app/dist ./dist

# Apply pending migrations on startup; never auto-sync the schema in production
ENV DB_SYNCHRONIZE=false
ENV DB_MIGRATIONS_RUN=true

# Uploaded images — mount a volume so they survive container restarts
ENV UPLOAD_DIR=/app/uploads
VOLUME ["/app/uploads"]

# Expose port
EXPOSE 3000

# Start app
CMD ["node", "dist/main.js"]

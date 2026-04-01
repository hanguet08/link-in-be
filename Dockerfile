# Stage 1: Build
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY . .

# Build NestJS
RUN npm run build


# Stage 2: Run
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install --only=production

# Copy build từ stage builder
COPY --from=builder /app/dist ./dist

# Expose port
EXPOSE 5432

# Start app
CMD ["node", "dist/main.js"]
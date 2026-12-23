FROM oven/bun:1

WORKDIR /app

# Install dependencies
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Copy source code
COPY . .

# Build the frontend (if your package.json has a build script)
RUN bun run build

# Cloud Run defaults to port 8080
ENV PORT=8080
EXPOSE 8080

# Start the server
CMD ["bun", "run", "server.ts"]

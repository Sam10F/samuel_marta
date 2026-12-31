FROM node:24-alpine
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.31.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
ENV HOST=0.0.0.0
ENV PORT=8080
ENV NITRO_HOST=0.0.0.0
ENV NITRO_PORT=8080
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]

FROM node:22-alpine AS builder

ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

WORKDIR /app

COPY package.json package-lock.json ./

# Ensure a clean install of node_modules and then build
RUN rm -rf node_modules
RUN npm ci

COPY . ./

RUN echo $(date +%s) > /tmp/build_timestamp
RUN npm run build

FROM node:22-alpine AS production

WORKDIR /app

COPY --from=builder /app ./

RUN npm ci --omit-dev

EXPOSE 3000

CMD ["npm", "start"]
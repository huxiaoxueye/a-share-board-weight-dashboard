FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY server ./server
COPY web/dist ./web/dist

ENV NODE_ENV=production \
    PORT=3000 \
    TZ=Asia/Shanghai

EXPOSE 3000

CMD ["node", "server/index.js"]

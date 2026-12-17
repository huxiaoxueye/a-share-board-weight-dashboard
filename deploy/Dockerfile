FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY server ./server
COPY web/dist ./web/dist
# 同花顺概念板块与成分股名单：镜像构建前先在宿主机运行 node standalone/gen-data.mjs 生成
COPY standalone/board-data.json ./standalone/board-data.json

ENV NODE_ENV=production \
    PORT=3000 \
    TZ=Asia/Shanghai

EXPOSE 3000

CMD ["node", "server/index.js"]

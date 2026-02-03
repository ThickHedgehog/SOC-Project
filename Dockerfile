FROM node:18-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install --production

COPY src/ ./src/

EXPOSE 3001 3002 4000 50051

CMD ["node", "start-services.js"]

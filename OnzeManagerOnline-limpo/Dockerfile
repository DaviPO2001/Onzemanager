FROM node:22-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

EXPOSE 4178

CMD ["node", "--import", "dd-trace/initialize.mjs", "server.mjs"]

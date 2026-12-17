FROM node:20-slim AS build
# El primer DNS del servidor (9.9.9.9) no responde y cada consulta tardaba 5 s:
# pnpm install se caía por timeout. Con esto glibc alterna y espera 1 s máx.
ENV RES_OPTIONS="rotate timeout:1 attempts:2"
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN npm install -g pnpm@10.5.2

ARG VITE_BASEURL
ENV VITE_BASEURL=${VITE_BASEURL}

ARG VITE_TESTING
ENV VITE_TESTING=${VITE_TESTING}

WORKDIR /app
COPY . .

RUN pnpm install

RUN pnpm run build

FROM nginx

COPY --from=build /app/build /usr/share/nginx/html

EXPOSE 80

COPY nginx.conf /etc/nginx/nginx.conf

CMD ["nginx", "-g", "daemon off;"]

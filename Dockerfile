# The whole app in one image: the server, with the web app beside it. The models run elsewhere.
FROM rust:1.101-slim-trixie AS tools
RUN rustup target add wasm32-unknown-unknown && cargo install wasm-bindgen-cli --version 0.2.132 --locked
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY crates crates

FROM tools AS server
RUN cargo build --release --locked -p tong-server

FROM tools AS rules
RUN cargo build --locked -p tong-wasm --target wasm32-unknown-unknown --profile wasm \
 && wasm-bindgen --target web --out-dir /wasm target/wasm32-unknown-unknown/wasm/tong_wasm.wasm

FROM node:24-trixie-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web ./
# This image is how Tong goes online, and the privacy page promises an address to write to.
RUN grep -Eq "contact: string = '[^' ]+@[^' ]+'" src/lib/contact.ts || { echo "Set a real contact address in web/src/lib/contact.ts before putting Tong online." >&2; exit 1; }
COPY --from=rules /wasm src/lib/wasm
RUN npm run build

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* \
 && useradd --system --no-create-home tong && install -d -o tong -m 700 /audio
COPY --from=server /app/target/release/tong-server /usr/local/bin/
COPY --from=web /app/web/build /web
# Recordings wait here for their recap, then they're deleted. Don't put this on a disk that gets backed up.
ENV WEB_DIR=/web AUDIO_DIR=/audio PORT=10000
USER tong
EXPOSE 10000
CMD ["tong-server"]

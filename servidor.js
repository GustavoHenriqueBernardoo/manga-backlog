"use strict";

const { createServer } = require("node:http");
const { createReadStream } = require("node:fs");
const { join } = require("node:path");
const { spawn } = require("node:child_process");

const host = "127.0.0.1";
const porta = 43295;
const endereco = `http://${host}:${porta}/`;
const tipos = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
};
const arquivos = new Set([
  "index.html", "estilo.css", "app.js", "importar-v2.js", "capas.js", "contagens.js",
  "vendor/fflate.js", "capas/death-note-vol-1.jpg", "capas/hunter-x-hunter-vol-1.jpg",
]);

const servidor = createServer((pedido, resposta) => {
  const arquivo = pedido.url === "/" ? "index.html" : pedido.url.slice(1);
  if (pedido.method !== "GET" || !arquivos.has(arquivo)) {
    resposta.writeHead(404).end();
    return;
  }

  const fluxo = createReadStream(join(__dirname, arquivo));
  fluxo.once("error", () => {
    if (resposta.headersSent) resposta.destroy();
    else resposta.writeHead(404).end();
  });
  fluxo.once("open", () => {
    resposta.writeHead(200, {
      "Content-Type": tipos[arquivo.slice(arquivo.lastIndexOf("."))],
      "Cache-Control": "no-store",
      "X-Manga-Backlog": "local",
    });
    fluxo.pipe(resposta);
  });
  resposta.once("close", () => fluxo.destroy());
});

const abrir = process.argv.includes("--abrir");
servidor.on("error", async (erro) => {
  if (erro.code === "EADDRINUSE" && abrir) {
    try {
      const resposta = await fetch(endereco, { signal: AbortSignal.timeout(1500) });
      if (resposta.ok && resposta.headers.get("X-Manga-Backlog") === "local") {
        abrirNavegador();
        return;
      }
    } catch {
      // A porta pertence a outro programa ou não respondeu.
    }
  }
  console.error(`Não consegui iniciar o Manga Backlog em ${endereco}: ${erro.message}`);
  process.exitCode = 1;
});

servidor.listen(porta, host, () => {
  console.log(`Manga Backlog: ${endereco}`);
  console.log("Deixe esta janela aberta enquanto usa o app.");
  if (abrir) abrirNavegador();
});

function abrirNavegador() {
  const navegador = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", endereco], {
    stdio: "ignore",
    windowsHide: true,
  });
  navegador.on("error", () => console.error(`Abra manualmente ${endereco} no navegador.`));
  navegador.unref();
}

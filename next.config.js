const path = require('path')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Gera um servidor Node autossuficiente em .next/standalone para rodar em
  // container Docker (deploy UFN). Ignorado/benigno na Vercel.
  output: 'standalone',
  // Fixa a raiz do tracing no próprio projeto, para que o standalone fique em
  // .next/standalone/server.js (evita aninhamento causado por lockfiles acima
  // do diretório, como no ambiente de worktree).
  outputFileTracingRoot: path.join(__dirname),
}

module.exports = nextConfig

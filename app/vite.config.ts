import react from '@vitejs/plugin-react'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { CACHE_PREFIX } from './src/sw/route.ts'

/**
 * A content security policy for the built page, as a meta tag: GitHub Pages
 * cannot send headers. Scripts, styles, fonts and images come only from the
 * app itself, and the only other site it talks to is its Supabase project,
 * so an injected script has nowhere to send what it reads. The development
 * server is left alone: it injects scripts and styles of its own.
 */
function contentSecurityPolicy(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml(html) {
      if (supabaseUrl === undefined || supabaseUrl === '') throw new Error('VITE_SUPABASE_URL is not set, so the build has no Supabase address for its policy')
      const policy = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "font-src 'self'",
        "img-src 'self' data:",
        "manifest-src 'self'",
        `connect-src 'self' ${new URL(supabaseUrl).origin}`,
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; ')
      // The connection to Supabase (DNS, TCP, TLS) opens while the scripts download, not after they run.
      const origin = new URL(supabaseUrl).origin
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />\n    <link rel="preconnect" href="${origin}" crossorigin />`,
      )
    },
  }
}

/**
 * When this deploy was committed, as a meta tag in the page: the menu's foot shows it, so a cook can tell
 * which version a phone has. In the page, not the bundle, so a commit that changes no code renames no file.
 */
function deployStamp(): Plugin {
  return {
    name: 'deploy-stamp',
    transformIndexHtml() {
      const at = execFileSync('git', ['log', '-1', '--format=%cI'], { encoding: 'utf8' }).trim()
      if (Number.isNaN(Date.parse(at))) throw new Error(`git did not say when the last commit was made: "${at}"`)
      return [{ tag: 'meta', attrs: { name: 'deployed', content: at }, injectTo: 'head' }]
    },
  }
}

/**
 * The files of public/ the app shell keeps: the fonts, the page's icon and the manifest. Not the licenses
 * beside the fonts, and not the PNG icons, which the phone reads once, as the app is added to the home
 * screen, and the page never asks for.
 */
const SHELL_PUBLIC = /\.(woff2|svg|webmanifest)$/

/** The chunks the build is split into (`codeSplitting` below), besides the app's own code. */
const CHUNKS = ['supabase', 'curriculum', 'react']

/**
 * The service worker (src/sw/worker.ts), built into sw.js beside the page,
 * with the files of this deploy it keeps and a cache named from all of them:
 * the page's text, the hashed names of the scripts and styles (a hashed name
 * is its content), and the contents of the public files, whose names carry no
 * hash. Any change to any of them is a new cache name, so a new sw.js, which
 * the phone installs on its next online open (src/sw/route.ts says how the
 * worker answers meanwhile). Built only by `vite build`: the development
 * server has no worker.
 */
function appShell(): Plugin {
  let root = ''
  let publicDir = ''
  return {
    name: 'app-shell',
    apply: 'build',
    // After the page is written into the bundle, so its text is part of the cache name.
    enforce: 'post',
    configResolved(config) {
      root = config.root
      publicDir = config.publicDir
    },
    buildStart() {
      this.emitFile({ type: 'chunk', id: resolve(root, 'src/sw/worker.ts'), fileName: 'sw.js' })
    },
    generateBundle(_options, bundle) {
      const worker = bundle['sw.js']
      if (worker?.type !== 'chunk') throw new Error('The build has no sw.js chunk')
      const page = bundle['index.html']
      if (page?.type !== 'asset') throw new Error('The build has no index.html for the service worker to keep')
      if (worker.imports.length > 0 || worker.dynamicImports.length > 0) {
        throw new Error(`sw.js imports other chunks (${[...worker.imports, ...worker.dynamicImports].join(', ')}): a service worker must be one file`)
      }
      const built = Object.keys(bundle)
        .filter((name) => name !== 'sw.js' && name !== 'index.html')
        .toSorted()
      // The split is one option of the bundler's: renamed in an update, the build would pass and ship one file,
      // and every deploy would cost a phone the libraries again.
      for (const chunk of CHUNKS) {
        if (!built.some((name) => name.startsWith(`assets/${chunk}-`))) throw new Error(`The build has no ${chunk} chunk: its code was not split off`)
      }
      const kept = publicFiles(publicDir)
      const hash = createHash('sha256').update(page.source)
      for (const name of built) hash.update(`\0${name}`)
      for (const file of kept) hash.update(`\0${file}\0`).update(readFileSync(join(publicDir, file)))
      const cache = `${CACHE_PREFIX}${hash.digest('hex').slice(0, 16)}`
      // '' is the page: the scope's own address, which is what an installed app opens.
      const shell = { cache, files: ['', ...built, ...kept] }
      worker.code = `const SHELL = ${JSON.stringify(shell)};\n${worker.code}`
    },
  }
}

/** The public files the shell keeps, as paths under public/ with forward slashes, sorted. */
function publicFiles(publicDir: string): string[] {
  if (publicDir === '') throw new Error('The build has no public folder for the app shell')
  return readdirSync(publicDir, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => SHELL_PUBLIC.test(file))
    .toSorted()
}

// base matches the GitHub Pages path: https://rowanflynnpilot.github.io/first-course/
export default defineConfig(({ mode }) => ({
  base: '/first-course/',
  plugins: [react(), contentSecurityPolicy(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL), deployStamp(), appShell()],
  build: {
    rolldownOptions: {
      output: {
        // The libraries change far less often than the app, so each gets its own
        // file that the phone keeps cached across deploys.
        codeSplitting: {
          groups: [
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            // The recipes change often while they are revised from real cooks, the code less often: apart, a
            // code change does not re-download the recipes. A recipe edit still renames the app's own chunk,
            // which imports this one by its hashed name, but never React or Supabase.
            { name: 'curriculum', test: /src[\\/]curriculum[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
}))

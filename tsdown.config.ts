import { defineConfig } from 'tsdown'

const id = '@deepseek-ai/dsh-arch-tutor'

const nodeConfig = {
  name: `${id}/node`,
  entry: {
    index: 'src/index.ts',
    invariant: 'src/invariant.ts',
    types: 'src/types.ts',
  },
  outDir: 'lib',
  format: 'esm',
  platform: 'node',
  target: 'node22',
  dts: false,
  clean: false,
  sourcemap: true,
  external: [
    '@deepseek-ai/cordis',
    '@deepseek-ai/dsh-brand',
    '@deepseek-ai/dsh-invariants',
    '@deepseek-ai/dsh-client-runtime',
    'typescript',
  ],
  outputOptions: {
    entryFileNames: '[name].js',
  },
}

const clientConfig = {
  name: `${id}/client`,
  entry: { client: 'src/client/index.tsx' },
  outDir: 'lib',
  format: 'cjs',
  platform: 'browser',
  target: 'es2024',
  dts: false,
  clean: false,
  sourcemap: true,
  external: [
    'react',
    'react-dom',
    'react-dom/client',
    'react/jsx-runtime',
    '@deepseek-ai/cordis',
    '@deepseek-ai/dsh-client-runtime',
  ],
  outputOptions: {
    entryFileNames: 'client.js',
    banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(id)}, factory: (require) => {`,
    footer: 'return module.exports; } });',
    intro: 'var module = { exports: {} }; var exports = module.exports;',
  },
}

export default defineConfig(({ env }) => {
  const face = env?.DSH_BUILD_FACE
  if (face === 'host') return [nodeConfig]
  if (face === 'client') return [clientConfig]
  return [nodeConfig, clientConfig]
})

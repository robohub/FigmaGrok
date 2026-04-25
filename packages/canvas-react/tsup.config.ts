import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: {
    resolve: true,
  },
  sourcemap: true,
  clean: true,
  target: 'es2022',
  treeshake: true,
  splitting: false,
  external: [
    'react',
    'react/jsx-runtime',
    'react-dom',
    'react-konva',
    'konva',
    'zustand',
    'zustand/shallow',
    'immer',
    '@yourname/canvas-core',
    'lucide-react',
  ],
})

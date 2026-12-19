import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    process.env.REACT_COMPILER !== 'off' && babel({
      presets: [reactCompilerPreset({
        logger: process.env.REACT_COMPILER === 'log' ? {
          logEvent(filename, event) {
            if (event.kind === 'CompileSuccess') console.log(filename, event.fnName)
            else console.log(filename, JSON.stringify(event))
          },
        } : null,
      })],
    }),
    tailwindcss(),
  ],
})

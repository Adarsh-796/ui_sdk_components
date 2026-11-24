import { useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'

function App() {
  const [count, setCount] = useState(0)

  return (
    <main className="mx-auto flex min-h-svh max-w-6xl flex-col border-x border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
      <section className="flex flex-1 flex-col items-center justify-center gap-6 px-5 py-12 text-center">
        <div className="relative">
          <img src={heroImg} width="170" height="179" alt="" />
          <img src={reactLogo} className="absolute inset-x-0 top-8 mx-auto h-7 -rotate-12" alt="React logo" />
          <img src={viteLogo} className="absolute inset-x-0 top-[107px] mx-auto h-7 rotate-12" alt="Vite logo" />
        </div>
        <div>
          <h1 className="mb-4 text-4xl font-medium tracking-tight text-zinc-950 sm:text-5xl dark:text-white">
            Get started
          </h1>
          <p>
            Edit <code>src/App.tsx</code> and save to test <code>HMR</code>
          </p>
        </div>
        <button
          type="button"
          className="rounded-md bg-violet-100 px-3 py-1.5 font-mono text-violet-700 hover:bg-violet-200 focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-violet-950 dark:text-violet-300"
          onClick={() => setCount((count) => count + 1)}
        >
          Count is {count}
        </button>
      </section>

      <section className="grid border-t border-zinc-200 md:grid-cols-2 dark:border-zinc-800">
        <div className="border-b border-zinc-200 p-6 md:border-r md:border-b-0 md:p-8 dark:border-zinc-800">
          <svg className="mb-4 size-6" role="presentation" aria-hidden="true">
            <use href="/icons.svg#documentation-icon"></use>
          </svg>
          <h2 className="mb-2 text-2xl font-medium text-zinc-950 dark:text-white">Documentation</h2>
          <p>Your questions, answered</p>
          <ul className="mt-6 flex flex-wrap gap-4 [&_a]:inline-flex [&_a]:items-center [&_a]:gap-2 [&_a:hover]:underline [&_img]:h-4">
            <li>
              <a href="https://vite.dev/" target="_blank">
                <img src={viteLogo} alt="" />
                Explore Vite
              </a>
            </li>
            <li>
              <a href="https://react.dev/" target="_blank">
                <img src={reactLogo} alt="" />
                Learn more
              </a>
            </li>
          </ul>
        </div>
        <div className="p-6 md:p-8">
          <svg className="mb-4 size-6" role="presentation" aria-hidden="true">
            <use href="/icons.svg#social-icon"></use>
          </svg>
          <h2 className="mb-2 text-2xl font-medium text-zinc-950 dark:text-white">Connect with us</h2>
          <p>Join the Vite community</p>
          <ul className="mt-6 flex flex-wrap gap-4 [&_a]:inline-flex [&_a]:items-center [&_a]:gap-2 [&_a:hover]:underline [&_svg]:size-4">
            <li>
              <a href="https://github.com/vitejs/vite" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#github-icon"></use>
                </svg>
                GitHub
              </a>
            </li>
            <li>
              <a href="https://chat.vite.dev/" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#discord-icon"></use>
                </svg>
                Discord
              </a>
            </li>
            <li>
              <a href="https://x.com/vite_js" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#x-icon"></use>
                </svg>
                X.com
              </a>
            </li>
            <li>
              <a href="https://bsky.app/profile/vite.dev" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#bluesky-icon"></use>
                </svg>
                Bluesky
              </a>
            </li>
          </ul>
        </div>
      </section>
    </main>
  )
}

export default App

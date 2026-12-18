import { MuteButton } from "./components/ui/mute-button";

function App() {
  return (
    <main className="mx-auto flex min-h-svh max-w-6xl flex-col border-x border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
      <section className="flex flex-1 flex-col items-center justify-center gap-6 px-5 py-12 text-center">
        <MuteButton className="rounded-md border border-black bg-white px-5 py-2 font-medium text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 aria-pressed:bg-black aria-pressed:text-white dark:border-white">
          Mute
        </MuteButton>
      </section>
    </main>
  );
}

export default App;

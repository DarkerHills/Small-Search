import { useState } from 'react'
import { howItWorksVideoUrl } from '../content'
import { PlayIcon } from './icons'
import { Section } from './Section'

const isFile = (url: string) => /\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(url)

export function HowItWorks() {
  const [playing, setPlaying] = useState(false)
  const url = howItWorksVideoUrl

  return (
    <Section id="how-it-works">
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-3xl/10 font-medium tracking-[-0.02em] text-fg sm:text-4xl/11">
          How does small search work?
        </h2>
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-sunken">
          {playing && url ? (
            isFile(url) ? (
              <video src={url} controls autoPlay className="absolute inset-0 size-full" />
            ) : (
              <iframe
                src={url}
                title="How Small Search works"
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                className="absolute inset-0 size-full"
              />
            )
          ) : url ? (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              className="absolute inset-0 grid place-items-center text-fg"
              aria-label="Play video: how Small Search works"
            >
              <PlayIcon className="size-12 transition-transform hover:scale-110 sm:size-16" />
            </button>
          ) : (
            <div className="absolute inset-0 grid place-items-center text-fg">
              <PlayIcon className="size-12 sm:size-16" />
              <span className="sr-only">Video coming soon</span>
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}

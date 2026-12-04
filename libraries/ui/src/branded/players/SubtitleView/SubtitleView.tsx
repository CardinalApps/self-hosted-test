import { cn } from '../../forms/recipes'

export type SubtitleViewProps = {
  // The cues showing now, each one box.
  cues: string[],
  className?: string,
}

/*
  Subtitles drawn by the app, as the TV draws them: centred lines in white on dark boxes, sized with
  the picture rather than the page. Placed above the transport, they rise when it comes up.
*/
export const SubtitleView = ({ cues, className }: SubtitleViewProps) => {
  if (!cues.length) {
    return null
  }

  return (
    <div data-testid="player-subtitles" aria-live="off" className={cn('pointer-events-none flex flex-col items-center gap-2xs px-m pb-m', className)}>
      {cues.map((text, index) => (
        <p
          key={`${index}:${text}`}
          className="m-0 max-w-[min(90%,70rem)] whitespace-pre-line rounded-card bg-scrim px-s py-[0.1em] text-center text-[clamp(1.125rem,4vmin,3rem)] leading-[1.3] font-medium text-text"
        >
          {text}
        </p>
      ))}
    </div>
  )
}

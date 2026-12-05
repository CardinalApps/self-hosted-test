/*
  Stand-in for the playback sidebar (queue, recently played, visualizer), filled by the sidebar
  lane. The shell places the column and draws its edge; this is what goes in it.
*/
export const PlaybackSidebar = () => (
  <div data-testid="playback-sidebar" className="flex flex-1 flex-col gap-m overflow-y-auto p-s">
    <span aria-hidden="true" className="aspect-square w-full bg-surface-hover" />
  </div>
)

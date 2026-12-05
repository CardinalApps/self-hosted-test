import { useGetMusicTracksQuery } from '@cardinalapps/ui/src/store/apis/musicTracks'

/**
 * Whether the server has indexed any music at all, across every library: the probe Listen Now,
 * History and the playback sidebar each make (one track, no library filter), which RTK shares. The playback sidebars in libraries/ui make the same call.
 * `known` stays false until the server has answered, so a slow reply flashes nothing.
 */
export const useHasIndexedMusic = () => {
  const { data, isSuccess } = useGetMusicTracksQuery({ take: 1 })
  const tracks = Array.isArray(data) ? data[0] : []

  return { hasIndexedMusic: !!tracks?.length, known: isSuccess }
}

import {
  Entity,
  Column,
  Index,
  OneToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { ACTIVE_ROWS, BaseEntity } from '../../entities/base.entity'
import { File } from '../indexing/entities/file.entity'
import { VideoStream } from './video-stream.entity'
import { VideoChapter } from './video-chapter.entity'
import { VideoMetadata } from './video-metadata.entity'
import { CinemaVideo } from '../cinema/cinema-video.entity'

export type VideoContainer = 'matroska' | 'webm' | 'mp4' | 'quicktime' | 'avi' | 'mpegts' | 'asf' | 'flv' | 'mpeg'

export type VideoProbeProviderName = 'header' | 'ffprobe'

/**
 * The technical facts of one video file: what is in the container. Shared by every library
 * that holds video (Cinema first; Photos and Music later). What the file *means* in a
 * library lives on the link rows (CinemaVideo, and later Photo.video / MusicTrack.video).
 */
@Entity()
@Index(['file'])
@Index(['createdAt'])
@Index('idx_video_active_file_id', ['file'], { where: ACTIVE_ROWS })
export class Video extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  videoId: string

  /*
    Owning side on purpose. File.photo carries a @JoinColumn on the inverse side too, which
    created an unused file.photo_id column; File.video must stay a plain inverse relation.
  */
  @OneToOne(() => File, (file) => file.video, { onDelete: 'CASCADE' })
  @JoinColumn()
  file: File

  @OneToMany(() => VideoStream, (stream) => stream.video, { onDelete: 'CASCADE' })
  streams?: VideoStream[]

  @OneToMany(() => VideoChapter, (chapter) => chapter.video, { onDelete: 'CASCADE' })
  chapters?: VideoChapter[]

  @OneToMany(() => VideoMetadata, (metadata) => metadata.video, { onDelete: 'CASCADE' })
  metadata?: VideoMetadata[]

  // Inverse side only: CinemaVideo owns the join column
  @OneToOne(() => CinemaVideo, (cinemaVideo) => cinemaVideo.video)
  cinemaVideo?: CinemaVideo

  @Column({ type: 'text' })
  container: VideoContainer

  @Column({ type: 'float', nullable: true })
  durationSeconds?: number

  @Column({ type: 'integer', nullable: true })
  width?: number

  @Column({ type: 'integer', nullable: true })
  height?: number

  // Degrees clockwise from the container's track matrix (phone videos are stored rotated)
  @Column({ type: 'integer', default: 0 })
  rotation: number

  @Column({ type: 'float', nullable: true })
  frameRate?: number

  @Column({ nullable: true })
  videoCodec?: string

  // RFC 6381 string when known (avc1.640028); null until the ffprobe provider fills it
  @Column({ nullable: true })
  videoCodecString?: string

  @Column({ type: 'integer', nullable: true })
  bitDepth?: number

  @Column({ nullable: true })
  hdrFormat?: string

  // Codec of the default audio track
  @Column({ nullable: true })
  audioCodec?: string

  @Column({ type: 'integer', nullable: true })
  audioChannels?: number

  @Column({ type: 'float', nullable: true })
  bitrate?: number

  // The container's own title tag, never used for identity
  @Column({ nullable: true })
  title?: string

  @Column({ default: false })
  hasEmbeddedArtwork: boolean

  @Column({ type: 'text' })
  probeProvider: VideoProbeProviderName

  // Bumped by a provider when its output changes shape, so re-probe jobs can find stale rows
  @Column({ type: 'integer' })
  probeVersion: number

  @Column()
  probedAt: Date
}

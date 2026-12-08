import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm'

import { ACTIVE_ROWS, BaseEntity } from '../../entities/base.entity'
import { UuidColumn } from '../../decorators/UuidColumn.decorator'
import { Photo } from  '../photo/photo.entity'
import { PhotoAlbum } from  './photo-album.entity'

@Entity()
@Index('idx_photo_album_entry_active_photo_album_id', ['photoAlbum'], { where: ACTIVE_ROWS })
@Index('idx_photo_album_entry_active_photo_id', ['photo'], { where: ACTIVE_ROWS })
export class PhotoAlbumEntry extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  photoAlbumEntryId: string

  @ManyToOne(() => Photo, (photo) => photo.photoAlbumEntries, { onDelete: 'CASCADE' })
  @JoinColumn()
  photo: Photo

  @ManyToOne(() => PhotoAlbum, (photoAlbum) => photoAlbum.entries, { onDelete: 'CASCADE' })
  @JoinColumn()
  photoAlbum: PhotoAlbum

  @Column({ default: false })
  featured: boolean
}

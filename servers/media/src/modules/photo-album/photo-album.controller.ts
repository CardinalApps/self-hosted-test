import {
  Controller,
  Body,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Query,
  NotFoundException,
  Param,
  InternalServerErrorException,
} from '@nestjs/common'
import {
  ApiTags,
  ApiParam,
} from '@nestjs/swagger'

import { PhotoAlbum, PhotoAlbumComputed } from './photo-album.entity'
import { PhotoAlbumEntry } from './photo-album-entry.entity'
import { PhotoAlbumService } from './photo-album.service'
import { PhotoAlbumEntryService } from './photo-album-entry.service'
import { PhotoAlbumEntriesResult } from './types'

import { GetPhotoAlbumsDto } from './dtos/GetPhotoAlbums.dto'
import { PhotoAlbumIdParamDto } from './dtos/PhotoAlbumIdParam.dto'
import { GetPhotoAlbumEntriesDto } from './dtos/GetPhotoAlbumEntries.dto'
import { PhotoAlbumEntriesBodyDto, SetFeaturedPhotoBodyDto } from './dtos/PhotoAlbumEntries.dto'
import { CreatePhotoAlbumDto } from './dtos/CreatePhotoAlbum.dto'
import { UpdatePhotoAlbumBodyDto } from './dtos/UpdatePhotoAlbum.dto'

import { EventService } from '../event/event.service'
import { PhotoAlbumEvents } from './events'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'

const photoAlbumIdParam = {
  name: 'id',
  type: String,
  description: 'The photo album to address, given as either its numeric row ID or its UUID album ID.',
}

@Controller()
@ApiTags('Photo Albums')
export class PhotoAlbumController {
  constructor(
    private readonly photoAlbumService: PhotoAlbumService,
    private readonly photoAlbumEntryService: PhotoAlbumEntryService,
    private readonly eventService: EventService,
  ) {}

  /**
   * Resolves an album identifier to the album, or throws the 404.
   */
  private async requireAlbum(id: string, includePhotos = false): Promise<PhotoAlbum> {
    const photoAlbum = await this.photoAlbumService.getPhotoAlbum(id, includePhotos)

    if (!photoAlbum) {
      throw new NotFoundException()
    }

    return photoAlbum
  }

  /**
   * Get a photo album.
   */
  @Get('/photo-album/:id')
  @StandardEndpoint({
    summary: 'Get a single photo album.',
    capabilities: ['PhotoAlbums.Read'],
  })
  @ApiParam(photoAlbumIdParam)
  async getPhotoAlbum(@Param() { id }: PhotoAlbumIdParamDto): Promise<PhotoAlbumComputed> {
    const photoAlbum = await this.requireAlbum(id) as PhotoAlbumComputed
    const aggregate = (await this.photoAlbumService.getAlbumAggregates([photoAlbum.id])).get(photoAlbum.id)

    photoAlbum.numEntries = aggregate?.numEntries || 0
    photoAlbum.size = aggregate?.size || 0

    return photoAlbum
  }

  /**
   * Get photo albums.
   */
  @Get('/photo-albums')
  @StandardEndpoint({
    summary: 'Get your photo albums.',
    capabilities: ['PhotoAlbums.Read'],
  })
  async getPhotoAlbums(@Query() query: GetPhotoAlbumsDto): Promise<[PhotoAlbumComputed[], number]> {
    return await this.photoAlbumService.getPhotoAlbums(query)
  }

  /**
   * Endpoint optimized just for counting photo albums.
   */
  @Get('/photo-albums/count')
  @StandardEndpoint({
    summary: 'Count your photo albums.',
    capabilities: ['PhotoAlbums.Read'],
  })
  async countPhotoAlbums(): Promise<number> {
    return await this.photoAlbumService.countPhotoAlbums()
  }

  /**
   * Creates a new photo album.
   */
  @Post('/photo-album')
  @StandardEndpoint({
    summary: 'Create a new photo album.',
    capabilities: ['PhotoAlbums.Create'],
  })
  async createPhotoAlbum(@Body() { name }: CreatePhotoAlbumDto): Promise<PhotoAlbum> {
    const created = await this.photoAlbumService.createPhotoAlbum(name)
    this.eventService.emitPublic(PhotoAlbumEvents.PHOTO_ALBUM_CREATED, created as unknown as Record<string, unknown>)
    return created
  }

  /**
   * Updates a photo album.
   */
  @Patch('/photo-album/:id')
  @StandardEndpoint({
    summary: 'Update a photo album.',
    capabilities: ['PhotoAlbums.Update'],
  })
  @ApiParam(photoAlbumIdParam)
  async updatePhotoAlbum(
    @Param() { id }: PhotoAlbumIdParamDto,
    @Body() body: UpdatePhotoAlbumBodyDto,
  ): Promise<PhotoAlbum> {
    const photoAlbum = await this.requireAlbum(id)

    const updated = await this.photoAlbumService.updatePhotoAlbum(photoAlbum.id, body)
    this.eventService.emitPublic(PhotoAlbumEvents.PHOTO_ALBUM_UPDATED, updated as unknown as Record<string, unknown>)

    return updated
  }

  /**
   * Deletes a photo album and the entry entities. Does not delete the original photos.
   */
  @Delete('/photo-album/:id')
  @StandardEndpoint({
    summary: 'Delete a photo album.',
    capabilities: ['PhotoAlbums.Delete'],
  })
  @ApiParam(photoAlbumIdParam)
  async deletePhotoAlbum(@Param() { id }: PhotoAlbumIdParamDto): Promise<void> {
    const photoAlbum = await this.requireAlbum(id)

    const deleted = await this.photoAlbumService.deletePhotoAlbums(photoAlbum.id)
    if (!deleted) throw new InternalServerErrorException()

    this.eventService.emitPublic(PhotoAlbumEvents.PHOTO_ALBUM_DELETED, { deleted })
  }

  /**
   * Get entries from a photo album.
   */
  @Get('/photo-album/:id/entries')
  @StandardEndpoint({
    summary: 'Get photo album entries.',
    capabilities: ['PhotoAlbums.Read'],
  })
  @ApiParam(photoAlbumIdParam)
  async getPhotoAlbumEntries(
    @Param() { id }: PhotoAlbumIdParamDto,
    @Query() query: GetPhotoAlbumEntriesDto,
  ): Promise<[PhotoAlbumEntry[], number]> {
    const photoAlbum = await this.requireAlbum(id)

    return await this.photoAlbumEntryService.getPhotoAlbumEntries(photoAlbum.id, query)
  }

  /**
   * Puts a set of photos into a photo album.
   */
  @Post('/photo-album/:id/entries')
  @StandardEndpoint({
    summary: 'Add photos to a photo album.',
    description: 'Photos already in the album, and photo IDs that address nothing, are reported as skipped rather than rejected.',
    capabilities: ['PhotoAlbums.Update'],
  })
  @ApiParam(photoAlbumIdParam)
  async addPhotoAlbumEntries(
    @Param() { id }: PhotoAlbumIdParamDto,
    @Body() { photos }: PhotoAlbumEntriesBodyDto,
  ): Promise<PhotoAlbumEntriesResult> {
    const photoAlbum = await this.requireAlbum(id)

    const { added, skipped } = await this.photoAlbumEntryService.addEntriesToPhotoAlbum(photoAlbum.id, photos)
    const numEntries = await this.photoAlbumEntryService.countPhotoAlbumEntries(photoAlbum.id)

    if (added) {
      this.eventService.emitPublic(PhotoAlbumEvents.PHOTOS_ADDED_TO_ALBUM, { photoAlbumId: photoAlbum.photoAlbumId, photos, added })
    }

    return { added, skipped, numEntries }
  }

  /**
   * Takes a set of photos back out of a photo album. Does not delete the
   * photos themselves.
   */
  @Delete('/photo-album/:id/entries')
  @StandardEndpoint({
    summary: 'Remove photos from a photo album.',
    description: 'Photos that are not in the album are ignored. Removing the featured photo promotes another of the album\'s photos in its place.',
    capabilities: ['PhotoAlbums.Update'],
  })
  @ApiParam(photoAlbumIdParam)
  async removePhotoAlbumEntries(
    @Param() { id }: PhotoAlbumIdParamDto,
    @Body() { photos }: PhotoAlbumEntriesBodyDto,
  ): Promise<PhotoAlbumEntriesResult> {
    const photoAlbum = await this.requireAlbum(id)

    const removed = await this.photoAlbumEntryService.removePhotosFromPhotoAlbum(photoAlbum.id, photos)
    const numEntries = await this.photoAlbumEntryService.countPhotoAlbumEntries(photoAlbum.id)

    if (removed) {
      this.eventService.emitPublic(PhotoAlbumEvents.PHOTOS_REMOVED_FROM_ALBUM, { photoAlbumId: photoAlbum.photoAlbumId, photos, removed })
    }

    return { removed, numEntries }
  }

  /**
   * Sets the album's featured photo, which is a singleton.
   */
  @Put('/photo-album/:id/featured')
  @StandardEndpoint({
    summary: 'Set the featured photo of a photo album.',
    capabilities: ['PhotoAlbums.Update'],
    errors: {
      400: [],
    },
  })
  @ApiParam(photoAlbumIdParam)
  async setFeaturedPhoto(
    @Param() { id }: PhotoAlbumIdParamDto,
    @Body() { photo }: SetFeaturedPhotoBodyDto,
  ): Promise<PhotoAlbumEntry> {
    const photoAlbum = await this.requireAlbum(id)

    const featured = await this.photoAlbumEntryService.setFeaturedPhoto(photoAlbum.id, photo)

    if (!featured) {
      throw new NotFoundException()
    }

    this.eventService.emitPublic(PhotoAlbumEvents.PHOTO_ALBUM_UPDATED, { photoAlbumId: photoAlbum.photoAlbumId, featuredPhoto: photo })

    return featured
  }
}

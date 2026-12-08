import * as fs from 'fs'
import * as path from 'path'
import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger'

import { CinemaArtworkKind, CinemaArtworkOwnerType } from '../cinema/enums'
import { CatalogCloudError, CatalogCloudService } from '../catalog/catalog-cloud.service'
import { CatalogService } from '../catalog/catalog.service'
import { JobService } from '../job/job.service'
import { JobEvents } from '../job/events'
import { JobType } from '../job/enums'
import { EventService } from '../event/event.service'
import { User } from '../user/user.entity'
import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { ApiSecurityTypes } from '../../guards/types'
import { getAppDir } from '../../utils/env'

import {
  ArtworkCreditResponse,
  ArtworkOptionsQueryDto,
  ArtworkOptionsResponse,
  MovieArtworkKindParamsDto,
  SelectArtworkDto,
  TvArtworkKindParamsDto,
  TvArtworkOwnerParamsDto,
} from './dtos/ProviderArtwork.dto'
import { ArtworkOwner, ProviderArtworkError, ProviderArtworkService } from './provider-artwork.service'

const PREVIEWS_DIR = 'cinema_artwork_previews'
const ITEM_ID = /^art_[a-z0-9]+$/

@Controller()
@ApiTags('Cinema')
export class ProviderArtworkController {
  constructor(
    private readonly providerArtworkService: ProviderArtworkService,
    private readonly catalogService: CatalogService,
    private readonly catalogCloudService: CatalogCloudService,
    private readonly eventService: EventService,
    private readonly moduleRef: ModuleRef,
  ) {}

  @Get('/cinema/movie/:id/artwork/options')
  @StandardEndpoint({
    summary: 'List the online artwork a movie could use.',
    description: 'What the Catalog offers for one kind of a movie\'s artwork, best first, with the movie\'s current artwork of that kind.',
    capabilities: ['CinemaArtwork.Update'],
  })
  @ApiOkResponse({ type: ArtworkOptionsResponse })
  async movieOptions(@Param('id') id: string, @Query() query: ArtworkOptionsQueryDto): Promise<ArtworkOptionsResponse> {
    return await this.options({ type: CinemaArtworkOwnerType.MOVIE, id }, query.kind)
  }

  @Get('/cinema/tv/:ownerType/:id/artwork/options')
  @StandardEndpoint({
    summary: 'List the online artwork a show or season could use.',
    description: 'What the Catalog offers for one kind of a show\'s or season\'s artwork, best first, with its current artwork of that kind. Episodes have none.',
    capabilities: ['CinemaArtwork.Update'],
  })
  @ApiOkResponse({ type: ArtworkOptionsResponse })
  async tvOptions(@Param() params: TvArtworkOwnerParamsDto, @Query() query: ArtworkOptionsQueryDto): Promise<ArtworkOptionsResponse> {
    return await this.options({ type: params.ownerType as CinemaArtworkOwnerType, id: params.id }, query.kind)
  }

  @Put('/cinema/movie/:id/artwork/:kind')
  @StandardEndpoint({
    summary: 'Pick a movie\'s artwork.',
    description: 'Applies one of the movie\'s online artwork options and keeps it through re-indexing, or with `automatic` hands the kind back to the artwork jobs, which prefer files on disk.',
    capabilities: ['CinemaArtwork.Update'],
    errors: { 400: ['Neither or both of catalogItemId and automatic', 'The item is not one of this movie\'s options'] },
  })
  @ApiOkResponse({ type: ArtworkOptionsResponse })
  async selectMovie(@Param() params: MovieArtworkKindParamsDto, @Body() body: SelectArtworkDto, @CurrentUser() user: User): Promise<ArtworkOptionsResponse> {
    return await this.select({ type: CinemaArtworkOwnerType.MOVIE, id: params.id }, params.kind, body, user)
  }

  @Put('/cinema/tv/:ownerType/:id/artwork/:kind')
  @StandardEndpoint({
    summary: 'Pick a show\'s or season\'s artwork.',
    description: 'Applies one of the show\'s or season\'s online artwork options and keeps it through re-indexing, or with `automatic` hands the kind back to the artwork jobs.',
    capabilities: ['CinemaArtwork.Update'],
    errors: { 400: ['Neither or both of catalogItemId and automatic', 'The item is not one of this title\'s options'] },
  })
  @ApiOkResponse({ type: ArtworkOptionsResponse })
  async selectTv(@Param() params: TvArtworkKindParamsDto, @Body() body: SelectArtworkDto, @CurrentUser() user: User): Promise<ArtworkOptionsResponse> {
    return await this.select({ type: params.ownerType as CinemaArtworkOwnerType, id: params.id }, params.kind, body, user)
  }

  @Get('/cinema/artwork/previews/:catalogItemId')
  @Header('Cache-Control', 'private, max-age=86400')
  @StandardEndpoint({
    summary: 'Get a preview of an online artwork option.',
    description: 'About 400 pixels on its longest side, fetched through the Catalog once and then kept on this server.',
    capabilities: ['CinemaArtwork.Update'],
  })
  @ApiSecurity(ApiSecurityTypes.LOCAL_USER_JWT_QUERY)
  @ApiOkResponse({ description: 'The preview image.' })
  async preview(@Param('catalogItemId') catalogItemId: string): Promise<StreamableFile> {
    if (!ITEM_ID.test(catalogItemId)) {
      throw new NotFoundException()
    }

    const cached = (await fs.promises.readdir(getAppDir(PREVIEWS_DIR)).catch(() => [] as string[]))
      .find((file) => path.parse(file).name === catalogItemId)

    if (cached) {
      return this.stream(getAppDir(PREVIEWS_DIR, cached))
    }

    if (!await this.catalogService.isActive()) {
      throw new ConflictException('Online artwork is turned off.')
    }

    let image
    try {
      image = await this.catalogCloudService.download(catalogItemId, 'preview')
    } catch (err) {
      throw new BadGatewayException(err instanceof Error ? err.message : 'The Catalog could not deliver the preview')
    }
    if (!image) {
      throw new NotFoundException()
    }

    const file = getAppDir(PREVIEWS_DIR, `${catalogItemId}.${image.contentType === 'image/png' ? 'png' : 'jpg'}`)
    await fs.promises.mkdir(getAppDir(PREVIEWS_DIR), { recursive: true })
    await fs.promises.writeFile(file, image.bytes)

    return this.stream(file)
  }

  @Get('/cinema/artwork/credits')
  @Header('Cache-Control', 'private, max-age=3600')
  @StandardEndpoint({
    summary: 'List the artwork providers to credit.',
    description: 'Every provider online artwork can come from, with the credit to show. Empty when the Catalog cannot be reached.',
    capabilities: ['CinemaApp.Login'],
  })
  @ApiOkResponse({ type: [ArtworkCreditResponse] })
  async credits(): Promise<ArtworkCreditResponse[]> {
    const providers = await this.catalogCloudService.getProviders().catch(() => [])
    return providers.map(({ id, name, url, logoUrl, attribution, contributeUrl }) => ({ id, name, url, logoUrl, attribution, contributeUrl }))
  }

  private async options(owner: ArtworkOwner, kind: CinemaArtworkKind): Promise<ArtworkOptionsResponse> {
    if (!this.providerArtworkService.supportsKind(owner, kind)) {
      throw new BadRequestException(`A ${owner.type} has no online ${kind}`)
    }

    const ref = await this.providerArtworkService.refFor(owner)
    if (ref === undefined) {
      throw new NotFoundException(`No ${owner.type} ${owner.id}`)
    }

    const [rows, selection] = await Promise.all([
      this.providerArtworkService.rowsFor(owner, kind),
      this.providerArtworkService.selectionFor(owner, kind),
    ])
    const current = {
      source: rows[0]?.source ?? null,
      provider: rows[0]?.provider ?? null,
      catalogItemId: rows[0]?.catalogItemId ?? null,
      picked: !!selection,
    }
    const empty = (reason: ArtworkOptionsResponse['reason']): ArtworkOptionsResponse => ({ kind, reason, current, options: [], providers: [] })

    if (!await this.catalogService.isActive()) {
      return empty('disabled')
    }
    if (ref === null) {
      return empty('no_id')
    }

    let listing
    try {
      listing = await this.providerArtworkService.listingFor(ref, [kind])
    } catch {
      return empty('unavailable')
    }

    return {
      kind,
      // Cardinal has switched every provider for this title off, which is not the same as having no art
      reason: !listing.items.length && listing.providers.length && listing.providers.every((entry) => entry.status === 'disabled')
        ? 'paused'
        : null,
      current,
      options: listing.items.map((item) => ({
        id: item.id,
        language: item.language,
        width: item.width,
        height: item.height,
        format: item.format,
        score: item.score,
        provider: item.provider,
        previewUrl: `/api/v1/cinema/artwork/previews/${item.id}`,
      })),
      providers: listing.providers,
    }
  }

  private async select(owner: ArtworkOwner, kind: CinemaArtworkKind, body: SelectArtworkDto, user: User): Promise<ArtworkOptionsResponse> {
    if (!!body.catalogItemId === !!body.automatic) {
      throw new BadRequestException('Send either catalogItemId or automatic: true.')
    }

    if (body.automatic) {
      if (await this.providerArtworkService.refFor(owner) === undefined) {
        throw new NotFoundException(`No ${owner.type} ${owner.id}`)
      }
      await this.providerArtworkService.resetToAutomatic(owner, kind)
      await this.queueArtworkJobs()
      return await this.options(owner, kind)
    }

    if (!await this.catalogService.isActive()) {
      throw new ConflictException('Online artwork is turned off.')
    }

    try {
      await this.providerArtworkService.select(owner, kind, body.catalogItemId as string, user?.userId)
    } catch (err) {
      if (err instanceof ProviderArtworkError) {
        if (err.reason === 'unknown_owner') {
          throw new NotFoundException(err.message)
        }
        if (err.reason === 'unsupported_kind' || err.reason === 'not_offered') {
          throw new BadRequestException(err.message)
        }
        throw new BadGatewayException(err.message)
      }
      if (err instanceof CatalogCloudError) {
        throw new BadGatewayException(err.message)
      }
      throw err
    }

    return await this.options(owner, kind)
  }

  // Refills a kind handed back to the jobs: files on disk first, then the Catalog
  private async queueArtworkJobs(): Promise<void> {
    const jobService = this.moduleRef.get(JobService, { strict: false })
    await jobService.createJob({ createJobDto: { type: JobType.CINEMA_ARTWORK_THUMBNAILS } })
    if (await this.catalogService.isActive()) {
      await jobService.createJob({ createJobDto: { type: JobType.CINEMA_PROVIDER_ARTWORK } })
    }
    this.eventService.emitPrivate(JobEvents.START)
  }

  private stream(file: string): StreamableFile {
    return new StreamableFile(fs.createReadStream(file), { type: file.endsWith('.png') ? 'image/png' : 'image/jpeg' })
  }
}

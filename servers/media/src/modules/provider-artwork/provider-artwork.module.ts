import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { ProviderArtworkController } from './provider-artwork.controller'
import { ProviderArtworkService } from './provider-artwork.service'

import { TvSeason } from '../tv/tv-season.entity'
import { CinemaModule } from '../cinema/cinema.module'
import { CatalogModule } from '../catalog/catalog.module'
import { ThumbnailModule } from '../thumbnail/thumbnail.module'
import { EventModule } from '../event/event.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([TvSeason]),
    CinemaModule,
    CatalogModule,
    ThumbnailModule,
    EventModule,
  ],
  exports: [ProviderArtworkService],
  providers: [ProviderArtworkService],
  controllers: [ProviderArtworkController],
})
export class ProviderArtworkModule {}

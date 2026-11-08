import { Module } from '@nestjs/common'

import { CatalogController } from './catalog.controller'
import { CatalogCloudService } from './catalog-cloud.service'
import { CatalogService } from './catalog.service'
import { CatalogTokenRefresher } from './catalog-token-refresher'

import { DatabaseModule } from '../database/database.module'

@Module({
  imports: [DatabaseModule],
  exports: [CatalogService, CatalogCloudService],
  providers: [
    CatalogService,
    CatalogCloudService,
    CatalogTokenRefresher,
  ],
  controllers: [CatalogController],
})
export class CatalogModule {}

import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { CinemaMatchOverride } from './cinema-match-override.entity'
import { CinemaMatchService } from './cinema-match.service'
import { CinemaMatchController } from './cinema-match.controller'

import { IndexingModule } from '../indexing/indexing.module'
import { CinemaModule } from '../cinema/cinema.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([CinemaMatchOverride]),
    IndexingModule,
    CinemaModule,
  ],
  exports: [
    TypeOrmModule,
  ],
  providers: [
    CinemaMatchService,
  ],
  controllers: [
    CinemaMatchController,
  ],
})
export class CinemaMatchModule {}

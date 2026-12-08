import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { CinemaArtwork } from './cinema-artwork.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType } from './enums'

@Injectable()
export class CinemaArtworkService {
  constructor(
    @InjectRepository(CinemaArtwork)
    private readonly cinemaArtworkRepository: Repository<CinemaArtwork>,
  ) {}

  /**
   * One rendered size of one kind of one owner's artwork, or null when the job found none.
   */
  async get(
    ownerType: CinemaArtworkOwnerType,
    ownerId: string,
    kind: CinemaArtworkKind,
    size: string,
  ): Promise<CinemaArtwork | null> {
    return await this.cinemaArtworkRepository.findOne({
      where: { ownerType, ownerId, kind, size },
    })
  }

  /**
   * Every artwork row an owner has, for the detail endpoints to embed.
   */
  async getAllForOwner(ownerType: CinemaArtworkOwnerType, ownerId: string): Promise<CinemaArtwork[]> {
    return await this.cinemaArtworkRepository.find({
      where: { ownerType, ownerId },
    })
  }
}

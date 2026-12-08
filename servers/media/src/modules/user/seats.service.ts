import { forwardRef, Inject, Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { EntityManager, IsNull, Not, Repository } from 'typeorm'

import { User } from './user.entity'
import { UserService } from './user.service'

export class NoSeatsAvailableError extends Error {
  constructor() {
    super('There are no seats available on this server.')
    this.name = 'NoSeatsAvailableError'
  }
}

/**
 * This service handles all things related to managing user seats.
 * 
 * To qualify as a seated user, the user must meet this criteria:
 * 
 *    - Uses a Cardinal cloud account.
 *    - The account is enabled in this server.
 */
@Injectable()
export class SeatsService {
  private seatQueue: Promise<unknown> = Promise.resolve()

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Inject(forwardRef(() => UserService))
    private readonly userService: UserService,
  ) {}

  /**
   * Returns an array of all users that are using a seat.
   */
  async getSeatedUsers(): Promise<User[]> {
    const seatedUsers = await this.userRepository.find({
      where: {
        cardinalId: Not(IsNull()),
        enabled: true,
      },
    })
    return seatedUsers
  }

  /**
   * Returns the number of users that are using seats. Pass the manager of an
   * open transaction to count what that transaction can see.
   */
  async countSeatedUsers(manager?: EntityManager): Promise<number> {
    const seatedUsers = await (manager ?? this.userRepository.manager).count(User, {
      where: {
        cardinalId: Not(IsNull()),
        enabled: true,
      },
    })
    return seatedUsers
  }

  /**
   * Returns the number of seats the server owner's subscription tier provides.
   */
  async getSeatLimit(): Promise<number> {
    const ownerSubscription = await this.userService.getServerOwnerSubscription()
    return ownerSubscription.provides.seats
  }

  /**
   * Returns whether there are any seats available according to the server
   * owner's subscription tier.
   */
  async hasAvailableSeats(): Promise<boolean> {
    const numSeated = await this.countSeatedUsers()

    return numSeated < await this.getSeatLimit()
  }

  /**
   * Runs `work` once every seat-taking job started before it in this process
   * has finished, so that a seat check and the account it admits are never
   * split by another admission. Not reentrant.
   */
  async whileHoldingSeats<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.seatQueue.then(work)
    this.seatQueue = turn.catch(() => undefined)
    return await turn
  }
}

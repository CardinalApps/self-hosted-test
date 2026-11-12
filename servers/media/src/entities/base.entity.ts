import {
  Entity,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm'

/**
 * The predicate TypeORM appends to every query on a soft-delete entity. A partial index
 * with this `where` stays small as soft-deleted rows accumulate, and the query planner
 * prefers it for those queries.
 */
export const ACTIVE_ROWS = 'deleted_at IS NULL'

@Entity()
export abstract class BaseEntity {
  @PrimaryGeneratedColumn()
  id: number

  @CreateDateColumn()
  createdAt: Date

  @UpdateDateColumn()
  updatedAt: Date

  @DeleteDateColumn()
  deletedAt: Date
}

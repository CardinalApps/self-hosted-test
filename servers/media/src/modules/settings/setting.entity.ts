import { Entity, Column, PrimaryGeneratedColumn, Unique } from 'typeorm'

import { parseSettingValue, serializeSettingValue } from './value'

/*
 * synchronize matches constraints by name and never looks at their columns, so changing which
 * columns a constraint covers has to come with a new name. Reusing a name leaves the old
 * constraint in place on every database that already has it, and only fresh installs get the
 * change. UNIQUE_SETTING_PER_APP was the two-column (app, name) version.
 */
export enum DatabaseConstraint {
  UNIQUE_SETTING_PER_APP_USER = 'UNIQUE_SETTING_PER_APP_USER',
}

/**
 * A single stored setting.
 *
 * `app` is either a Cardinal app or the string `global`, which applies to every
 * app. `userId` is the owning account for user-scoped settings, or an empty
 * string for settings belonging to the server as a whole - empty string rather
 * than null because SQLite and Postgres both treat NULLs as distinct in a
 * unique index, which would let duplicate server-wide rows accumulate and stop
 * upserts from ever matching.
 */
@Entity()
@Unique(DatabaseConstraint.UNIQUE_SETTING_PER_APP_USER, ['app', 'name', 'userId'])
export class Setting {
  @PrimaryGeneratedColumn()
  id: number

  @Column()
  app: string

  @Column({ default: '' })
  userId: string

  @Column()
  name: string

  @Column({
    nullable: false,
    transformer: {
      from: (val) => parseSettingValue(val),
      to: (val) => serializeSettingValue(val),
    },
  })
  value: string
}

import { Transform } from 'class-transformer'
import { IsBoolean, IsOptional, IsString, IsIn } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'
import { toBoolean } from '../../../utils/transformers'

enum AllowedNotificationsOrderBy {
  'createdAt' = 'createdAt',
  'readAt' = 'readAt',
}

class NotificationsPagination extends Pagination {
  @Transform(({ value }) => String(value))
  @IsOptional()
  @IsString()
  @IsIn(Object.values(AllowedNotificationsOrderBy))
  sort?: AllowedNotificationsOrderBy = AllowedNotificationsOrderBy.createdAt
}

export class GetNotificationsDto extends NotificationsPagination {
  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  unreadOnly?: boolean = false
}

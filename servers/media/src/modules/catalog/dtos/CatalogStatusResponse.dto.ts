import { ApiProperty } from '@nestjs/swagger'
import { IsString, MaxLength } from 'class-validator'

export class CatalogPersonalKeyResponse {
  @ApiProperty({ description: 'Whether the owner has stored a personal key for this provider.' })
  set: boolean

  @ApiProperty({ nullable: true, description: 'The last four characters of the stored key, so the owner can tell which key it is. The key itself is never returned.' })
  last4: string | null
}

export class CatalogProviderResponse {
  @ApiProperty({ example: 'fanart' })
  id: string

  @ApiProperty({ example: 'fanart.tv' })
  name: string

  @ApiProperty()
  url: string

  @ApiProperty({ nullable: true })
  logoUrl: string | null

  @ApiProperty({ description: 'The credit to show wherever this provider\'s data is shown. Display it as given.' })
  attribution: string

  @ApiProperty({ nullable: true, description: 'Where users can add to the provider\'s data.' })
  contributeUrl: string | null

  @ApiProperty({ nullable: true, description: 'Where the owner gets a personal API key for this provider.' })
  personalKeyUrl: string | null

  @ApiProperty({ type: [String] })
  kinds: string[]

  @ApiProperty({ type: CatalogPersonalKeyResponse })
  personalKey: CatalogPersonalKeyResponse
}

export class CatalogStatusResponse {
  @ApiProperty({ description: 'Whether the owner turned online artwork on.' })
  enabled: boolean

  @ApiProperty({ description: 'Whether this server holds a Catalog credential.' })
  connected: boolean

  @ApiProperty({ description: 'Whether the Catalog answered just now. When false, the providers list holds only what this server knows.' })
  reachable: boolean

  @ApiProperty({ type: [CatalogProviderResponse] })
  providers: CatalogProviderResponse[]
}

export class CatalogDisableResponse extends CatalogStatusResponse {
  @ApiProperty({ type: [String], description: 'What could not be said to Cardinal Cloud while turning online artwork off. It is off on this server either way.' })
  warnings: string[]
}

export class CatalogProviderKeyRequest {
  @ApiProperty({ description: 'The personal API key. An empty string removes it.' })
  @IsString()
  @MaxLength(256)
  key: string
}

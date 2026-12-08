import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  InternalServerErrorException,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common'
import { ApiOkResponse, ApiTags } from '@nestjs/swagger'

import { CatalogCloudError } from './catalog-cloud.service'
import { CatalogService } from './catalog.service'
import { CatalogDisableResponse, CatalogProviderKeyRequest, CatalogStatusResponse } from './dtos/CatalogStatusResponse.dto'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { getCardinalTolkienFromHeaders } from '../../utils/jwt'

@Controller()
@ApiTags('Catalog')
export class CatalogController {
  constructor(
    private readonly catalogService: CatalogService,
  ) {}

  @Get('/catalog/status')
  @StandardEndpoint({
    summary: 'Get the online artwork status.',
    description: 'Whether online artwork is on, whether this server holds a Catalog credential, and each provider with its credit and whether a personal key is stored. Keys themselves are never returned.',
    capabilities: ['ServerSettings.Read'],
  })
  @ApiOkResponse({ type: CatalogStatusResponse })
  async status(): Promise<CatalogStatusResponse> {
    return await this.catalogService.getStatus()
  }

  @Post('/catalog/enable')
  @StandardEndpoint({
    summary: 'Turn online artwork on.',
    description: 'Issues a Catalog credential from Cardinal Cloud for this server. Any account that has claimed the server may. Requires the cloud account JWT header.',
    capabilities: ['ServerSettings.Update'],
    cloudUserHeader: true,
    errors: {
      400: ['The cloud account JWT header is missing'],
      403: ['Cardinal Cloud refused to issue the credential'],
    },
  })
  @ApiOkResponse({ type: CatalogStatusResponse })
  async enable(@Req() req): Promise<CatalogStatusResponse> {
    const cloudJwt = getCardinalTolkienFromHeaders(req.headers)

    if (!cloudJwt) {
      throw new BadRequestException('A Cardinal Cloud account token is required to turn online artwork on.')
    }

    try {
      await this.catalogService.enable(cloudJwt)
    } catch (error) {
      if (error instanceof CatalogCloudError && error.status === 403) {
        throw new ForbiddenException({ statusCode: 403, message: error.message, code: error.code })
      }
      throw new InternalServerErrorException(`Could not turn online artwork on: ${error.message}`)
    }

    return await this.catalogService.getStatus()
  }

  @Post('/catalog/disable')
  @StandardEndpoint({
    summary: 'Turn online artwork off.',
    description: 'Stops this server from asking the Catalog for anything. Artwork already downloaded stays. When the cloud account JWT header is present, the Catalog credential is also revoked with Cardinal Cloud.',
    capabilities: ['ServerSettings.Update'],
    cloudUserHeader: true,
  })
  @ApiOkResponse({ type: CatalogDisableResponse })
  async disable(@Req() req): Promise<CatalogDisableResponse> {
    const { warnings } = await this.catalogService.disable(getCardinalTolkienFromHeaders(req.headers) || undefined)
    return { ...await this.catalogService.getStatus(), warnings }
  }

  @Put('/catalog/providers/:provider/key')
  @StandardEndpoint({
    summary: 'Store a personal API key for a provider.',
    description: 'Sent to the Catalog with each listing request, which forwards it to the provider so new images show up sooner. Never returned by any endpoint.',
    capabilities: ['ServerSettings.Update'],
    errors: { 400: ['The provider id or the key is malformed'] },
  })
  @ApiOkResponse({ type: CatalogStatusResponse })
  async setKey(@Param('provider') provider: string, @Body() body: CatalogProviderKeyRequest): Promise<CatalogStatusResponse> {
    await this.saveKey(provider, typeof body?.key === 'string' ? body.key : '')
    return await this.catalogService.getStatus()
  }

  @Delete('/catalog/providers/:provider/key')
  @StandardEndpoint({
    summary: 'Remove the personal API key for a provider.',
    capabilities: ['ServerSettings.Update'],
  })
  @ApiOkResponse({ type: CatalogStatusResponse })
  async deleteKey(@Param('provider') provider: string): Promise<CatalogStatusResponse> {
    await this.saveKey(provider, null)
    return await this.catalogService.getStatus()
  }

  private async saveKey(provider: string, key: string | null): Promise<void> {
    try {
      await this.catalogService.setProviderKey(provider, key)
    } catch (error) {
      if (error instanceof CatalogCloudError && error.status === 400) {
        throw new BadRequestException(error.message)
      }
      throw error
    }
  }
}

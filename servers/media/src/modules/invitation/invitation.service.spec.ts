import { ConflictException } from '@nestjs/common'

import { InvitationService, NO_SEATS_AVAILABLE } from './invitation.service'
import { CloudInvitationError, CloudInvitationService } from './cloud-invitation.service'
import { INVITATIONS_CREDENTIAL_REFUSED } from './invitations-token-refresher'
import { SeatsService } from '../user/seats.service'

const created = { invitationId: '2f0e6a0a-1f3f-4a3a-9a52-4d2f4a3b1c11', role: 'music_user' }

const credentialRefused = () => new CloudInvitationError('refused', true, 401, INVITATIONS_CREDENTIAL_REFUSED)

function makeService({ seatsFree = true } = {}) {
  const cloud = {
    ensureServerToken: jest.fn(async () => undefined),
    replaceRefusedServerToken: jest.fn(async () => undefined),
    create: jest.fn(async () => created),
  }
  const seats = {
    hasAvailableSeats: jest.fn(async () => seatsFree),
  }

  const service = new InvitationService(
    cloud as unknown as CloudInvitationService,
    seats as unknown as SeatsService,
  )

  return { service, cloud, seats }
}

describe('InvitationService create', () => {
  it('mints a new credential with the caller\'s cloud token and retries once when the stored one was refused', async () => {
    const { service, cloud } = makeService()
    cloud.create.mockRejectedValueOnce(credentialRefused())

    await expect(service.create({ role: 'music_user' }, 'an-owner-jwt')).resolves.toEqual(created)

    expect(cloud.replaceRefusedServerToken).toHaveBeenCalledWith('an-owner-jwt')
    expect(cloud.create).toHaveBeenCalledTimes(2)
  })

  it('gives up after one retry', async () => {
    const { service, cloud } = makeService()
    cloud.create.mockRejectedValue(credentialRefused())

    await expect(service.create({ role: 'music_user' }, 'an-owner-jwt')).rejects.toBeInstanceOf(CloudInvitationError)

    expect(cloud.replaceRefusedServerToken).toHaveBeenCalledTimes(1)
    expect(cloud.create).toHaveBeenCalledTimes(2)
  })

  it('does not replace the credential over any other refusal', async () => {
    const { service, cloud } = makeService()
    cloud.create.mockRejectedValueOnce(new CloudInvitationError('limit', true, 409, 'daily_invitation_limit'))

    await expect(service.create({ role: 'music_user' }, 'an-owner-jwt')).rejects.toBeInstanceOf(CloudInvitationError)

    expect(cloud.replaceRefusedServerToken).not.toHaveBeenCalled()
  })

  it('refuses with no_seats_available when the server is full, before calling the cloud', async () => {
    const { service, cloud } = makeService({ seatsFree: false })

    const err = await service.create({ role: 'music_user' }, 'an-owner-jwt').catch((e) => e)

    expect(err).toBeInstanceOf(ConflictException)
    expect(err.getResponse()).toMatchObject({ statusCode: 409, code: NO_SEATS_AVAILABLE })
    expect(cloud.ensureServerToken).not.toHaveBeenCalled()
    expect(cloud.create).not.toHaveBeenCalled()
  })
})

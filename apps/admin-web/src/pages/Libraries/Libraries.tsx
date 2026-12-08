import { useEffect, useState } from 'react'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import DirectoryTree from '@cardinalapps/ui/src/components/interaction/DirectoryTree'
import Table from '@cardinalapps/ui/src/components/interaction/Table'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import Form from '@cardinalapps/ui/src/components/forms/Form'
import FormField from '@cardinalapps/ui/src/components/forms/FormField'
import TextInput from '@cardinalapps/ui/src/components/forms/TextInput'
import AddRemove from '@cardinalapps/ui/src/components/forms/AddRemove'

import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import {
  Library,
  useGetLibrariesQuery,
  useUpdateLibraryMutation,
  useDeleteLibraryMutation,
} from '@cardinalapps/ui/src/store/apis/libraries'
import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { TreeNode } from '@cardinalapps/ui/src/components/interaction/DirectoryTree/DirectoryTree'
import { UserType } from '@cardinalapps/ui/src/types/user'
import HasCapabilities from '@cardinalapps/ui/src/components/layout/HasCapabilities'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import UserTag from '@cardinalapps/ui/src/components/interaction/UserTag'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import CardGrid from '@cardinalapps/ui/src/components/layout/CardGrid'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import H5 from '@cardinalapps/ui/src/components/typography/H5'
import { pluralize } from '@cardinalapps/ui/src/lib/formatting/text'
import CreateLibraryDrawer from './CreateLibraryDrawer'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'

import mediaServerAPI from '@cardinalapps/ui/src/lib/mediaServer/mediaServerAPI'

import i18n from './i18n.json'

import './styles.css'

const TOOLBAR_NAME = 'admin-libraries'

function Libraries() {
  const t = useStrings(i18n)
  const userCanUpdateLibrary = useHasCapability('Libraries.Update')
  const userCanDeleteLibrary = useHasCapability('Libraries.Delete')
  const userCanListFiles = useHasCapability('Files.List')
  const [selectedDirectories, setSelectedDirectories] = useState<TreeNode[]>()
  const [allUsers, setAllUsers] = useState<UserType[]>([])
  const [openLibrary, setOpenLibrary] = useState<Library>()
  const [showConfirmDelete, setShowConfirmDelete] = useState(false)
  const [showCreateLibraryDrawer, setShowCreateLibraryDrawer] = useState<boolean>(false)
  const [updateLibrary, updateLibraryResult] = useUpdateLibraryMutation()
  const [deleteLibrary, deleteLibrartResult] = useDeleteLibraryMutation()
  const {
    data: allLibrariesResponse,
    isLoading: allLibrariesLoading,
  } = useGetLibrariesQuery({ take: 9999, skip: 0, order: 'ASC' })
  const allLibraries = allLibrariesResponse || []

  /**
   * All users have access to all libraries, so list all users here.
   * 
   * TODO replace this with the library sharing feature.
   */
  const fetchPublicUsers = () => {
    return new Promise((resolve) => {
      mediaServerAPI('/users?take=9999')
        .then((users) => {
          if (Array.isArray(users?.[0])) {
            resolve(users[0])
          } else {
            resolve([])
          }
        })
        .catch((error) => {
          console.error(error)
          resolve([])
        })
    })
  }

  /**
   * Load all users.
   */
  useEffect(() => {
    let ignore = false
    fetchPublicUsers()
      .then((users: UserType[]) => {
        if (!ignore) {
          setAllUsers(users)
        }
      })

    return () => {
      ignore = true
    }
  }, [])

  /**
   * All table body rows.
   */
  const tableBody = () => {
    const rows = []
    allLibraries.forEach((library) => {
      rows.push([
        (
          <Table.Col key="name">
            {library.name}
          </Table.Col>
        ),
        (
          <Table.Col key="paths">
            <div className="library-table-path-list">
              {library.paths?.length
                ? library.paths.map((path) => <span key={path}>{path}</span>)
                : <span>{t('libraries.no-paths')}</span>
              }
            </div>
          </Table.Col>
        ),
        (
          <Table.Col key="users">
            <div className="user-avatars">
              {allUsers?.length
                ? allUsers.map((user) => <UserTag key={user.userId} user={user} showName={false} size="s" />)
                : null
              }
            </div>
            {/* {
              library?.users?.length
              ? library.users.length === 1
                  ? t('libraries.table.user-count.singular')
                  : t('libraries.table.user-count.plural', { n: library.users.length })
                : t('libraries.table.user-count.none')
            } */}
          </Table.Col>
        ),
        (
          <Table.Col key="controls">
            <Button
              data-testid="library-row-options"
              data-library-id={library.id}
              onClick={() => setOpenLibrary(library)}
            >
              {t('libraries.table.options-button')}
            </Button>
          </Table.Col>
        ),
      ])
    })
    return rows
  }

  /**
   * Edit a library.
   */
  const handleEdit = (e, formData) => {
    updateLibrary({ id: openLibrary.id, body: {
      name: formData?.name,
      paths: formData?.paths?.map((pathObj) => pathObj.value),
    } })
  }

  /**
   * Delete a library.
   */
  const handleDelete = () => {
    deleteLibrary(openLibrary.id)
  }

  /**
   * Handle delete success.
   */
  useEffect(() => {
    if (deleteLibrartResult.isSuccess) {
      setOpenLibrary(null)
      setShowConfirmDelete(false)
    }
  }, [deleteLibrartResult])

  /**
   * Handle update success.
   */
  useEffect(() => {
    if (updateLibraryResult.isSuccess && updateLibraryResult?.data) {
      setOpenLibrary(updateLibraryResult.data)
    }
  }, [updateLibraryResult])

  return (
    <AppPage
      className={'libraries'}
      layout={PAGE_LAYOUT.files}
      pageTitle={t('title')}
      pageDocLink="/guides/cardinal-media-server/libraries"
      capabilities={['Libraries.Read']}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          items={[
            [
              {
                slug: ToolbarItem.BREADCRUMBS,
                render: ToolbarItem.BREADCRUMBS,
              },
            ],
          ]}
        />
      )}
    >
      <DirectoryTree
        title={t('libraries.create.dirs.title')}
        multi={true}
        selectDirectory={true}
        portal={true}
        mountedRoots={userCanListFiles}
        error={userCanListFiles ? undefined : t('libraries.create.dirs.no-capability')}
        onSelect={(selected: TreeNode[]) => setSelectedDirectories(selected)}
      />

      {!!openLibrary &&
        <Drawer
          title={t('libraries.drawer.title')}
          onClose={() => setOpenLibrary(null)}
        >
          <Form
            controls={
              <>
                <Button
                  data-testid="library-drawer-save"
                  type="submit"
                  onClick={() => {}}
                  disabled={!userCanUpdateLibrary}
                >
                  {t('libraries.edit.save')}
                </Button>
                <Button
                  data-testid="library-drawer-delete"
                  animation={deleteLibrartResult.isLoading ? 'success' : ''}
                  color="danger"
                  onClick={() => setShowConfirmDelete(true)}
                  disabled={!userCanDeleteLibrary}
                >
                  {t('libraries.edit.delete')}
                </Button>
              </>
            }
            onSubmit={handleEdit}
          >
            <FormField label={t('libraries.edit.name')}>
              <TextInput
                name="name"
                type="text"
                value={openLibrary.name}
                // TODO add update name
                disabled={true}
              />
            </FormField>
            <FormField label={t('libraries.edit.paths')}>
              <HasCapabilities capabilities={['Libraries.Create']}>
                <AddRemove
                  name="paths"
                  initialSelectedItems={openLibrary?.paths?.map((path) => ({ name: path, value: path } ))}
                  listOutline={false}
                  boxOutline={true}
                  customTitle={t('libraries.edit.add-path')}
                  allowCustom={true}
                />
              </HasCapabilities>
            </FormField>
            <FormField label={t('libraries.edit.users')}>
              <AddRemove
                name="users"
                initialSelectedItems={allUsers?.map((user) => ({
                  name: user?.designation === 'guest_account'
                    ? t('libraries.edit.users.guest-has-access')
                    : user?.cachedCloudUser?.publicName
                      ? t('libraries.edit.users.user-has-access', { user: user?.cachedCloudUser?.publicName })
                      : t('libraries.edit.users.no-public-name'),
                  value: user?.userId as string,
                  canDelete: false,
                  avatar: user?.designation === 'guest_account'
                    ? { type: 'guest' }
                    : user?.cachedCloudUser?.avatar
                      ? { ...user?.cachedCloudUser?.avatar }
                      : undefined,
                } ))}
                listOutline={true}
                customTitle={t('libraries.edit.add-path')}
              />
            </FormField>
          </Form>
        </Drawer>
      }

      {!!showConfirmDelete && !!openLibrary &&
        <Confirm
          title={t('libraries.edit.confirm-delete.title')}
          message={<p>{t('libraries.edit.confirm-delete.message', { library: openLibrary.name })}</p>}
          onClose={(confirmed) => {
            if (confirmed) {
              handleDelete()
            } else {
              setShowConfirmDelete(false)
            }
          }}
        />
      }

      <CardGrid>
        {
        /*
          * Number of local users card.
          */
        }
        <CardGrid.Card
          size="xs"
          icon={<Icon fa="fas fa-book-open" />}
          header={<H5>{t('libraries.create.title')}</H5>}
          capabilities={['Libraries.Create']}
          footer={(
            <>
              <Button
                data-testid="library-create-button"
                onClick={() => setShowCreateLibraryDrawer(true)}
                type="button"
              >
                {t('libraries.create.submit')}
              </Button>
            </>
          )}
        >
          {pluralize(
            allLibraries.length,
            t('libraries.summary.singular', { total: allLibraries.length }),
            t('libraries.summary.plural', { total: allLibraries.length }),
          )}
        </CardGrid.Card>
      </CardGrid>

      <div className={'libraries'}>
        <div className={'librariesTable'}>
          <Table
            header={[
              t('libraries.table.header.name'),
              t('libraries.table.header.path'),
              t('libraries.table.header.access'),
              null,
            ]}
            body={tableBody()}
            emptyMessage={t('libraries.table.empty-message')}
            loading={allLibrariesLoading}
          />
        </div>
      </div>

      {!!showCreateLibraryDrawer && (
        <CreateLibraryDrawer
          selectedDirectories={selectedDirectories}
          onClose={() => setShowCreateLibraryDrawer(false)}
        />
      )}
    </AppPage>
  )
}

export default Libraries

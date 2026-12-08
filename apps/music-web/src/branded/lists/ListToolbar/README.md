# ListToolbar

A list page's controls at the end of its title line: `<Page title={…} actions={<ListToolbar toolbar={list.toolbar} defaults={list.defaults} count="1,424 artists" orderBy={[{ id: 'name', label: 'Name' }, …]} />}>`, with `list` from `useMusicInfiniteList` (or `useToolbarState` for the legacy toolbar's name and defaults). With `orderBy` the sort is one quiet menu (order by, direction, reset); without it, a direction toggle and a reset button. `directions` renames ASC/DESC ("Newest first"). Any change scrolls the window to the top, where the new order's first page is.

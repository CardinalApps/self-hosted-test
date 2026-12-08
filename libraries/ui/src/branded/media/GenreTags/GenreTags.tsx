export type GenreTagsProps = {
  names: string[],
  className?: string,
  'data-testid'?: string,
}

// A title's genres as quiet pills on glass.
export const GenreTags = ({ names, className, 'data-testid': testId }: GenreTagsProps) => {
  if (!names.length) {
    return null
  }

  return (
    <ul data-slot="genre-tags" data-testid={testId} className={`m-0 flex list-none flex-wrap gap-2xs p-0 ${className ?? ''}`}>
      {names.map((name) => (
        <li
          key={name}
          className="rounded-[calc(infinity*1px)] border-solid border-(length:--cb-rule-row) border-rule bg-glass px-xs py-[0.25em] type-body-s font-medium text-text-body"
        >
          {name}
        </li>
      ))}
    </ul>
  )
}

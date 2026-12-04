import { Text } from '@cardinalapps/branding/text'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from '../i18n'

// Holds a page's place until its branded version lands: its name, and that it isn't here yet.
const Placeholder = ({ title, testId }: { title: string, testId: string }) => {
  const t = useStrings(strings)

  return (
    <div data-testid={testId} className={`flex flex-col gap-s ${gutter}`}>
      <Text step="display-l" level={1} className="m-0 text-text">{title}</Text>
      <p className="m-0 font-text text-(length:--cb-type-title-font-size) leading-[1.25] text-text-soft">{t('branded.placeholder.message')}</p>
    </div>
  )
}

export default Placeholder

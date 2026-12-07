const legacy =
  'The branded layer composes @cardinalapps/branding primitives and @cardinalapps/ui branded ' +
  'components, never a legacy component. Hooks, the store, lib and logic modules are fine.'

const css =
  'Branded code has no stylesheets: style with the brand\'s Tailwind names. The app\'s root ' +
  'stylesheet, root.css beside its entries, is the one exception.'

const subpaths =
  'Reach the branded layer through its subpaths (@cardinalapps/ui/shell/*, /media/*, /players/*, ' +
  '/forms/*, /feedback/*), never by its folder.'

/**
 * The brand's lint over the given files. docs/branding.md explains each rule.
 *
 * @param {string[]} files Globs, resolved against the linting package's directory.
 * @returns {import("eslint").Linter.Config[]}
 * */
export const brandRules = (files) => [
  {
    files,
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          // A component's directory (its index) or a PascalCase module is a legacy component.
          { regex: '^(@cardinalapps/ui/src/|(\\.\\./)+)components/[^/]+/[^/]+$', message: legacy },
          { regex: '^(@cardinalapps/ui/src/|(\\.\\./)+)components/(.+/)?[A-Z][^/]*$', caseSensitive: true, message: legacy },
          { regex: '^@cardinalapps/ui/public/', message: legacy },
          { regex: '^@cardinalapps/ui/src/branded/', message: subpaths },
          { regex: '^(?!\\./root\\.css$).*\\.css(\\?.*)?$', message: css },
        ],
      }],
      'no-restricted-syntax': ['error',
        {
          selector: 'JSXAttribute[name.name="style"] > JSXExpressionContainer > ObjectExpression, ' +
            'JSXAttribute[name.name="style"] > JSXExpressionContainer > TSAsExpression > ObjectExpression',
          message: 'No inline style objects: the brand\'s tokens own colour, space, type and shape.',
        },
        {
          selector: 'Literal[value=/(^|[\\s:])dark:/], TemplateElement[value.raw=/(^|[\\s:])dark:/]',
          message: 'No dark: variant. A theme is a brand, not a mode, and styles.css turns dark: off.',
        },
        {
          selector: 'Literal[value=/^(haus|theater)$/], TemplateElement[value.raw=/^(haus|theater)$/]',
          message: 'No theme ids in branded code. An app\'s brand is declared once, in ' +
            '@cardinalapps/products/src/brands, and components never branch on it.',
        },
      ],
    },
  },
]

/**
 * The brand's lint over every `src/branded` folder: the ui library's and each app's that is still
 * mid-rebrand. An app that has cut over adds its whole `src` with `brandRules`.
 *
 * @type {import("eslint").Linter.Config[]}
 * */
export const config = brandRules(['src/branded/**/*.{js,jsx,ts,tsx}'])

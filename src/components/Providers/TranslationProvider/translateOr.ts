type Translate = (key: string) => string

// The host app's text for `key`, or the English fallback when the host has none; {{name}} placeholders are filled from params.
export const translateOr = (
  t: Translate,
  key: string,
  fallback: string,
  params: Record<string, string | number> = {},
): string => {
  const text = t(key)
  return (text === key ? fallback : text).replace(/{{(\w+)}}/g, (placeholder, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : placeholder,
  )
}

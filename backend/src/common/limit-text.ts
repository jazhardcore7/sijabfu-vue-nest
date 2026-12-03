/** At most `length` characters, then "...", as Str::limit of the Laravel app. */
export function limitText(text: string, length: number): string {
  const characters = [...text];
  return characters.length > length ? `${characters.slice(0, length).join('').trimEnd()}...` : text;
}
